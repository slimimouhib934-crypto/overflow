import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LayoutDashboard,
  ShoppingBag,
  Users,
  Package,
  MessageSquare,
  PlugZap,
  BarChart3,
  Workflow,
  ShieldCheck,
  Settings,
  Plus,
  Moon,
  Sun,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import type { Currency, Locale, NavSection, Theme } from '../../types/domain';
import type { Translations } from '../../lib/i18n';
import { MOTION_EASE, MOTION_SPRING } from '../motion/motionTokens';
import { Button } from '../ui/Primitives';
import { FOUNDER_AVATAR } from '../../data/seed';

interface AppShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  locale: Locale;
  onLocaleChange: (locale: Locale) => void;
  currency: Currency;
  onCurrencyChange: (currency: Currency) => void;
  theme: Theme;
  onToggleTheme: () => void;
  t: Translations;
  pendingOrdersCount: number;
  unreadMessagesCount: number;
  lowStockCount: number;
  onNewOrder: () => void;
  children: React.ReactNode;
}

const PRIMARY_NAV: Array<{ id: NavSection; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'orders', icon: ShoppingBag },
  { id: 'customers', icon: Users },
  { id: 'products', icon: Package },
  { id: 'inbox', icon: MessageSquare },
];

const SECONDARY_NAV: Array<{ id: NavSection; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'integrations', icon: PlugZap },
  { id: 'analytics', icon: BarChart3 },
  { id: 'automation', icon: Workflow },
  { id: 'team', icon: ShieldCheck },
  { id: 'settings', icon: Settings },
];

export function AppShell({
  activeSection,
  onNavigate,
  locale,
  onLocaleChange,
  currency,
  onCurrencyChange,
  theme,
  onToggleTheme,
  t,
  pendingOrdersCount,
  unreadMessagesCount,
  lowStockCount,
  onNewOrder,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const getCount = (id: NavSection): number | null => {
    if (id === 'orders' && pendingOrdersCount > 0) return pendingOrdersCount;
    if (id === 'inbox' && unreadMessagesCount > 0) return unreadMessagesCount;
    if (id === 'products' && lowStockCount > 0) return lowStockCount;
    return null;
  };

  const renderNavItem = (
    item: { id: NavSection; icon: React.ComponentType<{ className?: string }> },
    compact: boolean,
  ) => {
    const Icon = item.icon;
    const isActive = activeSection === item.id;
    const count = getCount(item.id);
    const label = t.nav[item.id];

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onNavigate(item.id);
          setMobileOpen(false);
        }}
        title={compact ? label : undefined}
        aria-current={isActive ? 'page' : undefined}
        className={`group relative flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
          isActive
            ? 'text-[var(--text-primary)]'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
        } ${compact ? 'justify-center px-0' : ''}`}
      >
        {isActive && (
          <motion.span
            layoutId="sidebarActivePill"
            transition={MOTION_SPRING.nav}
            className="absolute inset-0 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)]"
            aria-hidden="true"
          />
        )}
        <Icon
          className={`relative z-10 h-4 w-4 shrink-0 transition-colors ${
            isActive ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'
          }`}
        />
        {!compact && (
          <>
            <span className="relative z-10 truncate whitespace-nowrap">{label}</span>
            {count !== null && (
              <span className="relative z-10 ms-auto text-xs font-mono tabular-nums text-[var(--text-muted)]">
                {count}
              </span>
            )}
          </>
        )}
      </button>
    );
  };

  return (
    <div className="flex min-h-screen w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex shrink-0 flex-col border-e border-[var(--border-hairline)] bg-[var(--bg-surface)] transition-[width] duration-200 ease-out sticky top-0 h-screen ${
          collapsed ? 'w-[68px]' : 'w-[248px]'
        }`}
      >
        <div className={`flex h-16 items-center border-b border-[var(--border-hairline)] ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-2.5 cursor-pointer whitespace-nowrap shrink-0"
            aria-label="ORDERFLOW"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="24" height="24" rx="6" fill="var(--accent-primary)" />
              <path
                d="M7 12.5C7 9.46243 9.46243 7 12.5 7H17V9.5H12.5C10.8431 9.5 9.5 10.8431 9.5 12.5C9.5 14.1569 10.8431 15.5 12.5 15.5H17V18H12.5C9.46243 18 7 15.5376 7 12.5Z"
                fill="#FFFFFF"
              />
            </svg>
            {!collapsed && (
              <span className="font-[var(--font-display)] text-[15px] font-bold tracking-tight text-[var(--text-primary)]">
                ORDERFLOW
              </span>
            )}
          </button>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Réduire la barre latérale"
              className="rounded-md p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 flex flex-col gap-6" aria-label="Navigation principale">
          <div className="flex flex-col gap-1">
            {PRIMARY_NAV.map((item) => renderNavItem(item, collapsed))}
          </div>

          <div className="border-t border-[var(--border-hairline)] pt-4 flex flex-col gap-1">
            {!collapsed && (
              <p className="px-2.5 pb-1.5 text-xs font-medium text-[var(--text-muted)]">
                Opérations
              </p>
            )}
            {SECONDARY_NAV.map((item) => renderNavItem(item, collapsed))}
          </div>
        </nav>

        <div className="border-t border-[var(--border-hairline)] p-3">
          {collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Déplier la barre latérale"
              className="flex w-full items-center justify-center rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex items-center gap-3 px-1.5 py-1">
              <img
                src={FOUNDER_AVATAR}
                alt="Amira Ben Salah"
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-full object-cover object-top shrink-0 border border-[var(--border-hairline)]"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  Maison Tunis
                </p>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  Amira Ben Salah
                </p>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Menu de navigation">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: MOTION_EASE }}
              className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col bg-[var(--bg-surface)] border-e border-[var(--border-hairline)] shadow-[var(--shadow-overlay)]"
            >
              <div className="flex h-16 items-center justify-between border-b border-[var(--border-hairline)] px-4">
                <span className="font-[var(--font-display)] text-[15px] font-bold tracking-tight text-[var(--text-primary)]">
                  ORDERFLOW
                </span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Fermer le menu"
                  className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto px-3 py-4 flex flex-col gap-6">
                <div className="flex flex-col gap-1">
                  {PRIMARY_NAV.map((item) => renderNavItem(item, false))}
                </div>
                <div className="border-t border-[var(--border-hairline)] pt-4 flex flex-col gap-1">
                  {SECONDARY_NAV.map((item) => renderNavItem(item, false))}
                </div>
              </nav>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/92 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Ouvrir le menu"
              className="lg:hidden rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[var(--text-muted)] whitespace-nowrap">
                Maison Tunis
              </span>
              <span className="hidden sm:inline text-[var(--text-muted)]" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-[var(--text-primary)] truncate whitespace-nowrap">
                {t.nav[activeSection]}
              </span>
              <span className="hidden xl:inline text-[var(--text-muted)]" aria-hidden="true">
                ·
              </span>
              <span className="hidden xl:inline text-xs text-[var(--text-muted)] whitespace-nowrap">
                {t.demoNotice}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label className="sr-only" htmlFor="currency-select">Devise</label>
            <select
              id="currency-select"
              value={currency}
              onChange={(e) => onCurrencyChange(e.target.value as Currency)}
              className="hidden sm:block rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-mono font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <option value="TND">TND</option>
              <option value="EUR">EUR</option>
              <option value="USD">USD</option>
              <option value="MAD">MAD</option>
            </select>

            <label className="sr-only" htmlFor="locale-select">Langue</label>
            <select
              id="locale-select"
              value={locale}
              onChange={(e) => onLocaleChange(e.target.value as Locale)}
              className="hidden md:block rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <option value="fr">FR</option>
              <option value="en">EN</option>
              <option value="ar">AR</option>
            </select>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? 'Activer le mode sombre' : 'Activer le mode clair'}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            </button>

            <Button variant="primary" size="sm" onClick={onNewOrder}>
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.newOrder}</span>
              <span className="sm:hidden">Nouveau</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
