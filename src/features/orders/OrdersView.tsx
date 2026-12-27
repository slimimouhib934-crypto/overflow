import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Search,
  Download,
  List,
  Kanban,
  ArrowUpDown,
  Plus,
  Send,
} from 'lucide-react';
import type {
  Currency,
  Locale,
  Order,
  OrderChannel,
  OrderStatus,
  Product,
} from '../../types/domain';
import type { Translations } from '../../lib/i18n';
import {
  computeOrderSubtotalTnd,
  computeOrderTotalTnd,
  filterOrders,
  formatMoney,
  formatShortDate,
  generateOrdersCsv,
} from '../../lib/domain';
import { MOTION_SPRING } from '../../components/motion/motionTokens';
import {
  Button,
  Drawer,
  EmptyState,
  Input,
  Modal,
  OrderStatusText,
  Select,
  SurfaceCard,
} from '../../components/ui/Primitives';

interface OrdersViewProps {
  orders: Order[];
  products: Product[];
  currency: Currency;
  locale: Locale;
  t: Translations;
  selectedOrderId: string | null;
  onSelectOrder: (id: string | null) => void;
  onUpdateStatus: (orderId: string, status: OrderStatus) => void;
  onBulkUpdateStatus: (orderIds: string[], status: OrderStatus) => void;
  onAddNote: (orderId: string, note: string) => void;
  onCreateOrder: (payload: {
    customerName: string;
    customerPhone: string;
    city: string;
    address: string;
    channel: OrderChannel;
    productId: string;
    variantId: string;
    quantity: number;
    shippingFeeTnd: number;
    notes: string;
  }) => void;
  createModalOpen: boolean;
  onOpenCreateModal: () => void;
  onCloseCreateModal: () => void;
  onNotify: (title: string, description?: string, tone?: 'success' | 'info' | 'warning' | 'danger') => void;
}

const KANBAN_COLUMNS: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'shipped', 'delivered'];

export function OrdersView({
  orders,
  products,
  currency,
  locale,
  t,
  selectedOrderId,
  onSelectOrder,
  onUpdateStatus,
  onBulkUpdateStatus,
  onAddNote,
  onCreateOrder,
  createModalOpen,
  onOpenCreateModal,
  onCloseCreateModal,
  onNotify,
}: OrdersViewProps) {
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [channelFilter, setChannelFilter] = useState<OrderChannel | 'all'>('all');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [noteInput, setNoteInput] = useState('');
  const [draggedOrderId, setDraggedOrderId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<OrderStatus | null>(null);

  const filtered = useMemo(() => {
    const base = filterOrders(orders, { query, status: statusFilter, channel: channelFilter });
    return [...base].sort((a, b) =>
      sortAsc
        ? a.createdAt.localeCompare(b.createdAt)
        : b.createdAt.localeCompare(a.createdAt),
    );
  }, [orders, query, statusFilter, channelFilter, sortAsc]);

  const activeOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId],
  );

  const toggleAll = () => {
    if (selectedIds.length === filtered.length && filtered.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((o) => o.id));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleExport = () => {
    const csv = generateOrdersCsv(filtered, currency);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `orderflow-commandes-${currency.toLowerCase()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    onNotify('Export CSV généré', `${filtered.length} commande(s) exportée(s).`, 'success');
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !noteInput.trim()) return;
    onAddNote(activeOrder.id, noteInput.trim());
    setNoteInput('');
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {t.nav.orders}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {filtered.length} commande(s) · Gestion unifiée multi-canaux
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 border border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`relative flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                viewMode === 'table' ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {viewMode === 'table' && (
                <motion.span
                  layoutId="ordersViewSwitch"
                  transition={MOTION_SPRING.nav}
                  className="absolute inset-0 rounded-md bg-[var(--bg-surface)] shadow-[var(--shadow-subtle)]"
                  aria-hidden="true"
                />
              )}
              <List className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`relative flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                viewMode === 'kanban' ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {viewMode === 'kanban' && (
                <motion.span
                  layoutId="ordersViewSwitch"
                  transition={MOTION_SPRING.nav}
                  className="absolute inset-0 rounded-md bg-[var(--bg-surface)] shadow-[var(--shadow-subtle)]"
                  aria-hidden="true"
                />
              )}
              <Kanban className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">Kanban</span>
            </button>
          </div>
          <Button variant="secondary" size="sm" onClick={handleExport}>
            <Download className="h-3.5 w-3.5" />
            <span>{t.exportCsv}</span>
          </Button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <SurfaceCard className="p-3.5 flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none h-4 w-4 text-[var(--text-muted)] absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label="Rechercher des commandes"
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] ps-9 pe-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as OrderStatus | 'all')}
            aria-label="Filtrer par statut"
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            <option value="all">Tous les statuts</option>
            {(['pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]).map((st) => (
              <option key={st} value={st}>{t.status[st]}</option>
            ))}
          </select>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as OrderChannel | 'all')}
            aria-label="Filtrer par canal"
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            <option value="all">Tous les canaux</option>
            {(['instagram', 'whatsapp', 'website', 'manual'] as OrderChannel[]).map((ch) => (
              <option key={ch} value={ch}>{t.channel[ch]}</option>
            ))}
          </select>

          <Button variant="ghost" size="sm" onClick={() => setSortAsc((prev) => !prev)}>
            <ArrowUpDown className="h-3.5 w-3.5" />
            <span>{sortAsc ? 'Plus anciennes' : 'Plus récentes'}</span>
          </Button>
        </div>
      </SurfaceCard>

      {/* Bulk Action Bar */}
      {viewMode === 'table' && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-2.5 text-xs">
          <span className="font-medium text-[var(--text-primary)]">
            {selectedIds.length} commande(s) sélectionnée(s)
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                onBulkUpdateStatus(selectedIds, 'confirmed');
                setSelectedIds([]);
              }}
            >
              Marquer Confirmée
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                onBulkUpdateStatus(selectedIds, 'shipped');
                setSelectedIds([]);
              }}
            >
              Marquer Expédiée
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
              Effacer
            </Button>
          </div>
        </div>
      )}

      {/* Main Content: Table vs Kanban */}
      {filtered.length === 0 ? (
        <SurfaceCard>
          <EmptyState
            title="Aucune commande trouvée"
            description="Ajustez vos filtres de recherche ou créez une nouvelle commande manuellement."
            action={
              <Button variant="secondary" size="sm" onClick={() => { setQuery(''); setStatusFilter('all'); setChannelFilter('all'); }}>
                Réinitialiser les filtres
              </Button>
            }
          />
        </SurfaceCard>
      ) : viewMode === 'table' ? (
        <SurfaceCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
                  <th className="py-3 ps-4 pe-2 text-start w-10">
                    <input
                      type="checkbox"
                      aria-label="Sélectionner toutes les commandes"
                      checked={selectedIds.length === filtered.length && filtered.length > 0}
                      onChange={toggleAll}
                      className="h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-[var(--accent-primary)] cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-3 text-start font-medium">Numéro</th>
                  <th className="py-3 px-3 text-start font-medium">Client</th>
                  <th className="py-3 px-3 text-start font-medium hidden md:table-cell">Articles</th>
                  <th className="py-3 px-3 text-start font-medium hidden sm:table-cell">Canal</th>
                  <th className="py-3 px-3 text-start font-medium">Statut</th>
                  <th className="py-3 px-3 text-start font-medium hidden lg:table-cell">Date</th>
                  <th className="py-3 px-5 text-end font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filtered.map((order) => (
                  <tr
                    key={order.id}
                    className="transition-colors hover:bg-[var(--bg-subtle)]/70"
                  >
                    <td className="py-3 ps-4 pe-2">
                      <input
                        type="checkbox"
                        aria-label={`Sélectionner ${order.orderNumber}`}
                        checked={selectedIds.includes(order.id)}
                        onChange={() => toggleOne(order.id)}
                        className="h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-[var(--accent-primary)] cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => onSelectOrder(order.id)}
                        className="font-mono text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                      >
                        {order.orderNumber}
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => onSelectOrder(order.id)}
                        className="text-start cursor-pointer"
                      >
                        <div className="text-xs font-medium text-[var(--text-primary)]">{order.customerName}</div>
                        <div className="text-xs text-[var(--text-muted)]">{order.city} · {order.customerPhone}</div>
                      </button>
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--text-secondary)] hidden md:table-cell">
                      {order.items.reduce((acc, i) => acc + i.quantity, 0)} art.
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--text-secondary)] hidden sm:table-cell">
                      {t.channel[order.channel]}
                    </td>
                    <td className="py-3 px-3">
                      <OrderStatusText status={order.status} label={t.status[order.status]} />
                    </td>
                    <td className="py-3 px-3 text-xs font-mono tabular-nums text-[var(--text-muted)] hidden lg:table-cell whitespace-nowrap">
                      {formatShortDate(order.createdAt, locale)}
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
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 overflow-x-auto pb-2">
          {KANBAN_COLUMNS.map((colStatus) => {
            const colOrders = filtered.filter((o) => o.status === colStatus);
            const isOver = dragOverCol === colStatus;
            return (
              <div
                key={colStatus}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(colStatus);
                }}
                onDragLeave={() => setDragOverCol(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverCol(null);
                  const id = draggedOrderId || e.dataTransfer.getData('text/plain');
                  if (id) onUpdateStatus(id, colStatus);
                  setDraggedOrderId(null);
                }}
                className={`flex flex-col rounded-xl border p-3 min-h-[340px] transition-colors ${
                  isOver
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60'
                }`}
              >
                <div className="flex items-center justify-between px-1 pb-3">
                  <OrderStatusText status={colStatus} label={t.status[colStatus]} />
                  <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                    {colOrders.length}
                  </span>
                </div>

                <div className="flex flex-col gap-2.5 flex-1">
                  {colOrders.map((order) => (
                    <motion.div
                      layout
                      key={order.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedOrderId(order.id);
                        if ('dataTransfer' in e && e.dataTransfer) {
                          (e.dataTransfer as DataTransfer).setData('text/plain', order.id);
                        }
                      }}
                      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-subtle)] cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectOrder(order.id)}
                          className="font-mono text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                        >
                          {order.orderNumber}
                        </button>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {t.channel[order.channel]}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-medium text-[var(--text-primary)] truncate">
                        {order.customerName}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        {order.city}
                      </p>
                      <div className="mt-3 pt-2.5 border-t border-[var(--border-hairline)] flex flex-col gap-2">
                        <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                          {formatMoney(computeOrderTotalTnd(order), currency, locale)}
                        </span>
                        <select
                          aria-label={`Statut de ${order.orderNumber}`}
                          value={order.status}
                          onChange={(e) => onUpdateStatus(order.id, e.target.value as OrderStatus)}
                          className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] text-[var(--text-secondary)] cursor-pointer focus:border-[var(--accent-primary)] focus:outline-none"
                        >
                          {KANBAN_COLUMNS.map((s) => (
                            <option key={s} value={s}>{t.status[s]}</option>
                          ))}
                          <option value="cancelled">{t.status.cancelled}</option>
                        </select>
                      </div>
                    </motion.div>
                  ))}
                  {colOrders.length === 0 && (
                    <div className="flex flex-1 items-center justify-center text-xs text-[var(--text-muted)] py-8">
                      Glisser une commande ici
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Order Detail Drawer */}
      <Drawer
        open={Boolean(activeOrder)}
        onClose={() => onSelectOrder(null)}
        title={activeOrder ? `Commande ${activeOrder.orderNumber}` : ''}
        subtitle={activeOrder ? `${t.channel[activeOrder.channel]} · ${formatShortDate(activeOrder.createdAt, locale)}` : undefined}
      >
        {activeOrder && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <label htmlFor="drawer-order-status" className="text-xs font-medium text-[var(--text-muted)]">
                Statut de la commande
              </label>
              <select
                id="drawer-order-status"
                value={activeOrder.status}
                onChange={(e) => onUpdateStatus(activeOrder.id, e.target.value as OrderStatus)}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                {(['pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]).map((st) => (
                  <option key={st} value={st}>{t.status[st]}</option>
                ))}
              </select>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-5">
              <h3 className="text-xs font-semibold text-[var(--text-primary)] mb-2">Client & livraison</h3>
              <p className="text-sm font-medium text-[var(--text-primary)]">{activeOrder.customerName}</p>
              <p className="text-xs font-mono text-[var(--text-secondary)] mt-0.5">{activeOrder.customerPhone}</p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                {activeOrder.address}, {activeOrder.city}
              </p>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-5">
              <h3 className="text-xs font-semibold text-[var(--text-primary)] mb-3">Articles</h3>
              <div className="divide-y divide-[var(--border-hairline)]">
                {activeOrder.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <p className="font-medium text-[var(--text-primary)]">{item.title}</p>
                      <p className="text-[var(--text-muted)]">
                        {item.variantLabel ? `${item.variantLabel} · ` : ''}
                        <span className="font-mono">{item.sku}</span> · ×{item.quantity}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums font-medium text-[var(--text-primary)]">
                      {formatMoney(item.unitPriceTnd * item.quantity, currency, locale)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-3 pt-3 border-t border-[var(--border-hairline)] flex flex-col gap-1.5 text-xs">
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Sous-total</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(computeOrderSubtotalTnd(activeOrder), currency, locale)}
                  </span>
                </div>
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Livraison</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(activeOrder.shippingFeeTnd, currency, locale)}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-semibold text-[var(--text-primary)] pt-1.5 border-t border-[var(--border-hairline)]">
                  <span>Total</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(computeOrderTotalTnd(activeOrder), currency, locale)}
                  </span>
                </div>
              </div>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-5">
              <h3 className="text-xs font-semibold text-[var(--text-primary)] mb-3">
                Chronologie & notes internes
              </h3>
              <form onSubmit={handleSaveNote} className="flex gap-2 mb-4">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Ajouter une note opérationnelle…"
                  aria-label="Note interne"
                  className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <Button type="submit" variant="primary" size="sm">
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </form>

              <div className="flex flex-col gap-3">
                {[...activeOrder.events].reverse().map((ev) => (
                  <div key={ev.id} className="flex flex-col gap-0.5 text-xs border-b border-[var(--border-hairline)] pb-2.5 last:border-b-0">
                    <div className="flex items-center justify-between text-[var(--text-muted)]">
                      <span className="font-medium text-[var(--text-secondary)]">{ev.actor}</span>
                      <span className="font-mono tabular-nums">{formatShortDate(ev.timestamp, locale)}</span>
                    </div>
                    <p className="text-[var(--text-primary)]">{ev.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* New Order Creation Modal */}
      <CreateOrderModal
        open={createModalOpen}
        onClose={onCloseCreateModal}
        products={products}
        currency={currency}
        locale={locale}
        onSubmit={onCreateOrder}
      />
    </div>
  );
}

export function CreateOrderModal({
  open,
  onClose,
  products,
  currency,
  locale,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  products: Product[];
  currency: Currency;
  locale: Locale;
  onSubmit: OrdersViewProps['onCreateOrder'];
}) {
  const availableProducts = products.filter((product) => product.isActive && product.variants.length > 0);
  const firstProduct = availableProducts[0];
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [city, setCity] = useState('Tunis');
  const [address, setAddress] = useState('');
  const [channel, setChannel] = useState<OrderChannel>('instagram');
  const [productId, setProductId] = useState(firstProduct?.id ?? '');
  const selectedProd = availableProducts.find((p) => p.id === productId) ?? firstProduct;
  const [variantId, setVariantId] = useState(firstProduct?.variants[0]?.id ?? '');
  const [quantity, setQuantity] = useState(1);
  const [shippingFeeTnd, setShippingFeeTnd] = useState(8);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const activeVariant =
    selectedProd?.variants.find((v) => v.id === variantId) ?? selectedProd?.variants[0];
  const previewTotalTnd = (activeVariant?.priceTnd ?? 0) * quantity + shippingFeeTnd;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!customerName.trim()) nextErrors.customerName = 'Nom du client requis.';
    if (!customerPhone.trim()) nextErrors.customerPhone = 'Numéro de téléphone requis.';
    if (!city.trim()) nextErrors.city = 'Ville requise.';
    if (!selectedProd || !activeVariant || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > activeVariant.stock) nextErrors.product = 'Sélectionnez un produit et une quantité disponibles.';
    if (!selectedProd || !activeVariant || Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onSubmit({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      city: city.trim(),
      address: address.trim() || city.trim(),
      channel,
      productId: selectedProd.id,
      variantId: activeVariant.id,
      quantity,
      shippingFeeTnd,
      notes: notes.trim(),
    });

    setCustomerName('');
    setCustomerPhone('');
    setAddress('');
    setNotes('');
    setQuantity(1);
    setErrors({});
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Créer une nouvelle commande"
      subtitle="Saisie directe synchronisée avec le stock et le tableau de bord."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            id="co-name"
            label="Nom du client"
            placeholder="Ex : Mehdi Ben Youssef"
            value={customerName}
            onChange={(e) => {
              setCustomerName(e.target.value);
              setErrors((p) => ({ ...p, customerName: '' }));
            }}
            error={errors.customerName}
          />
          <Input
            id="co-phone"
            label="Téléphone"
            placeholder="+216 20 000 000"
            value={customerPhone}
            onChange={(e) => {
              setCustomerPhone(e.target.value);
              setErrors((p) => ({ ...p, customerPhone: '' }));
            }}
            error={errors.customerPhone}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            id="co-city"
            label="Ville"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            error={errors.city}
          />
          <Select
            id="co-channel"
            label="Canal d’origine"
            value={channel}
            onChange={(e) => setChannel(e.target.value as OrderChannel)}
          >
            <option value="instagram">Instagram</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="website">Site web</option>
            <option value="manual">Manuel</option>
          </Select>
        </div>

        <Input
          id="co-address"
          label="Adresse de livraison"
          placeholder="Rue, immeuble, repère…"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[var(--border-hairline)] pt-4">
          <Select
            id="co-prod"
            label="Produit"
            className="sm:col-span-2"
            value={productId}
            onChange={(e) => {
              const p = products.find((x) => x.id === e.target.value);
              setProductId(e.target.value);
              if (p?.variants[0]) setVariantId(p.variants[0].id);
            }}
          >
            {availableProducts.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </Select>

          <Input
            id="co-qty"
            label="Quantité"
            type="number"
            min={1}
            max={99}
            value={quantity}
            onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
          />
        </div>

        {errors.product && <p role="alert" className="text-sm text-[var(--status-danger)]">{errors.product}</p>}
        {selectedProd && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              id="co-var"
              label="Variante"
              value={activeVariant?.id ?? ''}
              onChange={(e) => setVariantId(e.target.value)}
            >
              {selectedProd.variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} ({formatMoney(v.priceTnd, currency, locale)})
                </option>
              ))}
            </Select>
            <Input
              id="co-ship"
              label="Frais de livraison (TND)"
              type="number"
              min={0}
              value={shippingFeeTnd}
              onChange={(e) => setShippingFeeTnd(Math.max(0, Number(e.target.value) || 0))}
            />
          </div>
        )}

        <Input
          id="co-notes"
          label="Note interne (optionnel)"
          placeholder="Instructions transporteur ou cadeau…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-4">
          <div>
            <span className="text-xs text-[var(--text-muted)]">Total estimé</span>
            <p className="font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
              {formatMoney(previewTotalTnd, currency, locale)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit" variant="primary">
              Créer la commande
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
