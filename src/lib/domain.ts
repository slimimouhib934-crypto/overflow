import type {
  Currency,
  Order,
  OrderChannel,
  OrderStatus,
  Product,
} from '../types/domain';

// Indicative conversion rates relative to 1 TND (clearly marked as demo reference)
export const TND_RATES: Record<Currency, number> = {
  TND: 1,
  EUR: 0.30,
  USD: 0.32,
  MAD: 3.18,
};

export function convertFromTnd(amountTnd: number, currency: Currency): number {
  const rate = TND_RATES[currency] ?? 1;
  return amountTnd * rate;
}

export function formatMoney(
  amountTnd: number,
  currency: Currency = 'TND',
  locale: 'fr' | 'en' | 'ar' = 'fr',
): string {
  const converted = convertFromTnd(amountTnd, currency);
  const loc = locale === 'ar' ? 'fr-TN' : locale === 'en' ? 'en-US' : 'fr-FR';
  if (currency === 'TND') {
    return `${new Intl.NumberFormat(loc, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(converted)} TND`;
  }
  return new Intl.NumberFormat(loc, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(converted);
}

export function computeOrderSubtotalTnd(order: Pick<Order, 'items'>): number {
  return order.items.reduce((sum, item) => sum + item.unitPriceTnd * item.quantity, 0);
}

export function computeOrderTotalTnd(order: Pick<Order, 'items' | 'shippingFeeTnd'>): number {
  return computeOrderSubtotalTnd(order) + order.shippingFeeTnd;
}

export interface DashboardMetrics {
  totalRevenueTnd: number;
  totalOrders: number;
  pendingOrders: number;
  averageOrderValueTnd: number;
  deliveredRatePct: number;
  channelBreakdown: Array<{
    channel: OrderChannel;
    orders: number;
    revenueTnd: number;
    sharePct: number;
  }>;
}

export function computeDashboardMetrics(orders: Order[]): DashboardMetrics {
  const activeOrders = orders.filter((o) => o.status !== 'cancelled');
  const totalRevenueTnd = activeOrders.reduce((sum, o) => sum + computeOrderTotalTnd(o), 0);
  const totalOrders = orders.length;
  const pendingOrders = orders.filter(
    (o) => o.status === 'pending' || o.status === 'confirmed',
  ).length;
  const deliveredCount = orders.filter((o) => o.status === 'delivered').length;
  const averageOrderValueTnd =
    activeOrders.length > 0 ? totalRevenueTnd / activeOrders.length : 0;
  const deliveredRatePct =
    totalOrders > 0 ? Math.round((deliveredCount / totalOrders) * 1000) / 10 : 0;

  const channelMap = new Map<OrderChannel, { orders: number; revenueTnd: number }>();
  for (const ch of ['instagram', 'whatsapp', 'website', 'manual'] as OrderChannel[]) {
    channelMap.set(ch, { orders: 0, revenueTnd: 0 });
  }
  for (const o of activeOrders) {
    const entry = channelMap.get(o.channel) ?? { orders: 0, revenueTnd: 0 };
    entry.orders += 1;
    entry.revenueTnd += computeOrderTotalTnd(o);
    channelMap.set(o.channel, entry);
  }

  const channelBreakdown = (['instagram', 'whatsapp', 'website', 'manual'] as OrderChannel[])
    .map((channel) => {
      const entry = channelMap.get(channel)!;
      const sharePct =
        totalRevenueTnd > 0 ? Math.round((entry.revenueTnd / totalRevenueTnd) * 100) : 0;
      return {
        channel,
        orders: entry.orders,
        revenueTnd: Math.round(entry.revenueTnd * 100) / 100,
        sharePct,
      };
    })
    .filter((row) => row.orders > 0);

  return {
    totalRevenueTnd: Math.round(totalRevenueTnd * 100) / 100,
    totalOrders,
    pendingOrders,
    averageOrderValueTnd: Math.round(averageOrderValueTnd * 100) / 100,
    deliveredRatePct,
    channelBreakdown,
  };
}

export function getLowStockVariants(products: Product[]) {
  const result: Array<{
    productId: string;
    productTitle: string;
    variantId: string;
    variantLabel: string;
    sku: string;
    stock: number;
    threshold: number;
  }> = [];

  for (const p of products) {
    for (const v of p.variants) {
      if (v.stock <= v.lowStockThreshold) {
        result.push({
          productId: p.id,
          productTitle: p.title,
          variantId: v.id,
          variantLabel: v.label,
          sku: v.sku,
          stock: v.stock,
          threshold: v.lowStockThreshold,
        });
      }
    }
  }
  return result;
}

export function computeCustomerStats(customerId: string, orders: Order[]) {
  const matched = orders.filter((o) => o.customerId === customerId && o.status !== 'cancelled');
  const totalSpentTnd = matched.reduce((sum, o) => sum + computeOrderTotalTnd(o), 0);
  const lastOrderDate =
    matched.length > 0
      ? matched.map((o) => o.createdAt).sort((a, b) => (a < b ? 1 : -1))[0]
      : null;
  return {
    ordersCount: matched.length,
    totalSpentTnd: Math.round(totalSpentTnd * 100) / 100,
    lastOrderDate,
  };
}

export const ORDER_STATUS_ORDER: OrderStatus[] = [
  'pending',
  'confirmed',
  'preparing',
  'shipped',
  'delivered',
  'cancelled',
];

export function filterOrders(
  orders: Order[],
  params: { query: string; status: OrderStatus | 'all'; channel: OrderChannel | 'all' },
): Order[] {
  const q = params.query.trim().toLowerCase();
  return orders.filter((o) => {
    if (params.status !== 'all' && o.status !== params.status) return false;
    if (params.channel !== 'all' && o.channel !== params.channel) return false;
    if (!q) return true;
    return (
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.customerPhone.toLowerCase().includes(q) ||
      o.city.toLowerCase().includes(q) ||
      o.items.some((i) => i.title.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q))
    );
  });
}

export function generateOrdersCsv(orders: Order[], currency: Currency): string {
  const headers = [
    'Numero',
    'Client',
    'Telephone',
    'Canal',
    'Statut',
    'Paiement',
    'Ville',
    'Sous-total',
    'Livraison',
    'Total',
    'Devise',
    'Date',
  ];
  const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
  const rows = orders.map((o) => {
    const sub = convertFromTnd(computeOrderSubtotalTnd(o), currency).toFixed(2);
    const ship = convertFromTnd(o.shippingFeeTnd, currency).toFixed(2);
    const tot = convertFromTnd(computeOrderTotalTnd(o), currency).toFixed(2);
    return [
      o.orderNumber,
      o.customerName,
      o.customerPhone,
      o.channel,
      o.status,
      o.paymentStatus,
      o.city,
      sub,
      ship,
      tot,
      currency,
      o.createdAt,
    ]
      .map(escape)
      .join(',');
  });
  return [headers.map(escape).join(','), ...rows].join('\n');
}

export function generateNextOrderNumber(orders: Order[]): string {
  const nums = orders
    .map((o) => {
      const m = o.orderNumber.match(/(\d+)$/);
      return m ? Number(m[1]) : 1000;
    })
    .filter((n) => !Number.isNaN(n));
  const max = nums.length > 0 ? Math.max(...nums) : 1040;
  return `OF-${max + 1}`;
}

export function formatShortDate(iso: string, locale: 'fr' | 'en' | 'ar' = 'fr'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const loc = locale === 'ar' ? 'fr-TN' : locale === 'en' ? 'en-GB' : 'fr-FR';
  return new Intl.DateTimeFormat(loc, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function computeWeeklyRevenue(orders: Order[], now: Date = new Date()) {
  const day = 24 * 60 * 60 * 1000;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const monday = today - ((now.getUTCDay() + 6) % 7) * day;
  const weeks = Array.from({ length: 6 }, (_, index) => {
    const start = monday - (5 - index) * 7 * day;
    return { start, date: new Date(start).toISOString().slice(5, 10), revenueTnd: 0, orders: 0 };
  });
  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    const timestamp = Date.parse(order.createdAt);
    if (!Number.isFinite(timestamp) || timestamp > now.getTime()) continue;
    const week = weeks.find((entry) => timestamp >= entry.start && timestamp < entry.start + 7 * day);
    if (week) {
      week.revenueTnd += computeOrderTotalTnd(order);
      week.orders += 1;
    }
  }
  return weeks.map(({ date, revenueTnd, orders: count }) => ({
    date, revenueTnd: Math.round(revenueTnd * 100) / 100, orders: count,
  }));
}
