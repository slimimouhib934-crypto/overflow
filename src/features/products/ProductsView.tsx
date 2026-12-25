import React, { useState } from 'react';
import { Package, Minus, Plus, History } from 'lucide-react';
import type { Currency, InventoryMovement, Locale, Product } from '../../types/domain';
import type { Translations } from '../../lib/i18n';
import { formatMoney, formatShortDate } from '../../lib/domain';
import { SurfaceCard } from '../../components/ui/Primitives';

interface ProductsViewProps {
  products: Product[];
  movements: InventoryMovement[];
  currency: Currency;
  locale: Locale;
  t: Translations;
  onAdjustStock: (productId: string, variantId: string, delta: number, reason: string) => void;
}

export function ProductsView({
  products,
  movements,
  currency,
  locale,
  t,
  onAdjustStock,
}: ProductsViewProps) {
  const [tab, setTab] = useState<'catalog' | 'movements'>('catalog');
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  const visibleProducts = onlyLowStock
    ? products.filter((p) => p.variants.some((v) => v.stock <= v.lowStockThreshold))
    : products;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {t.nav.products}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {products.length} produits actifs · Variantes, SKU et mouvements de stock
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 border border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => setTab('catalog')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                tab === 'catalog'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-subtle)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              <span>Catalogue</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('movements')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                tab === 'movements'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-subtle)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>Mouvements</span>
            </button>
          </div>

          {tab === 'catalog' && (
            <button
              type="button"
              onClick={() => setOnlyLowStock((prev) => !prev)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                onlyLowStock
                  ? 'border-[var(--status-warning)] bg-[var(--status-warning-bg)] text-[var(--status-warning)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              Stock faible uniquement
            </button>
          )}
        </div>
      </div>

      {tab === 'catalog' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {visibleProducts.map((product) => (
            <SurfaceCard key={product.id} className="flex flex-col overflow-hidden">
              <div className="aspect-[4/3] w-full bg-[var(--bg-subtle)] overflow-hidden relative border-b border-[var(--border-hairline)]">
                {product.imageUrl ? (
                  <img
                    src={product.imageUrl}
                    alt={product.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
                    <Package className="h-8 w-8 stroke-[1.5]" />
                    <span className="text-xs font-mono">{product.sku}</span>
                  </div>
                )}
              </div>

              <div className="p-5 flex-1 flex flex-col gap-4">
                <div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {product.category} · <span className="font-mono">{product.sku}</span>
                  </p>
                  <h2 className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                    {product.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {product.description}
                  </p>
                </div>

                <div className="mt-auto border-t border-[var(--border-hairline)] pt-3 flex flex-col divide-y divide-[var(--border-hairline)]">
                  {product.variants.map((v) => {
                    const isLow = v.stock <= v.lowStockThreshold;
                    return (
                      <div key={v.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {v.label}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                            {formatMoney(v.priceTnd, currency, locale)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`font-mono text-xs tabular-nums font-medium ${
                              isLow ? 'text-[var(--status-warning)]' : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {v.stock} u.
                          </span>
                          <div className="flex items-center rounded-md border border-[var(--border-hairline)] overflow-hidden">
                            <button
                              type="button"
                              aria-label={`Retirer 1 unité de ${product.title} ${v.label}`}
                              disabled={v.stock === 0}
                              onClick={() => onAdjustStock(product.id, v.id, -1, 'manual_adjustment')}
                              className="p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Ajouter 1 unité de ${product.title} ${v.label}`}
                              onClick={() => onAdjustStock(product.id, v.id, 1, 'restock')}
                              className="p-1.5 border-s border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </SurfaceCard>
          ))}
        </div>
      ) : (
        <SurfaceCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
                  <th className="py-3 px-5 text-start font-medium">Produit / SKU</th>
                  <th className="py-3 px-3 text-start font-medium">Motif</th>
                  <th className="py-3 px-3 text-start font-medium hidden sm:table-cell">Opérateur</th>
                  <th className="py-3 px-3 text-start font-medium hidden md:table-cell">Date</th>
                  <th className="py-3 px-5 text-end font-medium">Variation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {movements.map((mv) => (
                  <tr key={mv.id} className="hover:bg-[var(--bg-subtle)]/70">
                    <td className="py-3 px-5">
                      <p className="text-xs font-medium text-[var(--text-primary)]">
                        {mv.productTitle} — {mv.variantLabel}
                      </p>
                      <p className="text-[11px] font-mono text-[var(--text-muted)]">{mv.sku}</p>
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--text-secondary)]">
                      {mv.note || mv.reason}
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--text-muted)] hidden sm:table-cell">
                      {mv.actor}
                    </td>
                    <td className="py-3 px-3 text-xs font-mono tabular-nums text-[var(--text-muted)] hidden md:table-cell">
                      {formatShortDate(mv.createdAt, locale)}
                    </td>
                    <td
                      className={`py-3 px-5 text-end font-mono text-xs font-semibold tabular-nums ${
                        mv.delta >= 0 ? 'text-[var(--status-success)]' : 'text-[var(--status-danger)]'
                      }`}
                    >
                      {mv.delta >= 0 ? `+${mv.delta}` : mv.delta}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SurfaceCard>
      )}
    </div>
  );
}
