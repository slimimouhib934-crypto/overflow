import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  RefreshCw,
  Shield,
  AlertCircle,
  AlertTriangle,
  ExternalLink,
  Unlink,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
} from 'lucide-react';
import type {
  InstagramConnectStatus,
  InstagramConnectionState,
  InstagramPermissionStatus,
} from '../../types/domain';
import { formatShortDate } from '../../lib/domain';
import { Button, Modal, SurfaceCard } from '../../components/ui/Primitives';
import { supabase } from '../../lib/supabase';

interface InstagramConnectViewProps {
  onBack: () => void;
  onNotify: (title: string, description?: string, tone?: 'success' | 'info' | 'warning' | 'danger') => void;
  organizationId: string;
  storeId: string;
}

const STATE_META: Record<
  InstagramConnectionState,
  { label: string; toneClass: string; dotClass: string; description: string }
> = {
  NOT_CONNECTED: {
    label: 'Non connecté',
    toneClass: 'text-[var(--text-secondary)]',
    dotClass: 'bg-[var(--text-muted)]',
    description: 'Les identifiants Meta sont détectés. Lancez l’autorisation OAuth pour lier votre compte.',
  },
  CONFIGURATION_REQUIRED: {
    label: 'Configuration requise',
    toneClass: 'text-[var(--status-warning)]',
    dotClass: 'bg-[var(--status-warning)]',
    description: 'Renseignez les variables serveur Instagram avant de pouvoir activer la connexion OAuth.',
  },
  CONNECTING: {
    label: 'Connexion en cours…',
    toneClass: 'text-[var(--status-info)]',
    dotClass: 'bg-[var(--status-info)]',
    description: 'Autorisez OrderFlow dans la fenêtre Instagram sécurisée.',
  },
  CONNECTED: {
    label: 'Connecté et vérifié',
    toneClass: 'text-[var(--status-success)]',
    dotClass: 'bg-[var(--status-success)]',
    description: 'Le compte professionnel a été vérifié côté serveur auprès de graph.instagram.com.',
  },
  EXPIRED: {
    label: 'Session expirée',
    toneClass: 'text-[var(--status-warning)]',
    dotClass: 'bg-[var(--status-warning)]',
    description: 'Le jeton d’accès a expiré ou été révoqué. Reconnectez votre compte Instagram.',
  },
  PERMISSION_REQUIRED: {
    label: 'Permissions requises',
    toneClass: 'text-[var(--status-warning)]',
    dotClass: 'bg-[var(--status-warning)]',
    description: 'Le compte est vérifié mais certaines autorisations de messagerie ou commentaires manquent.',
  },
  ERROR: {
    label: 'Erreur de connexion',
    toneClass: 'text-[var(--status-danger)]',
    dotClass: 'bg-[var(--status-danger)]',
    description: 'La dernière tentative d’autorisation ou de synchronisation a échoué.',
  },
};

const PERMISSION_META: Record<
  string,
  { title: string; summary: string }
> = {
  instagram_business_basic: {
    title: 'Profil professionnel',
    summary: 'Identifiant vérifié, nom d’utilisateur et photo de profil du compte Instagram.',
  },
  instagram_business_manage_messages: {
    title: 'Messages directs',
    summary: 'Lecture et réponse aux conversations clients dans la boîte unifiée.',
  },
  instagram_business_manage_comments: {
    title: 'Commentaires',
    summary: 'Détection et gestion des intentions de commande sous les publications.',
  },
};

const PERM_STATUS_DISPLAY: Record<
  InstagramPermissionStatus,
  { label: string; className: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  not_configured: {
    label: 'Non configuré',
    className: 'text-[var(--text-muted)]',
    Icon: Clock,
  },
  pending: {
    label: 'En attente',
    className: 'text-[var(--status-info)]',
    Icon: Clock,
  },
  granted: {
    label: 'Accordée',
    className: 'text-[var(--status-success)]',
    Icon: CheckCircle2,
  },
  missing: {
    label: 'Manquante',
    className: 'text-[var(--status-danger)]',
    Icon: XCircle,
  },
};

export function InstagramConnectView({ onBack, onNotify, organizationId, storeId }: InstagramConnectViewProps) {
  const [data, setData] = useState<InstagramConnectStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [localConnecting, setLocalConnecting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Session expirée. Reconnectez-vous.');
      const params = new URLSearchParams({ orgId: organizationId, storeId });
      const res = await fetch(`/api/integrations/instagram/status?${params.toString()}`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) throw new Error('Impossible de charger l’état Instagram.');
      const payload: InstagramConnectStatus = await res.json();
      setData(payload);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur réseau');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  // Strict same-origin postMessage listener for OAuth popup completion
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source !== popupRef.current) return;

      if (event.data?.type === 'ORDERFLOW_IG_OAUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setLocalConnecting(false);
        setActionError(null);
        onNotify('Instagram vérifié', 'La connexion a été confirmée côté serveur.', 'success');
        loadStatus();
      } else if (event.data?.type === 'ORDERFLOW_IG_OAUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setLocalConnecting(false);
        const msg = event.data?.error || 'Autorisation Instagram annulée ou refusée.';
        setActionError(msg);
        onNotify('Connexion interrompue', msg, 'warning');
        loadStatus();
      }
    };

    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      stopPolling();
    };
  }, [loadStatus, onNotify]);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
      onNotify('Copié', value, 'info');
    } catch {
      onNotify('Copie impossible', value, 'warning');
    }
  };

  const handleConnect = async () => {
    if (!data?.configured) return;
    setActionError(null);
    setLocalConnecting(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Session expirée. Reconnectez-vous.');
      const res = await fetch('/api/integrations/instagram/initiate', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ orgId: organizationId, storeId }),
      });
      const payload = await res.json();
      if (!res.ok || !payload.authorizationUrl) {
        setLocalConnecting(false);
        setActionError(payload?.message || 'Impossible d’initier OAuth Instagram.');
        loadStatus();
        return;
      }

      const popup = window.open(
        payload.authorizationUrl,
        'orderflow_instagram_oauth',
        'width=560,height=680',
      );
      if (!popup) {
        setLocalConnecting(false);
        setActionError(
          'La fenêtre contextuelle a été bloquée. Autorisez les popups et les cookies tiers pour finaliser la connexion Instagram.',
        );
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollRef.current = window.setInterval(() => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setLocalConnecting(false);
        loadStatus();
      }, 500);
    } catch {
      setLocalConnecting(false);
      setActionError('Serveur OAuth inaccessible.');
    }
  };

  const handleSync = async () => {
    if (!data) return;
    setSyncing(true);
    setActionError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Session expirée. Reconnectez-vous.');
      const res = await fetch('/api/integrations/instagram/sync', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ orgId: organizationId, storeId }),
      });
      const payload: InstagramConnectStatus = await res.json();
      setData(payload);
      if (payload.state === 'CONNECTED') {
        onNotify('Profil synchronisé', `@${payload.account?.username ?? ''} à jour.`, 'success');
      } else if (payload.lastError) {
        onNotify('Synchronisation interrompue', payload.lastError.message, 'warning');
      }
    } catch {
      setActionError('Erreur réseau lors de la resynchronisation.');
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    if (!data) return;
    setDisconnecting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Session expirée. Reconnectez-vous.');
      const res = await fetch('/api/integrations/instagram/disconnect', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ orgId: organizationId, storeId }),
      });
      const payload: InstagramConnectStatus = await res.json();
      setData(payload);
      setDisconnectOpen(false);
      onNotify('Compte déconnecté', 'Les jetons chiffrés ont été supprimés du serveur.', 'info');
    } catch {
      setActionError('Impossible de déconnecter le compte.');
    } finally {
      setDisconnecting(false);
    }
  };

  const activeState: InstagramConnectionState = localConnecting
    ? 'CONNECTING'
    : data?.state ?? 'CONFIGURATION_REQUIRED';
  const stateInfo = STATE_META[activeState];
  const isVerifiedAccount = Boolean(data?.account);
  const canConnect = Boolean(data?.configured) && !localConnecting;
  const runtimeOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const liveRedirectUri = data?.redirectUri || `${runtimeOrigin}/api/integrations/instagram/callback`;
  const liveWebhookUrl = data?.webhookUrl || `${runtimeOrigin}/api/integrations/instagram/webhook`;

  const grantedCount = data?.permissions.filter((p) => p.status === 'granted').length ?? 0;
  const missingCount = data?.permissions.filter((p) => p.status === 'missing').length ?? 0;

  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Retour aux intégrations</span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-subtle)]">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="igBrandGrad" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#F58529" />
                    <stop offset="50%" stopColor="#DD2A7B" />
                    <stop offset="100%" stopColor="#515BD4" />
                  </linearGradient>
                </defs>
                <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" stroke="url(#igBrandGrad)" strokeWidth="2" />
                <circle cx="12" cy="12" r="4" stroke="url(#igBrandGrad)" strokeWidth="2" />
                <circle cx="17.5" cy="6.5" r="1.2" fill="#DD2A7B" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                Instagram Connect
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Instagram API with Instagram Login · Graph <span className="font-mono">{data?.apiVersion ?? 'v27.0'}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={loadStatus} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Inline Action / Callback Error Banner */}
      {(actionError || data?.lastError) && (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] px-4 py-3 text-xs text-[var(--status-danger)]">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">Dernière erreur détectée</p>
            <p className="mt-0.5">{actionError || data?.lastError?.message}</p>
          </div>
        </div>
      )}

      {/* Primary Account Connection Card */}
      <SurfaceCard className="p-6 flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-5">
          <div className="flex flex-col gap-2 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium">
              <span className={`h-2 w-2 rounded-full shrink-0 ${stateInfo.dotClass}`} aria-hidden="true" />
              <span className={`${stateInfo.toneClass} whitespace-nowrap`}>{stateInfo.label}</span>
              <span className="text-[var(--text-muted)]" aria-hidden="true">·</span>
              <span className="font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">{activeState}</span>
            </div>
            <p className="text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
              {stateInfo.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isVerifiedAccount ? (
              <>
                <Button variant="secondary" size="sm" onClick={handleSync} disabled={syncing}>
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  <span>Synchroniser</span>
                </Button>
                <Button variant="secondary" size="sm" onClick={handleConnect} disabled={!canConnect}>
                  <span>Reconnecter</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
                <Button variant="danger" size="sm" onClick={() => setDisconnectOpen(true)}>
                  <Unlink className="h-3.5 w-3.5" />
                  <span>Déconnecter</span>
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={handleConnect}
                disabled={!canConnect}
                title={!data?.configured ? 'Configurez d’abord les variables serveur Instagram' : undefined}
              >
                {localConnecting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ExternalLink className="h-3.5 w-3.5" />
                )}
                <span>
                  {localConnecting ? 'Connexion en cours…' : 'Connecter Instagram'}
                </span>
              </Button>
            )}
          </div>
        </div>

        {/* Verified Account Identity Section */}
        <div className="border-t border-[var(--border-hairline)] pt-5 grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="md:col-span-2 flex items-center gap-4">
            {data?.account?.profilePictureUrl ? (
              <img
                src={data.account.profilePictureUrl}
                alt={data.account.username}
                referrerPolicy="no-referrer"
                className="h-12 w-12 rounded-full object-cover border border-[var(--border-hairline)] shrink-0"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-mono text-[var(--text-muted)] shrink-0">
                IG
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {data?.account?.displayName || 'Aucun compte vérifié'}
              </p>
              <p className="text-xs text-[var(--text-muted)] font-mono break-words">
                {data?.account
                  ? `@${data.account.username} · ID ${data.account.instagramUserId}`
                  : 'En attente d’autorisation OAuth Meta'}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-center gap-1 text-xs md:items-end">
            <span className="text-[var(--text-muted)]">Dernière synchronisation vérifiée</span>
            <span className="font-mono tabular-nums text-[var(--text-primary)]">
              {data?.lastSyncedAt ? formatShortDate(data.lastSyncedAt, 'fr') : 'Aucune'}
            </span>
          </div>
        </div>
      </SurfaceCard>

      {/* Two-Column Split: Permissions Matrix + Environment Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Permissions Matrix */}
        <SurfaceCard className="overflow-hidden flex flex-col h-full">
          <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Permissions Instagram
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {grantedCount} accordée(s) · {missingCount} manquante(s)
              </p>
            </div>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {(data?.permissions ?? []).map((perm) => {
              const info = PERMISSION_META[perm.name];
              const disp = PERM_STATUS_DISPLAY[perm.status];
              const Icon = disp.Icon;
              return (
                <div key={perm.name} className="px-5 py-4 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      {info?.title ?? perm.name}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)] truncate">
                      {perm.name}
                    </p>
                    {info?.summary && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {info.summary}
                      </p>
                    )}
                  </div>
                  <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${disp.className}`}>
                    <Icon className="h-3.5 w-3.5" />
                    <span>{disp.label}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </SurfaceCard>

        {/* Server Configuration & Callback URIs */}
        <SurfaceCard className="p-5 flex flex-col gap-5">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Variables serveur requises
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Aucun secret ni jeton n’est exposé ou stocké dans le navigateur.
            </p>
          </div>

          <div className="flex flex-col divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-lg overflow-hidden">
            {[
              'INSTAGRAM_APP_ID',
              'INSTAGRAM_APP_SECRET',
              'INSTAGRAM_REDIRECT_URI',
              'INSTAGRAM_WEBHOOK_VERIFY_TOKEN',
              'INSTAGRAM_TOKEN_ENCRYPTION_KEY',
            ].map((envName) => {
              const isMissing = data?.missingEnvVars.includes(envName) ?? true;
              return (
                <div key={envName} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs bg-[var(--bg-surface)]">
                  <span className="font-mono text-[11px] text-[var(--text-primary)] truncate">
                    {envName}
                  </span>
                  <span className={isMissing ? 'text-[var(--status-warning)] font-medium whitespace-nowrap' : 'text-[var(--status-success)] font-medium whitespace-nowrap'}>
                    {isMissing ? 'Manquante' : 'Définie'}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-3">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)] mb-1">
                URI de redirection OAuth (Callback)
              </p>
              <div className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2">
                <code className="flex-1 truncate font-mono text-[11px] text-[var(--text-primary)]">
                  {liveRedirectUri}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy('ig-cb', liveRedirectUri)}
                  aria-label="Copier l'URI de redirection"
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {copiedKey === 'ig-cb' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)] mb-1">
                URL Webhook Meta
              </p>
              <div className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2">
                <code className="flex-1 truncate font-mono text-[11px] text-[var(--text-primary)]">
                  {liveWebhookUrl}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy('ig-wh', liveWebhookUrl)}
                  aria-label="Copier l'URL Webhook"
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {copiedKey === 'ig-wh' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] pt-1">
            <Shield className="h-4 w-4 text-[var(--accent-primary)] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Protection CSRF par <span className="font-mono">state</span> à usage unique lié à un cookie <span className="font-mono">HttpOnly; SameSite=None</span>, vérification d’origine et chiffrement AES-256-GCM des jetons côté serveur.
            </p>
          </div>
        </SurfaceCard>
      </div>

      {/* Sync & Security Event Log */}
      <SurfaceCard className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Journal de synchronisation & sécurité
          </h2>
          <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
            {data?.syncLogs.length ?? 0} événement(s)
          </span>
        </div>

        {!data || data.syncLogs.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">
            Aucun événement OAuth enregistré pour cette boutique. Les tentatives d’autorisation, erreurs et synchronisations apparaîtront ici.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {data.syncLogs.map((log) => (
              <div key={log.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  {log.outcome === 'error' ? (
                    <AlertCircle className="h-3.5 w-3.5 text-[var(--status-danger)] shrink-0" />
                  ) : log.outcome === 'warning' ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-[var(--status-warning)] shrink-0" />
                  ) : log.outcome === 'success' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-success)] shrink-0" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                  )}
                  <span className="text-[var(--text-primary)] truncate">{log.message}</span>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] shrink-0">
                  {formatShortDate(log.createdAt, 'fr')}
                </span>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>

      {/* Disconnect Confirmation Modal */}
      <Modal
        open={disconnectOpen}
        onClose={() => setDisconnectOpen(false)}
        title="Déconnecter le compte Instagram"
        subtitle="Cette action supprime immédiatement les jetons chiffrés stockés sur le serveur."
      >
        <div className="flex flex-col gap-5 text-xs text-[var(--text-secondary)]">
          <p className="leading-relaxed">
            La synchronisation des profils, messages directs et commentaires sera suspendue jusqu’à une nouvelle autorisation OAuth Meta.
          </p>
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setDisconnectOpen(false)}>
              Annuler
            </Button>
            <Button variant="danger" size="sm" onClick={handleDisconnect} disabled={disconnecting}>
              {disconnecting ? 'Suppression…' : 'Confirmer la déconnexion'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
