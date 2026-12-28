import type { Customer, Product, Order, InventoryMovement, Conversation } from '../types/domain';

export interface WorkspaceRecords {
  customers: Customer[];
  products: Product[];
  orders: Order[];
  movements: InventoryMovement[];
  conversations: Conversation[];
}

export const TABLES = [
  'customers', 'products', 'product_variants', 'inventory', 'orders',
  'order_items', 'order_events', 'inventory_movements', 'conversations', 'messages',
] as const;
export type WorkspaceTable = typeof TABLES[number];
export type Projection = Record<WorkspaceTable, Array<Record<string, unknown>>>;

// Existing workspace IDs can be prefixed strings. Derive stable database UUIDs
// so the same record keeps its relationships across saves and imports.
export async function recordId(org: string, kind: string, id: string): Promise<string> {
  const input = new TextEncoder().encode(JSON.stringify([org, kind, id]));
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', input)).slice(0, 16);
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  const h = Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}

export async function projectWorkspace(data: WorkspaceRecords, org: string, store: string): Promise<Projection> {
  const rows = Object.fromEntries(TABLES.map((t) => [t, []])) as unknown as Projection;
  const ids = new Map<string, Promise<string>>();
  const id = (kind: string, value: string) => {
    const key = JSON.stringify([kind, value]);
    if (!ids.has(key)) ids.set(key, recordId(org, kind, value));
    return ids.get(key)!;
  };
  const add = (table: WorkspaceTable, row: Record<string, unknown>) => rows[table].push({ organization_id: org, ...row });
  const customers = new Set(data.customers.map((c) => c.id));
  const products = new Set(data.products.map((p) => p.id));
  const variants = new Map(data.products.flatMap((p) => p.variants.map((v) => [v.id, v] as const)));
  for (const c of data.customers) {
    add('customers', { id: await id('customer', c.id), full_name: c.fullName, email: c.email || null,
      phone: c.phone || null, city: c.city || null, address: c.address || null,
      preferred_channel: c.preferredChannel, segment: c.segment, notes: c.notes || null, created_at: c.joinedAt });
  }
  for (const p of data.products) {
    const productId = await id('product', p.id);
    add('products', { id: productId, store_id: store, title: p.title, sku: p.sku, category: p.category || null,
      description: p.description || null, image_url: p.imageUrl, base_price: p.basePriceTnd, currency: 'TND', is_active: p.isActive });
    for (const v of p.variants) {
      const variantId = await id('variant', v.id);
      add('product_variants', { id: variantId, product_id: productId, label: v.label, sku: v.sku, price_override: v.priceTnd });
      add('inventory', { id: await id('inventory', JSON.stringify([store, v.id])), store_id: store,
        variant_id: variantId, quantity_on_hand: v.stock, low_stock_threshold: v.lowStockThreshold });
    }
  }
  for (const o of data.orders) {
    const orderId = await id('order', o.id);
    const subtotal = o.items.reduce((sum, item) => sum + item.unitPriceTnd * item.quantity, 0);
    add('orders', { id: orderId, store_id: store, customer_id: customers.has(o.customerId) ? await id('customer', o.customerId) : null,
      order_number: o.orderNumber, channel: o.channel, status: o.status, payment_status: o.paymentStatus,
      currency: 'TND', subtotal, shipping_fee: o.shippingFeeTnd, total: subtotal + o.shippingFeeTnd,
      shipping_city: o.city || null, shipping_address: o.address || null, notes: o.notes || null,
      created_at: o.createdAt, updated_at: o.updatedAt });
    for (const item of o.items) {
      add('order_items', { id: await id('order_item', item.id), order_id: orderId,
        product_id: products.has(item.productId) ? await id('product', item.productId) : null,
        variant_id: item.variantId && variants.has(item.variantId) ? await id('variant', item.variantId) : null,
        title_snapshot: item.title, variant_snapshot: item.variantLabel || null, unit_price: item.unitPriceTnd, quantity: item.quantity });
    }
    for (const event of o.events) {
      add('order_events', { id: await id('order_event', event.id), order_id: orderId, event_type: event.type,
        description: event.description, metadata: { actor: event.actor }, created_at: event.timestamp });
    }
  }
  for (const m of data.movements) {
    const product = data.products.find((p) => p.id === m.productId);
    const variant = product?.variants.find((v) => v.sku === m.sku || v.label === m.variantLabel);
    if (!variant) continue;
    add('inventory_movements', { id: await id('movement', m.id), variant_id: await id('variant', variant.id),
      delta: m.delta, reason: m.reason, note: m.note || null, created_at: m.createdAt });
  }
  for (const c of data.conversations) {
    const conversationId = await id('conversation', c.id);
    add('conversations', { id: conversationId, customer_id: customers.has(c.customerId) ? await id('customer', c.customerId) : null,
      channel: c.channel, status: c.status, unread_count: c.unreadCount, last_message_at: c.lastMessageAt });
    for (const m of c.messages) {
      add('messages', { id: await id('message', m.id), conversation_id: conversationId,
        sender_type: m.sender, body: m.body, created_at: m.timestamp });
    }
  }
  return rows;
}
