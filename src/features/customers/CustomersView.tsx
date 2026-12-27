import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { Currency, Customer, CustomerSegment, Locale, Order } from '../../types/domain';
import type { Translations } from '../../lib/i18n';
import { computeCustomerStats, computeOrderTotalTnd, formatMoney, formatShortDate } from '../../lib/domain';
import { Button, Drawer, EmptyState, OrderStatusText, SurfaceCard } from '../../components/ui/Primitives';

interface CustomersViewProps {
  customers: Customer[];
  orders: Order[];
  currency: Currency;
  locale: Locale;
  t: Translations;
  onUpdateCustomerNotes: (customerId: string, notes: string) => void;
  onSaveCustomer: (customer: Customer) => boolean;
  onDeleteCustomer: (id: string) => void;
}

const SEGMENT_LABELS: Record<CustomerSegment, string> = {
  vip: 'VIP',
  returning: 'Récurrent',
  new: 'Nouveau',
  at_risk: 'À relancer',
};

export function CustomersView({
  customers,
  orders,
  currency,
  locale,
  t,
  onUpdateCustomerNotes,
  onSaveCustomer,
  onDeleteCustomer,
}: CustomersViewProps) {
  const [query, setQuery] = useState('');
  const [segment, setSegment] = useState<CustomerSegment | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftNotes, setDraftNotes] = useState('');
  const [editing, setEditing] = useState<Customer | 'new' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const labels = customerLabels[locale];

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers
      .filter((c) => (segment === 'all' ? true : c.segment === segment))
      .filter((c) =>
        !q
          ? true
          : c.fullName.toLowerCase().includes(q) ||
            c.city.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q) ||
            c.email.toLowerCase().includes(q),
      )
      .map((c) => ({ customer: c, stats: computeCustomerStats(c.id, orders) }))
      .sort((a, b) => b.stats.totalSpentTnd - a.stats.totalSpentTnd);
  }, [customers, orders, query, segment]);

  const activeCustomer = customers.find((c) => c.id === selectedId) ?? null;
  const activeOrders = useMemo(
    () =>
      activeCustomer
        ? orders.filter((o) => o.customerId === activeCustomer.id)
        : [],
    [orders, activeCustomer],
  );

  const openCustomer = (c: Customer) => {
    setConfirmDelete(false);
    setSelectedId(c.id);
    setDraftNotes(c.notes);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          {t.nav.customers}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Base clients unifiée · Historique d’achat calculé dynamiquement
        </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setEditing('new')}>{labels.add}</Button>
      </div>

      <SurfaceCard className="p-3.5 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none h-4 w-4 text-[var(--text-muted)] absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un client, une ville, un téléphone…"
            aria-label="Rechercher des clients"
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] ps-9 pe-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 border border-[var(--border-hairline)] overflow-x-auto">
          {(['all', 'vip', 'returning', 'new', 'at_risk'] as const).map((seg) => (
            <button
              key={seg}
              type="button"
              onClick={() => setSegment(seg)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                segment === seg
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-subtle)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {seg === 'all' ? t.all : SEGMENT_LABELS[seg]}
            </button>
          ))}
        </div>
      </SurfaceCard>

      <SurfaceCard className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            title="Aucun profil correspondant"
            description="Modifiez vos critères de recherche pour afficher vos clients."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
                  <th className="py-3 px-5 text-start font-medium">Client</th>
                  <th className="py-3 px-3 text-start font-medium hidden sm:table-cell">Segment</th>
                  <th className="py-3 px-3 text-start font-medium hidden md:table-cell">Canal favori</th>
                  <th className="py-3 px-3 text-end font-medium">Commandes</th>
                  <th className="py-3 px-5 text-end font-medium">Total dépensé</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {rows.map(({ customer, stats }) => (
                  <tr
                    key={customer.id}
                    onClick={() => openCustomer(customer)}
                    className="cursor-pointer transition-colors hover:bg-[var(--bg-subtle)]/70"
                  >
                    <td className="py-3 px-5">
                      <p className="text-xs font-medium text-[var(--text-primary)]">{customer.fullName}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {customer.city} · <span className="font-mono">{customer.phone}</span>
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--text-secondary)] hidden sm:table-cell">
                      {SEGMENT_LABELS[customer.segment]}
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--text-secondary)] hidden md:table-cell">
                      {t.channel[customer.preferredChannel]}
                    </td>
                    <td className="py-3 px-3 text-end font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                      {stats.ordersCount}
                    </td>
                    <td className="py-3 px-5 text-end font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
                      {formatMoney(stats.totalSpentTnd, currency, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>

      {editing && <CustomerEditor customer={editing === 'new' ? undefined : editing} locale={locale}
        onCancel={() => setEditing(null)} onSave={(customer) => { if (onSaveCustomer(customer)) setEditing(null); }} />}
      <Drawer
        open={Boolean(activeCustomer)}
        onClose={() => setSelectedId(null)}
        title={activeCustomer?.fullName ?? ''}
        subtitle={activeCustomer ? `${SEGMENT_LABELS[activeCustomer.segment]} · ${activeCustomer.city}` : undefined}
      >
        {activeCustomer && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap gap-3 text-sm">
              <button type="button" onClick={() => setEditing(activeCustomer)} className="underline">{labels.edit}</button>
              <button type="button" onClick={() => setConfirmDelete(true)} className="underline">{labels.remove}</button>
              {confirmDelete && <>
                <button type="button" onClick={() => { onDeleteCustomer(activeCustomer.id); setConfirmDelete(false); setSelectedId(null); }}>{labels.confirm}</button>
                <button type="button" onClick={() => setConfirmDelete(false)}>{labels.cancel}</button>
              </>}
            </div>
            <div className="flex flex-col gap-1 text-xs">
              <p className="font-mono text-[var(--text-primary)]">{activeCustomer.phone}</p>
              <p className="text-[var(--text-secondary)]">{activeCustomer.email}</p>
              <p className="text-[var(--text-muted)] mt-1">{activeCustomer.address}</p>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-5">
              <label htmlFor="customer-notes" className="block text-xs font-semibold text-[var(--text-primary)] mb-2">
                Notes relation client
              </label>
              <textarea
                id="customer-notes"
                rows={3}
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <div className="mt-2 flex justify-end">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => onUpdateCustomerNotes(activeCustomer.id, draftNotes)}
                >
                  Enregistrer la note
                </Button>
              </div>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-5">
              <h3 className="text-xs font-semibold text-[var(--text-primary)] mb-3">
                Historique des commandes ({activeOrders.length})
              </h3>
              <div className="divide-y divide-[var(--border-hairline)]">
                {activeOrders.map((o) => (
                  <div key={o.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <p className="font-mono font-medium text-[var(--text-primary)]">{o.orderNumber}</p>
                      <p className="text-[var(--text-muted)]">{formatShortDate(o.createdAt, locale)}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <OrderStatusText status={o.status} label={t.status[o.status]} />
                      <span className="font-mono tabular-nums font-medium text-[var(--text-primary)]">
                        {formatMoney(computeOrderTotalTnd(o), currency, locale)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}


const customerLabels = {
  fr: { add: 'Ajouter un client', edit: 'Modifier', remove: 'Supprimer', confirm: 'Confirmer', cancel: 'Annuler', save: 'Enregistrer', name: 'Nom', phone: 'Téléphone', email: 'E-mail', city: 'Ville', address: 'Adresse', channel: 'Canal favori', segment: 'Segment' },
  en: { add: 'Add customer', edit: 'Edit', remove: 'Delete', confirm: 'Confirm', cancel: 'Cancel', save: 'Save', name: 'Name', phone: 'Phone', email: 'Email', city: 'City', address: 'Address', channel: 'Preferred channel', segment: 'Segment' },
  ar: { add: 'إضافة عميل', edit: 'تعديل', remove: 'حذف', confirm: 'تأكيد', cancel: 'إلغاء', save: 'حفظ', name: 'الاسم', phone: 'الهاتف', email: 'البريد الإلكتروني', city: 'المدينة', address: 'العنوان', channel: 'القناة المفضلة', segment: 'الفئة' },
};

function CustomerEditor({ customer, locale, onCancel, onSave }: {
  customer?: Customer; locale: Locale; onCancel: () => void; onSave: (customer: Customer) => void;
}) {
  const l = customerLabels[locale];
  const [draft, setDraft] = useState<Customer>(() => customer ? { ...customer } : {
    id: crypto.randomUUID(), fullName: '', phone: '', email: '', city: '', address: '',
    preferredChannel: 'manual', segment: 'new', notes: '', joinedAt: new Date().toISOString(),
  });
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <form role="dialog" aria-modal="true" aria-label={customer ? l.edit : l.add}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-[var(--bg-surface)] p-5 text-[var(--text-primary)]"
        onSubmit={(event) => { event.preventDefault(); if (draft.fullName.trim()) onSave({ ...draft, fullName: draft.fullName.trim(), phone: draft.phone.trim() }); }}>
        <h2 className="mb-4 text-lg font-semibold">{customer ? l.edit : l.add}</h2>
        <div className="grid gap-3">
          {(['fullName', 'phone', 'email', 'city', 'address'] as const).map((key) => (
            <label key={key} className="grid gap-1 text-sm">{key === 'fullName' ? l.name : l[key]}
              <input required={key === 'fullName'} type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'}
                value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2" />
            </label>
          ))}
          <label className="grid gap-1 text-sm">{l.channel}
            <select value={draft.preferredChannel} onChange={(e) => setDraft({ ...draft, preferredChannel: e.target.value as Customer['preferredChannel'] })}
              className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2">
              {(['manual', 'instagram', 'whatsapp', 'website'] as const).map((channel) => <option key={channel} value={channel}>{channel}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">{l.segment}
            <select value={draft.segment} onChange={(e) => setDraft({ ...draft, segment: e.target.value as CustomerSegment })}
              className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2">
              {(Object.keys(SEGMENT_LABELS) as CustomerSegment[]).map((segment) => <option key={segment} value={segment}>{SEGMENT_LABELS[segment]}</option>)}
            </select>
          </label>
          <div className="flex justify-end gap-4">
            <button type="button" onClick={onCancel}>{l.cancel}</button>
            <button type="submit" className="rounded bg-[var(--text-primary)] px-4 py-2 text-[var(--bg-surface)]">{l.save}</button>
          </div>
        </div>
      </form>
    </div>
  );
}
