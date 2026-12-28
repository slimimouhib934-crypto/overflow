import type { AutomationRule, Conversation, Currency, Customer, InventoryMovement, Locale, Order, Product, Theme } from '../types/domain';

export interface WorkspaceBackup {
  version: 1;
  exportedAt: string;
  locale: Locale;
  currency: Currency;
  theme: Theme;
  orders: Order[];
  customers: Customer[];
  products: Product[];
  movements: InventoryMovement[];
  conversations: Conversation[];
  automations: AutomationRule[];
}

const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strings = (v: Record<string, unknown>, keys: string[]) => keys.every((key) => typeof v[key] === 'string');
const oneOf = (v: unknown, values: string[]) => typeof v === 'string' && values.includes(v);
const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const integer = (v: unknown) => number(v) && Number.isSafeInteger(v);
const list = (v: unknown, check: (item: Record<string, unknown>) => boolean) =>
  Array.isArray(v) && v.every((item) => record(item) && check(item));

const channels = ['instagram', 'whatsapp', 'website', 'manual'];
const statuses = ['pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled'];
const uniqueIds = (v: unknown) => Array.isArray(v) && new Set(v.map((item) => item.id)).size === v.length;

export function parseWorkspaceBackup(text: string): WorkspaceBackup {
  const data: unknown = JSON.parse(text);
  if (!record(data) || data.version !== 1 || typeof data.exportedAt !== 'string' ||
      !oneOf(data.locale, ['ar', 'en', 'fr']) || !oneOf(data.currency, ['TND', 'EUR', 'USD', 'MAD']) ||
      !oneOf(data.theme, ['light', 'dark']) ||
      !list(data.customers, (c) => strings(c, ['id', 'fullName', 'email', 'phone', 'city', 'address', 'notes', 'joinedAt']) &&
        oneOf(c.preferredChannel, channels) && oneOf(c.segment, ['vip', 'returning', 'new', 'at_risk'])) ||
      !list(data.products, (p) => strings(p, ['id', 'title', 'sku', 'category', 'description']) &&
        (p.imageUrl === null || typeof p.imageUrl === 'string') && number(p.basePriceTnd) && typeof p.isActive === 'boolean' &&
        list(p.variants, (v) => strings(v, ['id', 'label', 'sku']) && number(v.priceTnd) && integer(v.stock) && integer(v.lowStockThreshold)) &&
        uniqueIds(p.variants)) ||
      !list(data.orders, (o) => strings(o, ['id', 'orderNumber', 'customerId', 'customerName', 'customerPhone', 'city', 'address', 'notes', 'createdAt', 'updatedAt']) &&
        oneOf(o.channel, channels) && oneOf(o.status, statuses) && oneOf(o.paymentStatus, ['unpaid', 'paid', 'cod', 'refunded']) &&
        number(o.shippingFeeTnd) &&
        list(o.items, (i) => strings(i, ['id', 'productId', 'title', 'sku']) && number(i.unitPriceTnd) && integer(i.quantity) && Number(i.quantity) > 0) &&
        list(o.events, (e) => strings(e, ['id', 'timestamp', 'actor', 'description']) && oneOf(e.type, ['created', 'status', 'note', 'payment', 'ai']))) ||
      !list(data.movements, (m) => strings(m, ['id', 'productId', 'productTitle', 'variantLabel', 'sku', 'note', 'actor', 'createdAt']) &&
        typeof m.delta === 'number' && Number.isSafeInteger(m.delta) && oneOf(m.reason, ['sale', 'restock', 'return', 'manual_adjustment', 'damage'])) ||
      !list(data.conversations, (c) => strings(c, ['id', 'customerId', 'customerName', 'handleOrPhone', 'assignedTo', 'lastMessageAt']) &&
        oneOf(c.channel, ['instagram', 'whatsapp', 'website']) && oneOf(c.status, ['open', 'pending', 'resolved']) &&
        integer(c.unreadCount) && list(c.messages, (m) => strings(m, ['id', 'authorName', 'body', 'timestamp']) && oneOf(m.sender, ['customer', 'agent', 'internal_note']))) ||
      !list(data.automations, (a) => strings(a, ['id', 'name', 'trigger', 'action']) && oneOf(a.channel, [...channels, 'all']) &&
        typeof a.enabled === 'boolean' && integer(a.executionsDemo)) ||
      ![data.orders, data.customers, data.products, data.movements, data.conversations, data.automations].every(uniqueIds)) {
    throw new Error('Invalid OrderFlow workspace backup');
  }
  return data as unknown as WorkspaceBackup;
}
