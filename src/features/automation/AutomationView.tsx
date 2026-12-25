import React from 'react';
import type { AutomationRule } from '../../types/domain';
import type { Translations } from '../../lib/i18n';
import { SurfaceCard } from '../../components/ui/Primitives';

export function AutomationView({
  rules,
  t,
  onToggleRule,
}: {
  rules: AutomationRule[];
  t: Translations;
  onToggleRule: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          {t.nav.automation}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Règles opérationnelles configurables · Les envois externes requièrent des intégrations connectées.
        </p>
      </div>

      <SurfaceCard className="divide-y divide-[var(--border-hairline)] overflow-hidden">
        {rules.map((rule) => (
          <div key={rule.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {rule.name}
                </h2>
                <span className="text-xs text-[var(--text-muted)]">
                  {rule.channel === 'all' ? 'Tous les canaux' : t.channel[rule.channel]}
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Déclencheur : {rule.trigger}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Action : {rule.action}
              </p>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                {rule.executionsDemo} exéc. (démo)
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={rule.enabled}
                aria-label={`Activer ${rule.name}`}
                onClick={() => onToggleRule(rule.id)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                  rule.enabled ? 'bg-[var(--accent-primary)]' : 'bg-[var(--border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    rule.enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        ))}
      </SurfaceCard>
    </div>
  );
}
