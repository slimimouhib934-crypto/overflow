import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { ArrowUpRight, AlertTriangle } from 'lucide-react';
import type { Currency, Locale, NavSection, Order, Product } from '../../types/domain';
import type { Translations } from '../../lib/i18n';
import {
  computeDashboardMetrics,
  computeWeeklyRevenue,
  computeOrderTotalTnd,
  convertFromTnd,
  formatMoney,
  formatShortDate,
  getLowStockVariants,
} from '../../lib/domain';
import { AnimatedNumber, RevealBlock } from '../../components/motion/MotionPrimitives';
import { Button, OrderStatusText, SurfaceCard } from '../../components/ui/Primitives';

interface DashboardViewProps {
  orders: Order[];
  products: Product[];
  currency: Currency;
  locale: Locale;
  t: Translations;
  onNavigate: (section: NavSection) => void;
  onSelectOrder: (orderId: string) => void;
}

export function DashboardView({
  orders,
  products,
  currency,
  locale,
  t,
  onNavigate,
  onSelectOrder,
}: DashboardViewProps) {
  const metrics = useMemo(() => computeDashboardMetrics(orders), [orders]);
  const lowStock = useMemo(() => getLowStockVariants(products), [products]);

  const chartData = useMemo(
    () =>
      computeWeeklyRevenue(orders).map((pt) => ({
        date: pt.date,
        revenue: Number(convertFromTnd(pt.revenueTnd, currency).toFixed(2)),
        orders: pt.orders,
      })),
    [orders, currency],
  );

  const overdueOrders = useMemo(() => {
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    return orders.filter((order) => (order.status === 'pending' || order.status === 'confirmed' || order.status === 'preparing') && Date.parse(order.createdAt) < cutoff)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [orders]);

  const recentOrders = useMemo(
    () => [...orders].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 5),
    [orders],
  );

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {t.dashboard.title}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {t.dashboard.subtitle}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => onNavigate('orders')}>
          <span>{t.dashboard.viewAllOrders}</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* KPI Strip — Single flat surface divided by hairlines (anti card-sandwich) */}
      <RevealBlock delay={0.04}>
        <SurfaceCard className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-hairline)] overflow-hidden">
          <div className="p-5 flex flex-col gap-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {t.dashboard.revenue}
            </span>
            <div className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              <AnimatedNumber
                value={metrics.totalRevenueTnd}
                format={(v) => formatMoney(v, currency, locale)}
              />
            </div>
            <span className="text-xs text-[var(--text-secondary)]">
              Commandes actives · Hors annulations
            </span>
          </div>

          <div className="p-5 flex flex-col gap-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {t.dashboard.orders}
            </span>
            <div className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              <AnimatedNumber
                value={metrics.totalOrders}
                format={(v) => Math.round(v).toString()}
              />
            </div>
            <span className="text-xs text-[var(--status-warning)] font-medium">
              {metrics.pendingOrders} {t.dashboard.pendingCountLabel}
            </span>
          </div>

          <div className="p-5 flex flex-col gap-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {t.dashboard.avgOrderValue}
            </span>
            <div className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              <AnimatedNumber
                value={metrics.averageOrderValueTnd}
                format={(v) => formatMoney(v, currency, locale)}
              />
            </div>
            <span className="text-xs text-[var(--text-secondary)]">
              Par commande confirmée
            </span>
          </div>

          <div className="p-5 flex flex-col gap-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {t.dashboard.deliveryRate}
            </span>
            <div className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              <AnimatedNumber
                value={metrics.deliveredRatePct}
                format={(v) =>
                  `${new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'fr-FR', {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  }).format(v)}%`
                }
              />
            </div>
            <span className="text-xs text-[var(--status-success)] font-medium">
              Sur l’ensemble des commandes
            </span>
          </div>
        </SurfaceCard>
      </RevealBlock>

      {overdueOrders.length > 0 && (
        <SurfaceCard className="p-5">
          <div className="mb-3 flex items-center gap-2 text-[var(--status-warning)]">
            <AlertTriangle className="h-4 w-4" />
            <h2 className="text-sm font-semibold">
              {locale === 'ar' ? 'طلبات تحتاج متابعة منذ أكثر من 48 ساعة' : locale === 'en' ? 'Orders awaiting action for over 48 hours' : 'Commandes à suivre depuis plus de 48 h'}
            </h2>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {overdueOrders.slice(0, 5).map((order) => (
              <button type="button" key={order.id} onClick={() => onSelectOrder(order.id)}
                className="flex w-full items-center justify-between gap-3 py-2 text-start text-sm">
                <span>{order.orderNumber} · {order.customerName}</span>
                <span className="text-xs text-[var(--text-muted)]">{formatShortDate(order.createdAt, locale)}</span>
              </button>
            ))}
          </div>
          {overdueOrders.length > 5 && <Button variant="secondary" size="sm" onClick={() => onNavigate('orders')}>
            {locale === 'ar' ? 'عرض جميع الطلبات' : locale === 'en' ? 'View all orders' : 'Voir toutes les commandes'}
          </Button>}
        </SurfaceCard>
      )}

      {/* Main Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <RevealBlock delay={0.1} className="lg:col-span-2 flex">
          <SurfaceCard className="p-5 sm:p-6 flex flex-col w-full">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {t.dashboard.revenueTrend}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Série hebdomadaire des commandes ({currency})
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                6 semaines
              </span>
            </div>

            <div className="h-[260px] w-full mt-auto">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="orderflowAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--accent-primary)" stopOpacity={0.16} />
                      <stop offset="95%" stopColor="var(--accent-primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-elevated)',
                      border: '1px solid var(--border-hairline)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: 'var(--text-primary)',
                    }}
                    formatter={(val: unknown) => [`${Number(val).toFixed(2)} ${currency}`, 'CA']}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="var(--accent-primary)"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#orderflowAreaGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </SurfaceCard>
        </RevealBlock>

        <RevealBlock delay={0.14} className="flex">
          <SurfaceCard className="p-5 sm:p-6 flex flex-col w-full justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {t.dashboard.channelSplit}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Répartition du chiffre d’affaires actif
              </p>

              <div className="mt-6 flex flex-col gap-5">
                {metrics.channelBreakdown.map((item) => (
                  <div key={item.channel} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text-primary)]">
                        {t.channel[item.channel]}
                      </span>
                      <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                        {item.sharePct}% · {formatMoney(item.revenueTnd, currency, locale)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-500"
                        style={{ width: `${Math.max(4, item.sharePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-[var(--border-hairline)] flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Canaux actifs dans la démo</span>
              <button
                type="button"
                onClick={() => onNavigate('integrations')}
                className="font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                Configurer
              </button>
            </div>
          </SurfaceCard>
        </RevealBlock>
      </div>

      {/* Bottom Split: Recent Orders + Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <RevealBlock delay={0.18} className="lg:col-span-2">
          <SurfaceCard className="overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)]">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {t.dashboard.recentActivity}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('orders')}
                className="text-xs font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                Tout afficher
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-start text-xs font-medium text-[var(--text-muted)]">
                    <th className="py-2.5 px-5 text-start font-medium">Commande</th>
                    <th className="py-2.5 px-3 text-start font-medium">Client</th>
                    <th className="py-2.5 px-3 text-start font-medium hidden sm:table-cell">Canal</th>
                    <th className="py-2.5 px-3 text-start font-medium">Statut</th>
                    <th className="py-2.5 px-5 text-end font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {recentOrders.map((order) => (
                    <tr
                      key={order.id}
                      onClick={() => onSelectOrder(order.id)}
                      className="cursor-pointer transition-colors hover:bg-[var(--bg-subtle)]/70"
                    >
                      <td className="py-3 px-5 font-mono text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
                        {order.orderNumber}
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-xs font-medium text-[var(--text-primary)] truncate max-w-[160px]">
                          {order.customerName}
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {order.city} · {formatShortDate(order.createdAt, locale)}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-[var(--text-secondary)] hidden sm:table-cell">
                        {t.channel[order.channel]}
                      </td>
                      <td className="py-3 px-3">
                        <OrderStatusText status={order.status} label={t.status[order.status]} />
                      </td>
                      <td className="py-3 px-5 text-end font-mono text-xs font-medium tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                        {formatMoney(computeOrderTotalTnd(order), currency, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SurfaceCard>
        </RevealBlock>

        <RevealBlock delay={0.22}>
          <SurfaceCard className="overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[var(--status-warning)]" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {t.dashboard.lowStockAlert}
                </h2>
              </div>
              <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                {lowStock.length}
              </span>
            </div>

            {lowStock.length === 0 ? (
              <p className="p-5 text-xs text-[var(--text-muted)]">
                Tous les niveaux de stock sont supérieurs au seuil d’alerte.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {lowStock.map((item) => (
                  <div key={item.variantId} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                        {item.productTitle}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {item.variantLabel} · <span className="font-mono">{item.sku}</span>
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[var(--status-warning)] whitespace-nowrap">
                      {item.stock} rest.
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="px-5 py-3 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => onNavigate('products')}
                className="text-xs font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                Gérer les stocks
              </button>
            </div>
          </SurfaceCard>
        </RevealBlock>
      </div>
    </div>
  );
}
