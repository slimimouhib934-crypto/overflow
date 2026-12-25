import React from 'react';
import type { TeamMember } from '../../types/domain';
import type { Translations } from '../../lib/i18n';
import { SurfaceCard } from '../../components/ui/Primitives';

const ROLE_LABELS: Record<TeamMember['role'], string> = {
  owner: 'Propriétaire',
  admin: 'Administrateur',
  manager: 'Responsable',
  agent: 'Agent support',
};

export function TeamView({
  members,
  t,
}: {
  members: TeamMember[];
  t: Translations;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          {t.nav.team}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Contrôle d’accès par rôle (RBAC) préparé pour l’isolation multi-boutiques Supabase.
        </p>
      </div>

      <SurfaceCard className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
                <th className="py-3 px-5 text-start font-medium">Membre</th>
                <th className="py-3 px-3 text-start font-medium">Rôle</th>
                <th className="py-3 px-3 text-start font-medium hidden sm:table-cell">Périmètre</th>
                <th className="py-3 px-5 text-end font-medium">Activité</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="py-3.5 px-5">
                    <div className="flex items-center gap-3">
                      {m.avatarUrl ? (
                        <img
                          src={m.avatarUrl}
                          alt={m.name}
                          referrerPolicy="no-referrer"
                          className="h-8 w-8 rounded-full object-cover object-top shrink-0 border border-[var(--border-hairline)]"
                        />
                      ) : (
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-secondary)] border border-[var(--border-hairline)] shrink-0">
                          {m.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                        </div>
                      )}
                      <div>
                        <p className="text-xs font-medium text-[var(--text-primary)]">{m.name}</p>
                        <p className="text-xs font-mono text-[var(--text-muted)]">{m.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-xs text-[var(--text-secondary)]">
                    {ROLE_LABELS[m.role]}
                  </td>
                  <td className="py-3.5 px-3 text-xs text-[var(--text-secondary)] hidden sm:table-cell">
                    {m.storeScope}
                  </td>
                  <td className="py-3.5 px-5 text-end text-xs text-[var(--text-muted)]">
                    {m.lastActive}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SurfaceCard>
    </div>
  );
}
