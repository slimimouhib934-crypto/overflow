import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import type {
  AutomationRule,
  Conversation,
  Currency,
  Customer,
  ExtractedOrderDraft,
  InventoryMovement,
  Locale,
  NavSection,
  Order,
  OrderChannel,
  OrderStatus,
  Product,
  Theme,
  ToastItem,
} from './types/domain';
import { TRANSLATIONS } from './lib/i18n';
import { AuthGate } from './components/auth/AuthGate';
import { supabase } from './lib/supabase';
import { generateNextOrderNumber, getLowStockVariants } from './lib/domain';
import { parseWorkspaceBackup } from './lib/workspaceBackup';
import { createLatestSaveQueue } from './lib/saveQueue';
import { saveWorkspaceTables } from './lib/workspaceTables';
import type { WorkspaceRecords } from './lib/workspaceProjection';
import { findCustomerByPhone, resolveOrderLines, matchDraftLines, type RequestedLine } from './lib/orderCreation';
import {
  SEED_AUTOMATIONS,
  SEED_CONVERSATIONS,
  SEED_CUSTOMERS,
  SEED_MOVEMENTS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_STORES,
  SEED_TEAM,
} from './data/seed';
import { AppShell } from './components/layout/AppShell';
import { PageTransition } from './components/motion/MotionPrimitives';
import { ToastStack } from './components/ui/Primitives';
import { DashboardView } from './features/dashboard/DashboardView';
import { OrdersView, CreateOrderModal } from './features/orders/OrdersView';
import { CustomersView } from './features/customers/CustomersView';
import { ProductsView } from './features/products/ProductsView';
import { InboxView } from './features/inbox/InboxView';
import { IntegrationsView } from './features/integrations/IntegrationsView';
import { AnalyticsView } from './features/analytics/AnalyticsView';
import { AutomationView } from './features/automation/AutomationView';
import { TeamView } from './features/team/TeamView';
import { SettingsView } from './features/settings/SettingsView';

const STORAGE_KEY = 'orderflow_state_v1';

function loadSaved<T>(key: string, fallback: T, userId: string): T {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY}:${userId}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed[key] !== undefined ? parsed[key] : fallback;
  } catch {
    return fallback;
  }
}

function OrderFlowWorkspace({ userId, organizationId, storeId }: { userId: string; organizationId: string; storeId: string }) {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [locale, setLocale] = useState<Locale>(() => loadSaved<Locale>('locale', 'fr', userId));
  const [currency, setCurrency] = useState<Currency>(() => loadSaved<Currency>('currency', 'TND', userId));
  const [theme, setTheme] = useState<Theme>(() => loadSaved<Theme>('theme', 'light', userId));

  const [orders, setOrders] = useState<Order[]>(() => loadSaved<Order[]>('orders', [], userId));
  const [customers, setCustomers] = useState<Customer[]>(() =>
    loadSaved<Customer[]>('customers', [], userId),
  );
  const [products, setProducts] = useState<Product[]>(() =>
    loadSaved<Product[]>('products', [], userId),
  );
  const [movements, setMovements] = useState<InventoryMovement[]>(() =>
    loadSaved<InventoryMovement[]>('movements', [], userId),
  );
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    loadSaved<Conversation[]>('conversations', [], userId),
  );
  const [automations, setAutomations] = useState<AutomationRule[]>(() =>
    loadSaved<AutomationRule[]>('automations', SEED_AUTOMATIONS, userId),
  );

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [saveQueue] = useState(createLatestSaveQueue);
  const lastTables = useRef<WorkspaceRecords | null>(null);
  const [cloudReady, setCloudReady] = useState(false);
  const [syncState, setSyncState] = useState<'loading' | 'saving' | 'saved' | 'error'>('loading');
  const [syncAttempt, setSyncAttempt] = useState(0);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const t = TRANSLATIONS[locale];

  // Sync theme class & RTL direction on document element
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  // Persist workspace state cleanly
  useEffect(() => {
    try {
      localStorage.setItem(
        `${STORAGE_KEY}:${userId}`,
        JSON.stringify({ locale, currency, theme, orders, customers, products, movements, conversations, automations }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [locale, currency, theme, orders, customers, products, movements, conversations, automations, userId]);

  // Load the signed-in user's cloud snapshot before syncing any local edits.
  useEffect(() => {
    let active = true;
    setCloudReady(false);
    lastTables.current = null;
    setSyncState('loading');
    const loadCloudWorkspace = async () => {
      const { data, error } = await supabase
        .from('workspace_snapshots')
        .select('payload')
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .maybeSingle();

      if (!active) return;
      if (error) {
        // Fail closed: never overwrite a cloud snapshot when its read failed.
        setSyncState('error');
        return;
      }

      const payload = data?.payload as Record<string, unknown> | null;
      if (payload) {
        lastTables.current = {
          orders: Array.isArray(payload.orders) ? payload.orders as Order[] : [],
          customers: Array.isArray(payload.customers) ? payload.customers as Customer[] : [],
          products: Array.isArray(payload.products) ? payload.products as Product[] : [],
          movements: Array.isArray(payload.movements) ? payload.movements as InventoryMovement[] : [],
          conversations: Array.isArray(payload.conversations) ? payload.conversations as Conversation[] : [],
        };
        if (payload.locale === 'fr' || payload.locale === 'en' || payload.locale === 'ar') setLocale(payload.locale);
        if (payload.currency === 'TND' || payload.currency === 'EUR' || payload.currency === 'USD' || payload.currency === 'MAD') setCurrency(payload.currency);
        if (payload.theme === 'light' || payload.theme === 'dark') setTheme(payload.theme);
        if (Array.isArray(payload.orders)) setOrders(payload.orders as Order[]);
        if (Array.isArray(payload.customers)) setCustomers(payload.customers as Customer[]);
        if (Array.isArray(payload.products)) setProducts(payload.products as Product[]);
        if (Array.isArray(payload.movements)) setMovements(payload.movements as InventoryMovement[]);
        if (Array.isArray(payload.conversations)) setConversations(payload.conversations as Conversation[]);
        if (Array.isArray(payload.automations)) setAutomations(payload.automations as AutomationRule[]);
      }
      setCloudReady(true);
      setSyncState('saved');
    };

    void loadCloudWorkspace().catch(() => { if (active) setSyncState('error'); });
    return () => { active = false; };
  }, [userId, organizationId, loadAttempt]);

  // Save changes after a short pause and expose the result to the workspace.
  useEffect(() => {
    if (!cloudReady) return;
    let active = true;
    const payload = { locale, currency, theme, orders, customers, products, movements, conversations, automations };
    const timer = window.setTimeout(async () => {
      setSyncState('saving');
      try {
        await saveQueue(async () => {
          const { error } = await supabase
            .from('workspace_snapshots')
            .upsert({
              organization_id: organizationId,
              user_id: userId,
              payload,
              updated_at: new Date().toISOString(),
            }, { onConflict: 'organization_id,user_id' });
          if (error) throw error;
          await saveWorkspaceTables(payload, lastTables.current, organizationId, storeId);
          lastTables.current = payload;
        });
        if (active) setSyncState('saved');
      } catch {
        if (active) setSyncState('error');
      }
    }, 900);
    return () => { active = false; window.clearTimeout(timer); };
  }, [cloudReady, organizationId, userId, locale, currency, theme, orders, customers, products, movements, conversations, automations, syncAttempt, saveQueue, storeId]);

  useEffect(() => {
    const retry = () => {
      if (cloudReady) setSyncAttempt((attempt) => attempt + 1);
      else setLoadAttempt((attempt) => attempt + 1);
    };
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [cloudReady]);

  const notify = (
    title: string,
    description?: string,
    tone: ToastItem['tone'] = 'info',
  ) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  };

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending' || o.status === 'confirmed').length,
    [orders],
  );
  const unreadMessagesCount = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations],
  );
  const lowStockCount = useMemo(() => getLowStockVariants(products).length, [products]);

  const handleUpdateOrderStatus = (orderId: string, status: OrderStatus) => {
    const now = new Date().toISOString();
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status,
              updatedAt: now,
              events: [
                ...o.events,
                {
                  id: `ev-${Date.now()}`,
                  timestamp: now,
                  actor: 'Amira Ben Salah',
                  description: `Statut mis à jour vers « ${t.status[status]} ».`,
                  type: 'status',
                },
              ],
            }
          : o,
      ),
    );
    notify('Statut mis à jour', `Commande passée à ${t.status[status]}.`, 'success');
  };

  const handleBulkUpdateStatus = (orderIds: string[], status: OrderStatus) => {
    const now = new Date().toISOString();
    const idSet = new Set(orderIds);
    setOrders((prev) =>
      prev.map((o) =>
        idSet.has(o.id)
          ? {
              ...o,
              status,
              updatedAt: now,
              events: [
                ...o.events,
                {
                  id: `ev-${Date.now()}-${o.id}`,
                  timestamp: now,
                  actor: 'Amira Ben Salah',
                  description: `Action groupée : statut passé à « ${t.status[status]} ».`,
                  type: 'status',
                },
              ],
            }
          : o,
      ),
    );
    notify(
      'Mise à jour groupée',
      `${orderIds.length} commande(s) passée(s) à ${t.status[status]}.`,
      'success',
    );
  };

  const handleAddOrderNote = (orderId: string, note: string) => {
    const now = new Date().toISOString();
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              updatedAt: now,
              events: [
                ...o.events,
                {
                  id: `ev-${Date.now()}`,
                  timestamp: now,
                  actor: 'Amira Ben Salah',
                  description: note,
                  type: 'note',
                },
              ],
            }
          : o,
      ),
    );
    notify('Note enregistrée', undefined, 'success');
  };

  const handleAdjustStock = (
    productId: string,
    variantId: string,
    delta: number,
    reason: string,
  ) => {
    const product = products.find((p) => p.id === productId);
    const variant = product?.variants.find((v) => v.id === variantId);
    if (!product || !variant) return;

    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              variants: p.variants.map((v) =>
                v.id === variantId ? { ...v, stock: Math.max(0, v.stock + delta) } : v,
              ),
            }
          : p,
      ),
    );

    const newMv: InventoryMovement = {
      id: `mv-${Date.now()}`,
      productId,
      productTitle: product.title,
      variantLabel: variant.label,
      sku: variant.sku,
      delta,
      reason: reason === 'restock' ? 'restock' : 'manual_adjustment',
      note: reason === 'restock' ? 'Réassort manuel' : 'Ajustement inventaire',
      actor: 'Amira Ben Salah',
      createdAt: new Date().toISOString(),
    };
    setMovements((prev) => [newMv, ...prev]);
  };

  const handleSaveCustomer = (customer: Customer): boolean => {
    const match = findCustomerByPhone(customers, customer.phone);
    if (!customer.fullName.trim() || (match && match.id !== customer.id)) {
      notify(locale === 'ar' ? 'رقم الهاتف مستخدم بالفعل' : locale === 'en' ? 'Check the customer name and phone' : 'Vérifiez le nom et le téléphone', undefined, 'warning');
      return false;
    }
    setCustomers((prev) => prev.some((c) => c.id === customer.id)
      ? prev.map((c) => c.id === customer.id ? customer : c) : [customer, ...prev]);
    notify(locale === 'ar' ? 'تم حفظ العميل' : locale === 'en' ? 'Customer saved' : 'Client enregistré', undefined, 'success');
    return true;
  };

  const handleDeleteCustomer = (id: string) => {
    if (orders.some((order) => order.customerId === id) || conversations.some((c) => c.customerId === id)) {
      notify(locale === 'ar' ? 'العميل مرتبط بسجل موجود' : locale === 'en' ? 'Customer has linked history' : 'Ce client possède un historique', undefined, 'warning');
      return;
    }
    setCustomers((prev) => prev.filter((c) => c.id !== id));
    notify(locale === 'ar' ? 'تم حذف العميل' : locale === 'en' ? 'Customer deleted' : 'Client supprimé', undefined, 'success');
  };

  const handleSaveProduct = (product: Product): boolean => {
    const otherProducts = products.filter((p) => p.id !== product.id);
    const normalizeSku = (sku: string) => sku.trim().toLowerCase();
    const variantSkus = product.variants.map((v) => normalizeSku(v.sku));
    const takenSkus = new Set(otherProducts.flatMap((p) => p.variants.map((v) => normalizeSku(v.sku))));
    if (!product.title.trim() || !product.sku.trim() || !variantSkus.length ||
        variantSkus.some((sku) => !sku || takenSkus.has(sku)) ||
        new Set(variantSkus).size !== variantSkus.length ||
        otherProducts.some((p) => normalizeSku(p.sku) === normalizeSku(product.sku))) {
      notify(locale === 'ar' ? 'تحقق من رموز المنتجات' : locale === 'en' ? 'Check product SKUs' : 'Vérifiez les SKU',
        locale === 'ar' ? 'يجب أن تكون الرموز فريدة.' : locale === 'en' ? 'SKUs must be unique.' : 'Les SKU doivent être uniques.', 'warning');
      return false;
    }
    const previous = products.find((p) => p.id === product.id);
    const newVariants = product.variants.filter((v) => !previous?.variants.some((old) => old.id === v.id) && v.stock > 0);
    if (newVariants.length) {
      const now = new Date().toISOString();
      setMovements((prev) => [...newVariants.map((v): InventoryMovement => ({
        id: `mv-${crypto.randomUUID()}`, productId: product.id, productTitle: product.title,
        variantLabel: v.label, sku: v.sku, delta: v.stock, reason: 'restock',
        note: 'Stock initial', actor: 'Amira Ben Salah', createdAt: now,
      })), ...prev]);
    }
    setProducts((prev) => prev.some((p) => p.id === product.id)
      ? prev.map((p) => p.id === product.id ? product : p) : [product, ...prev]);
    notify(locale === 'ar' ? 'تم حفظ المنتج' : locale === 'en' ? 'Product saved' : 'Produit enregistré', undefined, 'success');
    return true;
  };

  const handleDeleteProduct = (id: string) => {
    if (orders.some((order) => order.items.some((item) => item.productId === id)) ||
        movements.some((movement) => movement.productId === id)) {
      notify(locale === 'ar' ? 'أرشف المنتج للاحتفاظ بسجله' : locale === 'en' ? 'Archive this product to preserve its history' : 'Archivez ce produit pour conserver son historique', undefined, 'warning');
      return;
    }
    setProducts((prev) => prev.filter((p) => p.id !== id));
    notify(locale === 'ar' ? 'تم حذف المنتج' : locale === 'en' ? 'Product deleted' : 'Produit supprimé', undefined, 'success');
  };

  const handleCreateOrder = (payload: {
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
    lines?: RequestedLine[];
  }) => {
    const lines = resolveOrderLines(products, payload.lines ?? [{
      productId: payload.productId, variantId: payload.variantId, quantity: payload.quantity,
    }]);
    if (!lines || !Number.isFinite(payload.shippingFeeTnd) || payload.shippingFeeTnd < 0) {
      notify(
        locale === 'ar' ? 'تعذر إنشاء الطلب' : locale === 'en' ? 'Order unavailable' : 'Commande indisponible',
        locale === 'ar' ? 'تحقق من المنتجات والكميات.' : locale === 'en' ? 'Check products and quantities.' : 'Vérifiez les produits et les quantités.',
        'warning',
      );
      return;
    }
    const now = new Date().toISOString();
    const existingCustomer = findCustomerByPhone(customers, payload.customerPhone);
    const customerId = existingCustomer?.id ?? `cust-manual-${crypto.randomUUID()}`;
    if (!existingCustomer) {
      const customer: Customer = {
        id: customerId,
        fullName: payload.customerName.trim(),
        email: '',
        phone: payload.customerPhone.trim(),
        city: payload.city.trim(),
        address: payload.address.trim(),
        preferredChannel: payload.channel,
        segment: 'new',
        notes: '',
        joinedAt: now,
      };
      setCustomers((prev) => [customer, ...prev]);
    }
    const orderNumber = generateNextOrderNumber(orders);
    const newOrder: Order = {
      id: `ord-${crypto.randomUUID()}`,
      orderNumber,
      customerId,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      channel: payload.channel,
      status: 'pending',
      paymentStatus: 'cod',
      items: lines.map(({ product, variant, quantity }) => ({
        id: `oi-${crypto.randomUUID()}`,
        productId: product.id,
        variantId: variant.id,
        title: product.title,
        variantLabel: variant.label,
        sku: variant.sku,
        unitPriceTnd: variant.priceTnd,
        quantity,
      })),
      shippingFeeTnd: payload.shippingFeeTnd,
      city: payload.city,
      address: payload.address,
      notes: payload.notes,
      createdAt: now,
      updatedAt: now,
      events: [{
        id: `ev-${crypto.randomUUID()}`,
        timestamp: now,
        actor: 'Amira Ben Salah',
        description: `Commande créée (${t.channel[payload.channel]}).`,
        type: 'created',
      }],
    };
    setOrders((prev) => [newOrder, ...prev]);
    setProducts((prev) => prev.map((product) => ({
      ...product,
      variants: product.variants.map((variant) => {
        const line = lines.find((entry) => entry.product.id === product.id && entry.variant.id === variant.id);
        return line ? { ...variant, stock: variant.stock - line.quantity } : variant;
      }),
    })));
    setMovements((prev) => [
      ...lines.map(({ product, variant, quantity }): InventoryMovement => ({
        id: `mv-${crypto.randomUUID()}`,
        productId: product.id,
        productTitle: product.title,
        variantLabel: variant.label,
        sku: variant.sku,
        delta: -quantity,
        reason: 'sale',
        note: orderNumber,
        actor: 'Amira Ben Salah',
        createdAt: now,
      })),
      ...prev,
    ]);
    notify('Commande créée', `${orderNumber} ajoutée pour ${payload.customerName}.`, 'success');
    setActiveSection('orders');
  };

  const handleCreateOrderFromDraft = (draft: ExtractedOrderDraft, channel: OrderChannel) => {
    const lines = matchDraftLines(products, draft.items);
    if (!lines?.length) {
      notify(
        locale === 'ar' ? 'تعذرت مطابقة الأصناف' : locale === 'en' ? 'Items could not be matched' : 'Articles non reconnus',
        locale === 'ar' ? 'تحقق من أسماء المنتجات والخيارات والكميات.' : locale === 'en' ? 'Check product names, variants and quantities.' : 'Vérifiez les produits, variantes et quantités.',
        'warning',
      );
      return;
    }
    handleCreateOrder({
      customerName: draft.customerName || 'Client extrait',
      customerPhone: draft.phone || '',
      city: draft.city || '',
      address: draft.address || '',
      channel,
      ...lines[0],
      lines,
      shippingFeeTnd: 8,
      notes: draft.notes || 'Commande créée depuis extraction IA.',
    });
  };

  const handleSendMessage = (
    conversationId: string,
    body: string,
    isInternalNote: boolean,
  ) => {
    const now = new Date().toISOString();
    setConversations((prev) =>
      prev.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              unreadCount: 0,
              lastMessageAt: now,
              messages: [
                ...c.messages,
                {
                  id: `m-${Date.now()}`,
                  sender: isInternalNote ? 'internal_note' : 'agent',
                  authorName: 'Amira Ben Salah',
                  body,
                  timestamp: now,
                },
              ],
            }
          : c,
      ),
    );
  };

  const handleImportWorkspace = async (file: File) => {
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Backup too large');
      const backup = parseWorkspaceBackup(await file.text());
      const message = locale === 'ar'
        ? `ستُستبدل البيانات الحالية بـ ${backup.orders.length} طلب و${backup.customers.length} عميل و${backup.products.length} منتج. هل تتابع؟`
        : locale === 'en'
          ? `Replace current data with ${backup.orders.length} orders, ${backup.customers.length} customers and ${backup.products.length} products?`
          : `Remplacer les données actuelles par ${backup.orders.length} commandes, ${backup.customers.length} clients et ${backup.products.length} produits ?`;
      if (!window.confirm(message)) return;
      setLocale(backup.locale);
      setCurrency(backup.currency);
      setTheme(backup.theme);
      setOrders(backup.orders);
      setCustomers(backup.customers);
      setProducts(backup.products);
      setMovements(backup.movements);
      setConversations(backup.conversations);
      setAutomations(backup.automations);
      setSelectedOrderId(null);
      notify(locale === 'ar' ? 'تمت استعادة البيانات' : locale === 'en' ? 'Workspace restored' : 'Sauvegarde restaurée', undefined, 'success');
    } catch {
      notify(locale === 'ar' ? 'ملف النسخة غير صالح أو حجمه كبير' : locale === 'en' ? 'Invalid or oversized backup file' : 'Sauvegarde invalide ou trop volumineuse', undefined, 'danger');
    }
  };

  const handleExportWorkspace = () => {
    const payload = { version: 1, exportedAt: new Date().toISOString(), locale, currency, theme, orders, customers, products, movements, conversations, automations };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `orderflow-workspace-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleResetDemo = () => {
    localStorage.removeItem(`${STORAGE_KEY}:${userId}`);
    setOrders(SEED_ORDERS);
    setCustomers(SEED_CUSTOMERS);
    setProducts(SEED_PRODUCTS);
    setMovements(SEED_MOVEMENTS);
    setConversations(SEED_CONVERSATIONS);
    setAutomations(SEED_AUTOMATIONS);
    notify('Données réinitialisées', 'L’espace de démonstration a été restauré.', 'info');
  };

  if (!cloudReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] p-6 text-[var(--text-primary)]">
        <div role="status" className="max-w-md text-center">
          <p>{syncState === 'error'
            ? (locale === 'ar' ? 'تعذر تحميل مساحة العمل.' : locale === 'en' ? 'Could not load the workspace.' : 'Impossible de charger l’espace de travail.')
            : (locale === 'ar' ? 'جارٍ تحميل مساحة العمل…' : locale === 'en' ? 'Loading workspace…' : 'Chargement de l’espace de travail…')}</p>
          {syncState === 'error' && <button type="button" className="mt-4 underline" onClick={() => setLoadAttempt((n) => n + 1)}>
            {locale === 'ar' ? 'إعادة المحاولة' : locale === 'en' ? 'Retry' : 'Réessayer'}
          </button>}
        </div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      {(syncState === 'error' || syncState === 'saving') && (
        <div role="status" className="fixed bottom-4 end-4 z-40 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-sm text-[var(--text-primary)] shadow-lg">
          {syncState === 'error'
            ? (locale === 'ar' ? 'تعذرت المزامنة السحابية.' : locale === 'en' ? 'Cloud sync failed.' : 'Échec de la synchronisation.')
            : (locale === 'ar' ? 'جارٍ الحفظ…' : locale === 'en' ? 'Saving…' : 'Enregistrement…')}
          {syncState === 'error' && <button type="button" className="ms-3 underline" onClick={() => setSyncAttempt((n) => n + 1)}>
            {locale === 'ar' ? 'إعادة المحاولة' : locale === 'en' ? 'Retry' : 'Réessayer'}
          </button>}
        </div>
      )}
      <AppShell
        activeSection={activeSection}
        onNavigate={setActiveSection}
        locale={locale}
        onLocaleChange={setLocale}
        currency={currency}
        onCurrencyChange={setCurrency}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        t={t}
        pendingOrdersCount={pendingOrdersCount}
        unreadMessagesCount={unreadMessagesCount}
        lowStockCount={lowStockCount}
        onNewOrder={() => setCreateModalOpen(true)}
      >
        <AnimatePresence mode="wait">
          <PageTransition key={activeSection}>
            {activeSection === 'dashboard' && (
              <DashboardView
                orders={orders}
                products={products}
                currency={currency}
                locale={locale}
                t={t}
                onNavigate={setActiveSection}
                onSelectOrder={(id) => {
                  setSelectedOrderId(id);
                  setActiveSection('orders');
                }}
              />
            )}

            {activeSection === 'orders' && (
              <OrdersView
                orders={orders}
                products={products}
                currency={currency}
                locale={locale}
                t={t}
                selectedOrderId={selectedOrderId}
                onSelectOrder={setSelectedOrderId}
                onUpdateStatus={handleUpdateOrderStatus}
                onBulkUpdateStatus={handleBulkUpdateStatus}
                onAddNote={handleAddOrderNote}
                onCreateOrder={handleCreateOrder}
                createModalOpen={createModalOpen}
                onOpenCreateModal={() => setCreateModalOpen(true)}
                onCloseCreateModal={() => setCreateModalOpen(false)}
                onNotify={notify}
              />
            )}

            {activeSection === 'customers' && (
              <CustomersView
                customers={customers}
                orders={orders}
                currency={currency}
                locale={locale}
                t={t}
                onSaveCustomer={handleSaveCustomer}
                onDeleteCustomer={handleDeleteCustomer}
                onUpdateCustomerNotes={(id, notes) => {
                  setCustomers((prev) => prev.map((c) => (c.id === id ? { ...c, notes } : c)));
                  notify('Note client enregistrée', undefined, 'success');
                }}
              />
            )}

            {activeSection === 'products' && (
              <ProductsView
                products={products}
                movements={movements}
                currency={currency}
                locale={locale}
                t={t}
                onAdjustStock={handleAdjustStock}
                onSaveProduct={handleSaveProduct}
                onDeleteProduct={handleDeleteProduct}
              />
            )}

            {activeSection === 'inbox' && (
              <InboxView
                conversations={conversations}
                customers={customers}
                products={products}
                currency={currency}
                locale={locale}
                t={t}
                onSendMessage={handleSendMessage}
                onChangeStatus={(id, status) =>
                  setConversations((prev) =>
                    prev.map((c) => (c.id === id ? { ...c, status } : c)),
                  )
                }
                onAssign={(id, assignedTo) =>
                  setConversations((prev) =>
                    prev.map((c) => (c.id === id ? { ...c, assignedTo } : c)),
                  )
                }
                onCreateOrderFromDraft={handleCreateOrderFromDraft}
                onNotify={notify}
                organizationId={organizationId}
                storeId={storeId}
              />
            )}

            {activeSection === 'integrations' && (
              <IntegrationsView t={t} onNotify={notify} organizationId={organizationId} storeId={storeId} />
            )}

            {activeSection === 'analytics' && (
              <AnalyticsView
                orders={orders}
                currency={currency}
                locale={locale}
                t={t}
              />
            )}

            {activeSection === 'automation' && (
              <AutomationView
                rules={automations}
                t={t}
                onToggleRule={(id) =>
                  setAutomations((prev) =>
                    prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
                  )
                }
              />
            )}

            {activeSection === 'team' && <TeamView members={SEED_TEAM} t={t} />}

            {activeSection === 'settings' && (
              <SettingsView
                locale={locale}
                onLocaleChange={setLocale}
                currency={currency}
                onCurrencyChange={setCurrency}
                theme={theme}
                onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
                stores={SEED_STORES}
                t={t}
                onResetDemoData={handleResetDemo}
                onExportWorkspace={handleExportWorkspace}
                onImportWorkspace={handleImportWorkspace}
              />
            )}
          </PageTransition>
        </AnimatePresence>
      </AppShell>

      {/* Allow opening New Order modal from any screen */}
      {activeSection !== 'orders' && (
        <CreateOrderModal
          open={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
          products={products}
          currency={currency}
          locale={locale}
          onSubmit={handleCreateOrder}
        />
      )}

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
      />
    </MotionConfig>
  );
}


export default function App() {
  return (
    <AuthGate>
      {({ userId, organizationId, storeId }) => (
        <OrderFlowWorkspace userId={userId} organizationId={organizationId} storeId={storeId} />
      )}
    </AuthGate>
  );
}
