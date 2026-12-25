import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type { Currency, Locale, Order } from '../../types/domain';
import type { Translations } from '../../lib/i18n';
import { computeDashboardMetrics, convertFromTnd, formatMoney } from '../../lib/domain';
import { SurfaceCard } from '../../components/ui/Primitives';

export function AnalyticsView({
  orders,
  currency,
  locale,
  t,
}: {
  orders: Order[];
  currency: Currency;
  locale: Locale;
  t: Translations;
}) {
  const metrics = useMemo(() => computeDashboardMetrics(orders), [orders]);

  const barData = useMemo(
    () =>
      metrics.channelBreakdown.map((row) => ({
        name: t.channel[row.channel],
        revenue: Number(convertFromTnd(row.revenueTnd, currency).toFixed(2)),
        orders: row.orders,
      })),
    [metrics, currency, t],
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          {t.nav.analytics}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Analyse de la performance commerciale par canal · {t.demoNotice}
        </p>
      </div>

      <SurfaceCard className="p-6">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Revenu actif par canal ({currency})
        </h2>
        <div className="h-[300px] w-full mt-6">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 12, fill: 'var(--text-secondary)' }}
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
              />
              <Bar dataKey="revenue" fill="var(--accent-primary)" radius={[6, 6, 0, 0]} maxBarSize={56} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </SurfaceCard>

      <SurfaceCard className="overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
              <th className="py-3 px-5 text-start font-medium">Canal</th>
              <th className="py-3 px-3 text-end font-medium">Commandes</th>
              <th className="py-3 px-3 text-end font-medium">Part du CA</th>
              <th className="py-3 px-5 text-end font-medium">Revenu</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {metrics.channelBreakdown.map((row) => (
              <tr key={row.channel}>
                <td className="py-3 px-5 text-xs font-medium text-[var(--text-primary)]">
                  {t.channel[row.channel]}
                </td>
                <td className="py-3 px-3 text-end font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                  {row.orders}
                </td>
                <td className="py-3 px-3 text-end font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                  {row.sharePct}%
                </td>
                <td className="py-3 px-5 text-end font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
                  {formatMoney(row.revenueTnd, currency, locale)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </SurfaceCard>
    </div>
  );
}
