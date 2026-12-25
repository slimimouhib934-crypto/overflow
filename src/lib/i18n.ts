import type { Locale, NavSection, OrderChannel, OrderStatus } from '../types/domain';

export interface Translations {
  demoNotice: string;
  searchPlaceholder: string;
  newOrder: string;
  exportCsv: string;
  save: string;
  cancel: string;
  close: string;
  all: string;
  nav: Record<NavSection, string>;
  status: Record<OrderStatus, string>;
  channel: Record<OrderChannel, string>;
  dashboard: {
    title: string;
    subtitle: string;
    revenue: string;
    orders: string;
    avgOrderValue: string;
    deliveryRate: string;
    pendingCountLabel: string;
    revenueTrend: string;
    channelSplit: string;
    recentActivity: string;
    lowStockAlert: string;
    viewAllOrders: string;
  };
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  fr: {
    demoNotice: 'Données de démonstration',
    searchPlaceholder: 'Rechercher commande, client, SKU…',
    newOrder: 'Nouvelle commande',
    exportCsv: 'Exporter CSV',
    save: 'Enregistrer',
    cancel: 'Annuler',
    close: 'Fermer',
    all: 'Tous',
    nav: {
      dashboard: 'Vue d’ensemble',
      orders: 'Commandes',
      customers: 'Clients',
      products: 'Catalogue & Stock',
      inbox: 'Boîte unifiée',
      integrations: 'Intégrations',
      analytics: 'Analytique',
      automation: 'Automatisations',
      team: 'Équipe',
      settings: 'Paramètres',
    },
    status: {
      pending: 'En attente',
      confirmed: 'Confirmée',
      preparing: 'En préparation',
      shipped: 'Expédiée',
      delivered: 'Livrée',
      cancelled: 'Annulée',
    },
    channel: {
      instagram: 'Instagram',
      whatsapp: 'WhatsApp',
      website: 'Site web',
      manual: 'Manuel',
    },
    dashboard: {
      title: 'Vue d’ensemble',
      subtitle: 'Suivi centralisé des commandes, canaux sociaux et stocks en temps réel.',
      revenue: 'Chiffre d’affaires',
      orders: 'Total commandes',
      avgOrderValue: 'Panier moyen',
      deliveryRate: 'Taux de livraison',
      pendingCountLabel: 'à traiter',
      revenueTrend: 'Évolution des ventes',
      channelSplit: 'Performance par canal',
      recentActivity: 'Activité récente',
      lowStockAlert: 'Alertes de stock faible',
      viewAllOrders: 'Voir les commandes',
    },
  },
  en: {
    demoNotice: 'Demo dataset',
    searchPlaceholder: 'Search order, customer, SKU…',
    newOrder: 'New order',
    exportCsv: 'Export CSV',
    save: 'Save',
    cancel: 'Cancel',
    close: 'Close',
    all: 'All',
    nav: {
      dashboard: 'Overview',
      orders: 'Orders',
      customers: 'Customers',
      products: 'Catalog & Stock',
      inbox: 'Unified Inbox',
      integrations: 'Integrations',
      analytics: 'Analytics',
      automation: 'Automations',
      team: 'Team',
      settings: 'Settings',
    },
    status: {
      pending: 'Pending',
      confirmed: 'Confirmed',
      preparing: 'Preparing',
      shipped: 'Shipped',
      delivered: 'Delivered',
      cancelled: 'Cancelled',
    },
    channel: {
      instagram: 'Instagram',
      whatsapp: 'WhatsApp',
      website: 'Website',
      manual: 'Manual',
    },
    dashboard: {
      title: 'Overview',
      subtitle: 'Centralized order operations, social channels, and inventory health.',
      revenue: 'Revenue',
      orders: 'Total orders',
      avgOrderValue: 'Average order',
      deliveryRate: 'Delivery rate',
      pendingCountLabel: 'to process',
      revenueTrend: 'Revenue trend',
      channelSplit: 'Channel performance',
      recentActivity: 'Recent activity',
      lowStockAlert: 'Low stock alerts',
      viewAllOrders: 'View orders',
    },
  },
  ar: {
    demoNotice: 'بيانات تجريبية',
    searchPlaceholder: 'ابحث عن طلب أو عميل أو رمز…',
    newOrder: 'طلب جديد',
    exportCsv: 'تصدير CSV',
    save: 'حفظ',
    cancel: 'إلغاء',
    close: 'إغلاق',
    all: 'الكل',
    nav: {
      dashboard: 'نظرة عامة',
      orders: 'الطلبات',
      customers: 'العملاء',
      products: 'المنتجات والمخزون',
      inbox: 'البريد الموحّد',
      integrations: 'التكاملات',
      analytics: 'التحليلات',
      automation: 'الأتمتة',
      team: 'الفريق',
      settings: 'الإعدادات',
    },
    status: {
      pending: 'قيد الانتظار',
      confirmed: 'مؤكد',
      preparing: 'قيد التحضير',
      shipped: 'تم الشحن',
      delivered: 'تم التسليم',
      cancelled: 'ملغى',
    },
    channel: {
      instagram: 'إنستغرام',
      whatsapp: 'واتساب',
      website: 'الموقع الإلكتروني',
      manual: 'يدوي',
    },
    dashboard: {
      title: 'نظرة عامة',
      subtitle: 'متابعة موحدة للطلبات وقنوات التواصل الاجتماعي والمخزون.',
      revenue: 'الإيرادات',
      orders: 'إجمالي الطلبات',
      avgOrderValue: 'متوسط الطلب',
      deliveryRate: 'نسبة التسليم',
      pendingCountLabel: 'قيد المعالجة',
      revenueTrend: 'تطور المبيعات',
      channelSplit: 'أداء القنوات',
      recentActivity: 'النشاط الأخير',
      lowStockAlert: 'تنبيهات نفاد المخزون',
      viewAllOrders: 'عرض الطلبات',
    },
  },
};
