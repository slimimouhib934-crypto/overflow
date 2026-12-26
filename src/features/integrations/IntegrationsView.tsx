import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, AlertCircle, Shield, RefreshCw } from 'lucide-react';
import type { IntegrationStatusPayload } from '../../types/domain';
import type { Translations } from '../../lib/i18n';
import { Button, Drawer, SurfaceCard } from '../../components/ui/Primitives';
import { InstagramConnectView } from './InstagramConnectView';
import { supabase } from '../../lib/supabase';

interface IntegrationsViewProps {
  t: Translations;
  onNotify: (title: string, description?: string, tone?: 'success' | 'info' | 'warning' | 'danger') => void;
  organizationId: string;
  storeId: string;
}

export function IntegrationsView({ t, onNotify, organizationId, storeId }: IntegrationsViewProps) {
  const [activeSubView, setActiveSubView] = useState<'overview' | 'instagram'>('overview');
  const [status, setStatus] = useState<IntegrationStatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [setupDrawer, setSetupDrawer] = useState<'whatsapp' | 'api' | null>(null);

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Session expirée. Reconnectez-vous.');
      const params = new URLSearchParams({ orgId: organizationId, storeId });
      const res = await fetch(`/api/integrations/status?${params.toString()}`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) throw new Error('Impossible de vérifier l’état des intégrations.');
      const data: IntegrationStatusPayload = await res.json();
      setStatus(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erreur réseau');
    } finally {
      setLoading(false);
    }
  }, [organizationId, storeId]);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  if (activeSubView === 'instagram') {
    return (
      <InstagramConnectView
        onBack={() => {
          setActiveSubView('overview');
          fetchStatus();
        }}
        onNotify={onNotify}
        organizationId={organizationId}
        storeId={storeId}
      />
    );
  }

  const igStateLabel = loading
    ? 'Vérification…'
    : status?.instagram.state === 'CONNECTED'
    ? `Connecté (@${status.instagram.username})`
    : status?.instagram.state === 'PERMISSION_REQUIRED'
    ? 'Permissions requises'
    : status?.instagram.state === 'EXPIRED'
    ? 'Session expirée'
    : status?.instagram.state === 'NOT_CONNECTED'
    ? 'Prêt à connecter'
    : 'Configuration requise';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {t.nav.integrations}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            État réel vérifié côté serveur · Aucune connexion simulée
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={fetchStatus} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Vérifier l’état</span>
        </Button>
      </div>

      {loadError && (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] px-4 py-3 text-xs text-[var(--status-danger)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Instagram API with Instagram Login */}
        <SurfaceCard className="p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Instagram API (Instagram Login)
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Messages directs, commentaires et synchronisation officielle via Meta OAuth.
              </p>
            </div>
            <span
              className={`text-xs font-medium whitespace-nowrap ${
                status?.instagram.state === 'CONNECTED'
                  ? 'text-[var(--status-success)]'
                  : status?.instagram.configured
                  ? 'text-[var(--status-info)]'
                  : 'text-[var(--status-warning)]'
              }`}
            >
              {igStateLabel}
            </span>
          </div>

          <div className="text-xs text-[var(--text-muted)] space-y-1 border-t border-[var(--border-hairline)] pt-4">
            <p>Permissions suivies : <span className="font-mono text-[var(--text-secondary)]">instagram_business_basic, instagram_business_manage_messages, instagram_business_manage_comments</span></p>
            <p>Sécurité : <span className="font-mono">state</span> CSRF à usage unique, AES-256-GCM et webhooks signés côté serveur.</p>
          </div>

          <div className="mt-auto pt-2 flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={() => setActiveSubView('instagram')}>
              <span>Gérer Instagram Connect</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </div>
        </SurfaceCard>

        {/* WhatsApp Business Cloud API */}
        <SurfaceCard className="p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                WhatsApp Business Cloud API
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Confirmations de commande, suivi de livraison et boîte de réception unifiée.
              </p>
            </div>
            <span className="text-xs font-medium text-[var(--status-warning)] whitespace-nowrap">
              {loading
                ? 'Vérification…'
                : status?.whatsapp.configured
                ? 'Prêt à vérifier'
                : 'Configuration requise'}
            </span>
          </div>

          <div className="text-xs text-[var(--text-muted)] space-y-1 border-t border-[var(--border-hairline)] pt-4">
            <p>Variables requises : <span className="font-mono text-[var(--text-secondary)]">WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID</span></p>
            <p>Dernière synchronisation : aucune connexion active.</p>
          </div>

          <div className="mt-auto pt-2 flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setSetupDrawer('whatsapp')}>
              Configurer les webhooks
            </Button>
          </div>
        </SurfaceCard>

        {/* Website API */}
        <SurfaceCard className="p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                API Site Web & Webhooks
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Ingestion de commandes depuis Shopify, WooCommerce ou boutique sur mesure.
              </p>
            </div>
            <span className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap">
              Endpoint préparé
            </span>
          </div>

          <div className="text-xs text-[var(--text-muted)] space-y-1 border-t border-[var(--border-hairline)] pt-4">
            <p className="truncate">
              Point d’entrée : <span className="font-mono text-[var(--text-secondary)]">{status?.websiteApi.endpoint ?? '/api/v1/orders'}</span>
            </p>
            <p>Authentification recommandée : clé HMAC par boutique + isolation tenant.</p>
          </div>

          <div className="mt-auto pt-2 flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setSetupDrawer('api')}>
              Afficher le schéma JSON
            </Button>
          </div>
        </SurfaceCard>

        {/* Supabase / PostgreSQL Database */}
        <SurfaceCard className="p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Supabase & PostgreSQL (RLS)
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Migration SQL multi-tenant (18 tables) incluse dans le dépôt.
              </p>
            </div>
            <span
              className={`text-xs font-medium whitespace-nowrap ${
                status?.supabase.configured ? 'text-[var(--status-success)]' : 'text-[var(--status-warning)]'
              }`}
            >
              {loading
                ? 'Vérification…'
                : status?.supabase.configured
                ? 'Variables détectées'
                : 'Non connecté'}
            </span>
          </div>

          <div className="text-xs text-[var(--text-muted)] space-y-1 border-t border-[var(--border-hairline)] pt-4">
            <p>Fichier : <span className="font-mono text-[var(--text-secondary)]">supabase/migrations/001_initial_schema.sql</span></p>
            <p>Isolation : Row Level Security activée sur l’ensemble des tables.</p>
          </div>

          <div className="mt-auto pt-2 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Shield className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Les jetons OAuth restent inaccessibles au navigateur.</span>
          </div>
        </SurfaceCard>
      </div>

      {/* Technical Setup Drawer */}
      <Drawer
        open={Boolean(setupDrawer)}
        onClose={() => setSetupDrawer(null)}
        title={
          setupDrawer === 'whatsapp'
            ? 'Configuration WhatsApp Cloud API'
            : 'API Site Web & Charge utile'
        }
        subtitle="Variables d’environnement serveur uniquement — aucun secret exposé côté client."
      >
        {setupDrawer === 'whatsapp' && status && (
          <div className="flex flex-col gap-4 text-xs">
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Renseignez les secrets suivants côté serveur pour activer l’envoi de confirmations WhatsApp et la réception de messages clients.
            </p>
            <ul className="space-y-1.5 font-mono text-[var(--text-primary)]">
              <li>• WHATSAPP_ACCESS_TOKEN</li>
              <li>• WHATSAPP_PHONE_NUMBER_ID</li>
              <li>• META_WEBHOOK_VERIFY_TOKEN</li>
            </ul>
            <div>
              <p className="font-medium text-[var(--text-primary)] mb-1">URL Webhook prévue</p>
              <code className="block truncate rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2.5 font-mono text-[11px]">
                {status.whatsapp.webhookUrl}
              </code>
            </div>
          </div>
        )}

        {setupDrawer === 'api' && (
          <div className="flex flex-col gap-3 text-xs">
            <p className="text-[var(--text-secondary)]">
              Exemple de payload attendu pour l’ingestion de commandes externes :
            </p>
            <pre className="overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5 font-mono text-[11px] text-[var(--text-primary)]">
{`{
  "external_id": "WEB-90412",
  "channel": "website",
  "currency": "TND",
  "customer": {
    "full_name": "Salma Ben Ali",
    "phone": "+216 22 410 512",
    "city": "Tunis"
  },
  "items": [
    { "sku": "NAR-VAS-M", "quantity": 1, "unit_price": 135.0 }
  ]
}`}
            </pre>
          </div>
        )}
      </Drawer>
    </div>
  );
}
