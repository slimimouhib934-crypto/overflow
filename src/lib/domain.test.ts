import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOrderSubtotalTnd,
  computeOrderTotalTnd,
  computeDashboardMetrics,
  filterOrders,
  generateOrdersCsv,
  generateNextOrderNumber,
  getLowStockVariants,
  formatMoney,
} from './domain';
import type { Order, Product } from '../types/domain';

const sampleOrders: Order[] = [
  {
    id: 'o1',
    orderNumber: 'OF-1041',
    customerId: 'c1',
    customerName: 'Salma Ben Ali',
    customerPhone: '+216 22 410 512',
    channel: 'instagram',
    status: 'delivered',
    paymentStatus: 'paid',
    items: [
      { id: 'i1', productId: 'p1', title: 'Vase Céramique', sku: 'CER-01', unitPriceTnd: 120, quantity: 2 },
    ],
    shippingFeeTnd: 8,
    city: 'Tunis',
    address: 'Les Berges du Lac',
    notes: '',
    createdAt: '2026-12-20T10:00:00Z',
    updatedAt: '2026-12-20T12:00:00Z',
    events: [],
  },
  {
    id: 'o2',
    orderNumber: 'OF-1042',
    customerId: 'c2',
    customerName: 'Youssef Trabelsi',
    customerPhone: '+216 55 901 234',
    channel: 'whatsapp',
    status: 'pending',
    paymentStatus: 'cod',
    items: [
      { id: 'i2', productId: 'p2', title: 'Élixir Olive', sku: 'OLV-02', unitPriceTnd: 85, quantity: 1 },
    ],
    shippingFeeTnd: 7,
    city: 'Sousse',
    address: 'Boulevard 14 Janvier',
    notes: '',
    createdAt: '2026-12-21T09:00:00Z',
    updatedAt: '2026-12-21T09:00:00Z',
    events: [],
  },
  {
    id: 'o3',
    orderNumber: 'OF-1043',
    customerId: 'c1',
    customerName: 'Salma Ben Ali',
    customerPhone: '+216 22 410 512',
    channel: 'website',
    status: 'cancelled',
    paymentStatus: 'refunded',
    items: [
      { id: 'i3', productId: 'p1', title: 'Vase Céramique', sku: 'CER-01', unitPriceTnd: 120, quantity: 1 },
    ],
    shippingFeeTnd: 8,
    city: 'Tunis',
    address: 'Les Berges du Lac',
    notes: '',
    createdAt: '2026-12-22T14:00:00Z',
    updatedAt: '2026-12-22T15:00:00Z',
    events: [],
  },
];

test('computes order subtotal and total correctly', () => {
  assert.equal(computeOrderSubtotalTnd(sampleOrders[0]), 240);
  assert.equal(computeOrderTotalTnd(sampleOrders[0]), 248);
  assert.equal(computeOrderTotalTnd(sampleOrders[1]), 92);
});

test('excludes cancelled orders from dashboard revenue and AOV', () => {
  const metrics = computeDashboardMetrics(sampleOrders);
  assert.equal(metrics.totalRevenueTnd, 340);
  assert.equal(metrics.totalOrders, 3);
  assert.equal(metrics.pendingOrders, 1);
  assert.equal(metrics.averageOrderValueTnd, 170);
  assert.equal(metrics.channelBreakdown.length, 2);
});

test('filters orders by status, channel, and search query', () => {
  assert.equal(filterOrders(sampleOrders, { query: '', status: 'pending', channel: 'all' }).length, 1);
  assert.equal(filterOrders(sampleOrders, { query: 'sousse', status: 'all', channel: 'whatsapp' }).length, 1);
  assert.equal(filterOrders(sampleOrders, { query: 'CER-01', status: 'all', channel: 'all' }).length, 2);
});

test('detects low stock variants accurately', () => {
  const products: Product[] = [
    {
      id: 'p1',
      title: 'Test Product',
      sku: 'TST',
      category: 'Test',
      description: '',
      imageUrl: null,
      basePriceTnd: 100,
      isActive: true,
      variants: [
        { id: 'v1', label: 'Std', sku: 'TST-S', priceTnd: 100, stock: 3, lowStockThreshold: 5 },
        { id: 'v2', label: 'Lrg', sku: 'TST-L', priceTnd: 120, stock: 12, lowStockThreshold: 5 },
      ],
    },
  ];
  const low = getLowStockVariants(products);
  assert.equal(low.length, 1);
  assert.equal(low[0].sku, 'TST-S');
});

test('generates sequential order number and valid CSV', () => {
  assert.equal(generateNextOrderNumber(sampleOrders), 'OF-1044');
  const csv = generateOrdersCsv(sampleOrders.slice(0, 1), 'TND');
  assert.ok(csv.includes('OF-1041'));
  assert.ok(csv.includes('248.00'));
});

test('formats currencies without throwing', () => {
  assert.ok(formatMoney(100, 'TND', 'fr').includes('TND'));
  assert.ok(formatMoney(100, 'EUR', 'fr').includes('€'));
});

import { findCustomerByPhone, isAvailableQuantity, resolveOrderLines, matchDraftLines } from './orderCreation';


test('matches customers by normalized phone and rejects empty numbers', () => {
  const customer = {
    id: 'c1', fullName: 'Test', email: '', phone: '+216 22 410 512',
    city: 'Tunis', address: '', preferredChannel: 'manual' as const,
    segment: 'new' as const, notes: '', joinedAt: '2026-12-20T00:00:00Z',
  };
  assert.equal(findCustomerByPhone([customer], '21622410512')?.id, 'c1');
  assert.equal(findCustomerByPhone([customer], ''), undefined);
});

test('requires a positive whole quantity within stock', () => {
  assert.equal(isAvailableQuantity(2, 2), true);
  assert.equal(isAvailableQuantity(3, 2), false);
  assert.equal(isAvailableQuantity(0, 2), false);
  assert.equal(isAvailableQuantity(1.5, 2), false);
  assert.equal(isAvailableQuantity(-1, 2), false);
});

test('matches all extracted items and checks combined stock', () => {
  const products: Product[] = [{
    id: 'p1', title: 'Café', sku: 'C1', category: '', description: '', imageUrl: null,
    basePriceTnd: 10, isActive: true,
    variants: [{ id: 'v1', label: 'Standard', sku: 'C1-S', priceTnd: 10, stock: 3, lowStockThreshold: 1 }],
  }];
  const lines = matchDraftLines(products, [{ productName: 'Cafe', quantity: 2 }, { productName: 'C1', quantity: 1 }]);
  assert.ok(lines);
  assert.equal(resolveOrderLines(products, lines)?.[0].quantity, 3);
  assert.equal(matchDraftLines(products, [{ productName: 'Unknown', quantity: 1 }]), null);
  assert.equal(matchDraftLines(products, [{ productName: 'Cafe', quantity: 2 }, { productName: 'Cafe', quantity: 2 }]), null);
});

import { computeWeeklyRevenue } from './domain';

test('weekly revenue uses actual non-cancelled orders and UTC week boundaries', () => {
  const weeks = computeWeeklyRevenue(sampleOrders, new Date('2026-12-22T18:00:00Z'));
  assert.equal(weeks.length, 6);
  assert.equal(weeks[5].date, '12-21');
  assert.equal(weeks[5].revenueTnd, 92);
  assert.equal(weeks[4].revenueTnd, 248);
  assert.equal(weeks.reduce((sum, week) => sum + week.orders, 0), 2);
});

import { parseWorkspaceBackup } from './workspaceBackup';

test('accepts versioned workspace backups and rejects malformed records', () => {
  const backup = {
    version: 1, exportedAt: '2026-12-27T00:00:00Z', locale: 'ar', currency: 'TND', theme: 'light',
    orders: [], customers: [], products: [], movements: [], conversations: [], automations: [],
  };
  assert.equal(parseWorkspaceBackup(JSON.stringify(backup)).locale, 'ar');
  assert.throws(() => parseWorkspaceBackup('{'));
  assert.throws(() => parseWorkspaceBackup(JSON.stringify({ ...backup, version: 2 })));
  assert.throws(() => parseWorkspaceBackup(JSON.stringify({ ...backup, orders: [{ id: 'bad' }] })));
  assert.throws(() => parseWorkspaceBackup(JSON.stringify({ ...backup, products: [null] })));
});
