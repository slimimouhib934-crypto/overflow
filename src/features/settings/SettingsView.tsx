import React from 'react';
import type { Currency, Locale, StoreLocation, Theme } from '../../types/domain';
import type { Translations } from '../../lib/i18n';
import { Button, Select, SurfaceCard } from '../../components/ui/Primitives';

export function SettingsView({
  locale,
  onLocaleChange,
  currency,
  onCurrencyChange,
  theme,
  onToggleTheme,
  stores,
  t,
  onResetDemoData,
  onExportWorkspace,
  onImportWorkspace,
}: {
  locale: Locale;
  onLocaleChange: (l: Locale) => void;
  currency: Currency;
  onCurrencyChange: (c: Currency) => void;
  theme: Theme;
  onToggleTheme: () => void;
  stores: StoreLocation[];
  t: Translations;
  onResetDemoData: () => void;
  onExportWorkspace: () => void;
  onImportWorkspace: (file: File) => Promise<void>;
}) {
  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          {t.nav.settings}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Préférences régionales, boutiques et architecture base de données.
        </p>
      </div>

      <SurfaceCard className="p-6 flex flex-col gap-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Préférences d’affichage & localisation
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Select
            id="settings-locale"
            label="Langue principale"
            value={locale}
            onChange={(e) => onLocaleChange(e.target.value as Locale)}
          >
            <option value="fr">Français (FR)</option>
            <option value="en">English (EN)</option>
            <option value="ar">العربية (AR · RTL)</option>
          </Select>

          <Select
            id="settings-currency"
            label="Devise d’affichage"
            value={currency}
            onChange={(e) => onCurrencyChange(e.target.value as Currency)}
          >
            <option value="TND">Dinar tunisien (TND)</option>
            <option value="EUR">Euro (EUR)</option>
            <option value="USD">Dollar US (USD)</option>
            <option value="MAD">Dirham marocain (MAD)</option>
          </Select>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Apparence</span>
            <Button variant="secondary" onClick={onToggleTheme} className="justify-between">
              <span>{theme === 'light' ? 'Mode clair' : 'Mode sombre'}</span>
              <span className="text-xs text-[var(--text-muted)]">Basculer</span>
            </Button>
          </div>
        </div>
      </SurfaceCard>

      <SurfaceCard className="overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-hairline)]">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Boutiques configurées (multi-stores)
          </h2>
        </div>
        <div className="divide-y divide-[var(--border-hairline)]">
          {stores.map((s) => (
            <div key={s.id} className="px-6 py-3.5 flex items-center justify-between gap-4 text-xs">
              <div>
                <p className="font-medium text-[var(--text-primary)]">{s.name}</p>
                <p className="text-[var(--text-muted)]">{s.city}, {s.country} · {s.currency}</p>
              </div>
              <span className={s.active ? 'text-[var(--status-success)] font-medium' : 'text-[var(--text-muted)]'}>
                {s.active ? 'Active' : 'En préparation'}
              </span>
            </div>
          ))}
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {locale === 'ar' ? 'تصدير بيانات مساحة العمل' : locale === 'en' ? 'Export workspace data' : 'Exporter les données de travail'}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {locale === 'ar' ? 'تنزيل نسخة JSON من البيانات الحالية.' : locale === 'en' ? 'Download a JSON copy of the current data.' : 'Télécharger une copie JSON des données actuelles.'}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onExportWorkspace}>
          {locale === 'ar' ? 'تنزيل' : locale === 'en' ? 'Download' : 'Télécharger'}
        </Button>
      </SurfaceCard>

      <SurfaceCard className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {locale === 'ar' ? 'استعادة نسخة البيانات' : locale === 'en' ? 'Restore workspace backup' : 'Restaurer une sauvegarde'}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {locale === 'ar' ? 'اختر ملف JSON تم تصديره من OrderFlow.' : locale === 'en' ? 'Choose a JSON file exported from OrderFlow.' : 'Choisissez un fichier JSON exporté depuis OrderFlow.'}
          </p>
        </div>
        <label className="cursor-pointer rounded-lg border border-[var(--border-hairline)] px-3 py-2 text-sm">
          {locale === 'ar' ? 'اختيار ملف' : locale === 'en' ? 'Choose file' : 'Choisir un fichier'}
          <input type="file" accept=".json,application/json" className="sr-only" onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void onImportWorkspace(file);
          }} />
        </label>
      </SurfaceCard>

      <SurfaceCard className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Réinitialiser l’espace de démonstration
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Restaure les commandes, clients, stocks et conversations d’exemple.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => { if (window.confirm(locale === 'ar' ? 'سيتم استبدال البيانات الحالية ببيانات العرض. هل تتابع؟' : locale === 'en' ? 'Replace current data with demo data?' : 'Remplacer les données actuelles par les données de démonstration ?')) onResetDemoData(); }}>
          Restaurer les données démo
        </Button>
      </SurfaceCard>
    </div>
  );
}
