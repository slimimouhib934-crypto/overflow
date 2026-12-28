import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectWorkspace, recordId } from './workspaceProjection';
import type { WorkspaceRecords } from './workspaceProjection';

const data: WorkspaceRecords = {
  customers: [{ id: 'c1', fullName: 'Client', email: '', phone: '123', city: 'Tunis', address: '',
    preferredChannel: 'manual', segment: 'new', notes: '', joinedAt: '2026-01-01T00:00:00Z' }],
  products: [{ id: 'p1', title: 'Shirt', sku: 'P1', category: '', description: '', imageUrl: null,
    basePriceTnd: 10, isActive: true, variants: [{ id: 'v1', label: 'M', sku: 'V1', priceTnd: 12, stock: 4, lowStockThreshold: 2 }] }],
  orders: [{ id: 'o1', orderNumber: 'ORD-1', customerId: 'c1', customerName: 'Client', customerPhone: '123',
    channel: 'manual', status: 'pending', paymentStatus: 'cod', shippingFeeTnd: 3, city: 'Tunis', address: '', notes: '',
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    items: [{ id: 'i1', productId: 'p1', variantId: 'v1', title: 'Shirt', variantLabel: 'M', sku: 'V1', unitPriceTnd: 12, quantity: 2 }],
    events: [{ id: 'e1', timestamp: '2026-01-01T00:00:00Z', actor: 'Agent', description: 'Created', type: 'created' }] }],
  movements: [{ id: 'm1', productId: 'p1', productTitle: 'Shirt', variantLabel: 'M', sku: 'V1', delta: -2,
    reason: 'sale', note: '', actor: 'Agent', createdAt: '2026-01-01T00:00:00Z' }],
  conversations: [],
};

test('stable IDs distinguish kinds and organizations', async () => {
  const id = await recordId('org', 'customer', 'c1');
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(id, await recordId('org', 'customer', 'c1'));
  assert.notEqual(id, await recordId('org2', 'customer', 'c1'));
  assert.notEqual(id, await recordId('org', 'product', 'c1'));
});

test('projection preserves relationships, totals and stock', async () => {
  const rows = await projectWorkspace(data, 'org', 'store');
  assert.equal(rows.orders[0].customer_id, rows.customers[0].id);
  assert.equal(rows.order_items[0].order_id, rows.orders[0].id);
  assert.equal(rows.order_items[0].product_id, rows.products[0].id);
  assert.equal(rows.order_items[0].variant_id, rows.product_variants[0].id);
  assert.equal(rows.inventory[0].variant_id, rows.product_variants[0].id);
  assert.equal(rows.inventory[0].quantity_on_hand, 4);
  assert.equal(rows.inventory_movements[0].variant_id, rows.product_variants[0].id);
  assert.equal(rows.orders[0].total, 27);
  assert.equal(rows.order_events[0].order_id, rows.orders[0].id);
});
