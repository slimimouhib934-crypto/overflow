import React, { useMemo, useState } from 'react';
import { Send, Lock, Sparkles, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import type {
  Conversation,
  Currency,
  Customer,
  ExtractedOrderDraft,
  Locale,
  OrderChannel,
  Product,
} from '../../types/domain';
import type { Translations } from '../../lib/i18n';
import { formatShortDate } from '../../lib/domain';
import { Button, SurfaceCard } from '../../components/ui/Primitives';
import { supabase } from '../../lib/supabase';

interface InboxViewProps {
  conversations: Conversation[];
  customers: Customer[];
  products: Product[];
  currency: Currency;
  locale: Locale;
  t: Translations;
  onSendMessage: (conversationId: string, body: string, isInternalNote: boolean) => void;
  onChangeStatus: (conversationId: string, status: Conversation['status']) => void;
  onAssign: (conversationId: string, assignee: string) => void;
  onCreateOrderFromDraft: (draft: ExtractedOrderDraft, channel: OrderChannel) => void;
  onNotify: (title: string, description?: string, tone?: 'success' | 'info' | 'warning' | 'danger') => void;
  organizationId: string;
  storeId: string;
}

export function InboxView({
  conversations,
  customers,
  products,
  locale,
  t,
  onSendMessage,
  onChangeStatus,
  onAssign,
  onCreateOrderFromDraft,
  onNotify,
  organizationId,
  storeId,
}: InboxViewProps) {
  const [channelFilter, setChannelFilter] = useState<'all' | 'instagram' | 'whatsapp' | 'website'>('all');
  const [selectedId, setSelectedId] = useState(conversations[0]?.id ?? '');
  const [composer, setComposer] = useState('');
  const [isNote, setIsNote] = useState(false);

  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [draft, setDraft] = useState<ExtractedOrderDraft | null>(null);

  const filtered = useMemo(
    () =>
      channelFilter === 'all'
        ? conversations
        : conversations.filter((c) => c.channel === channelFilter),
    [conversations, channelFilter],
  );

  const activeConv =
    filtered.find((c) => c.id === selectedId) ?? filtered[0] ?? null;

  const activeCustomer = useMemo(
    () =>
      activeConv
        ? customers.find((c) => c.id === activeConv.customerId) ?? null
        : null,
    [customers, activeConv],
  );

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !composer.trim()) return;
    onSendMessage(activeConv.id, composer.trim(), isNote);
    setComposer('');
  };

  const handleExtractOrder = async () => {
    if (!activeConv) return;
    setExtracting(true);
    setExtractError(null);
    setDraft(null);

    const transcript = activeConv.messages
      .filter((m) => m.sender !== 'internal_note')
      .map((m) => `${m.sender === 'customer' ? 'Client' : 'Agent'} (${m.authorName}): ${m.body}`)
      .join('\n');

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Session expirée. Reconnectez-vous.');
      const response = await fetch('/api/ai/extract-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          orgId: organizationId,
          storeId,
          transcript,
          catalogNames: products.map((p) => p.title),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setExtractError(data?.message || data?.error || 'Erreur lors de l’analyse.');
        return;
      }
      setDraft(data.extracted);
      onNotify('Extraction terminée', 'Vérifiez les champs avant de créer la commande.', 'info');
    } catch {
      setExtractError('Impossible de joindre le serveur d’extraction.');
    } finally {
      setExtracting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {t.nav.inbox}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Conversations simulées ({t.demoNotice}) · Prêt pour webhooks Instagram et WhatsApp
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 border border-[var(--border-hairline)] overflow-x-auto">
          {(['all', 'instagram', 'whatsapp', 'website'] as const).map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => {
                setChannelFilter(ch);
                setDraft(null);
                setExtractError(null);
              }}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                channelFilter === ch
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-subtle)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {ch === 'all' ? t.all : t.channel[ch]}
            </button>
          ))}
        </div>
      </div>

      <SurfaceCard className="grid grid-cols-1 lg:grid-cols-12 overflow-hidden min-h-[560px]">
        {/* Left Pane: Conversation List */}
        <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-e border-[var(--border-hairline)] flex flex-col">
          <div className="px-4 py-3 border-b border-[var(--border-hairline)] text-xs font-medium text-[var(--text-muted)]">
            {filtered.length} conversation(s)
          </div>
          <div className="divide-y divide-[var(--border-hairline)] overflow-y-auto max-h-[300px] lg:max-h-none flex-1">
            {filtered.map((conv) => {
              const publicMessages = conv.messages.filter((m) => m.sender !== 'internal_note');
              const lastMsg = publicMessages[publicMessages.length - 1] ?? conv.messages[conv.messages.length - 1];
              const isSelected = activeConv?.id === conv.id;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(conv.id);
                    setDraft(null);
                    setExtractError(null);
                  }}
                  className={`w-full text-start px-4 py-3.5 transition-colors cursor-pointer ${
                    isSelected ? 'bg-[var(--bg-subtle)]' : 'hover:bg-[var(--bg-subtle)]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {conv.customerName}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                      {t.channel[conv.channel]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)] line-clamp-2">
                    {lastMsg?.body ?? ''}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span className="font-mono tabular-nums">
                      {formatShortDate(conv.lastMessageAt, locale)}
                    </span>
                    {conv.unreadCount > 0 && (
                      <span className="font-mono font-semibold text-[var(--accent-primary)]">
                        {conv.unreadCount} non lu
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Center Pane: Message Thread */}
        <div className="lg:col-span-6 flex flex-col border-b lg:border-b-0 lg:border-e border-[var(--border-hairline)]">
          {activeConv ? (
            <>
              <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    {activeConv.customerName}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {t.channel[activeConv.channel]} · <span className="font-mono">{activeConv.handleOrPhone}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label="Statut de conversation"
                    value={activeConv.status}
                    onChange={(e) => onChangeStatus(activeConv.id, e.target.value as Conversation['status'])}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-secondary)]"
                  >
                    <option value="open">Ouverte</option>
                    <option value="pending">En attente</option>
                    <option value="resolved">Résolue</option>
                  </select>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={handleExtractOrder}
                    disabled={extracting}
                  >
                    {extracting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    )}
                    <span>Extraire (IA)</span>
                  </Button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3.5 max-h-[420px] lg:max-h-[440px]">
                {activeConv.messages.map((msg) => {
                  if (msg.sender === 'internal_note') {
                    return (
                      <div
                        key={msg.id}
                        className="rounded-lg border border-[var(--border-hairline)] bg-[var(--status-warning-bg)] px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-1.5 text-[var(--status-warning)] font-medium mb-0.5">
                          <Lock className="h-3 w-3" />
                          <span>Note interne · {msg.authorName}</span>
                        </div>
                        <p className="text-[var(--text-primary)]">{msg.body}</p>
                      </div>
                    );
                  }
                  const isAgent = msg.sender === 'agent';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col max-w-[85%] ${isAgent ? 'self-end items-end' : 'self-start items-start'}`}
                    >
                      <div
                        className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                          isAgent
                            ? 'bg-[var(--accent-primary)] text-white'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                        }`}
                      >
                        {msg.body}
                      </div>
                      <span className="mt-1 text-[11px] font-mono text-[var(--text-muted)]">
                        {msg.authorName} · {formatShortDate(msg.timestamp, locale)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSend} className="p-4 border-t border-[var(--border-hairline)] flex flex-col gap-2.5">
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setIsNote(false)}
                    className={`font-medium cursor-pointer ${!isNote ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'}`}
                  >
                    Réponse client
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsNote(true)}
                    className={`font-medium cursor-pointer flex items-center gap-1 ${isNote ? 'text-[var(--status-warning)]' : 'text-[var(--text-muted)]'}`}
                  >
                    <Lock className="h-3 w-3" />
                    <span>Note interne</span>
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={composer}
                    onChange={(e) => setComposer(e.target.value)}
                    placeholder={
                      isNote
                        ? 'Ajouter une note visible uniquement par votre équipe…'
                        : 'Écrire une réponse (simulation locale)…'
                    }
                    aria-label="Message"
                    className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                  <Button type="submit" variant="primary" size="sm">
                    <Send className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Envoyer</span>
                  </Button>
                </div>
              </form>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-xs text-[var(--text-muted)]">
              Sélectionnez une conversation.
            </div>
          )}
        </div>

        {/* Right Pane: Customer Context + AI Extraction Result */}
        <div className="lg:col-span-3 p-5 flex flex-col gap-5 bg-[var(--bg-canvas)]/40">
          {activeConv && (
            <>
              <div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)] mb-2">
                  Assignation
                </h3>
                <select
                  aria-label="Membre assigné"
                  value={activeConv.assignedTo}
                  onChange={(e) => onAssign(activeConv.id, e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="Amira Ben Salah">Amira Ben Salah</option>
                  <option value="Rami Toumi">Rami Toumi</option>
                  <option value="Lina Bouazizi">Lina Bouazizi</option>
                </select>
              </div>

              {activeCustomer && (
                <div className="border-t border-[var(--border-hairline)] pt-4 flex flex-col gap-1 text-xs">
                  <h3 className="font-semibold text-[var(--text-primary)] mb-1">Fiche client</h3>
                  <p className="text-[var(--text-primary)]">{activeCustomer.fullName}</p>
                  <p className="font-mono text-[var(--text-secondary)]">{activeCustomer.phone}</p>
                  <p className="text-[var(--text-muted)]">{activeCustomer.city}</p>
                  {activeCustomer.notes && (
                    <p className="mt-2 text-[var(--text-secondary)] leading-relaxed">
                      {activeCustomer.notes}
                    </p>
                  )}
                </div>
              )}

              <div className="border-t border-[var(--border-hairline)] pt-4">
                <h3 className="text-xs font-semibold text-[var(--text-primary)] mb-2">
                  Extraction de commande IA
                </h3>
                {!extracting && !extractError && !draft && (
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    Cliquez sur « Extraire (IA) » pour analyser la conversation (français, anglais ou derja) et pré-remplir une commande.
                  </p>
                )}

                {extractError && (
                  <div className="flex items-start gap-2 rounded-lg border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] p-3 text-xs text-[var(--status-danger)]">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{extractError}</span>
                  </div>
                )}

                {draft && (
                  <div className="flex flex-col gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 text-xs">
                    <div className="flex items-center gap-1.5 text-[var(--status-success)] font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Confiance : {draft.confidence}</span>
                    </div>
                    <div className="space-y-1 text-[var(--text-secondary)]">
                      <p><strong className="text-[var(--text-primary)]">Client :</strong> {draft.customerName || '—'}</p>
                      <p><strong className="text-[var(--text-primary)]">Tél :</strong> <span className="font-mono">{draft.phone || '—'}</span></p>
                      <p><strong className="text-[var(--text-primary)]">Ville :</strong> {draft.city || '—'}</p>
                      <p><strong className="text-[var(--text-primary)]">Adresse :</strong> {draft.address || '—'}</p>
                    </div>
                    {draft.items.length > 0 && (
                      <div className="border-t border-[var(--border-hairline)] pt-2 space-y-1">
                        {draft.items.map((it, idx) => (
                          <p key={idx} className="text-[var(--text-primary)]">
                            {it.quantity}× {it.productName} {it.variant ? `(${it.variant})` : ''}
                          </p>
                        ))}
                      </div>
                    )}
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        onCreateOrderFromDraft(draft, activeConv.channel);
                        setDraft(null);
                      }}
                    >
                      Créer la commande
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </SurfaceCard>
    </div>
  );
}
