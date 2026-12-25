export type Locale = 'fr' | 'en' | 'ar';
export type Currency = 'TND' | 'EUR' | 'USD' | 'MAD';
export type Theme = 'light' | 'dark';

export type NavSection =
  | 'dashboard'
  | 'orders'
  | 'customers'
  | 'products'
  | 'inbox'
  | 'integrations'
  | 'analytics'
  | 'automation'
  | 'team'
  | 'settings';

export type OrderChannel = 'instagram' | 'whatsapp' | 'website' | 'manual';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 'unpaid' | 'paid' | 'cod' | 'refunded';

export interface OrderItem {
  id: string;
  productId: string;
  variantId?: string;
  title: string;
  variantLabel?: string;
  sku: string;
  unitPriceTnd: number;
  quantity: number;
}

export interface OrderEvent {
  id: string;
  timestamp: string;
  actor: string;
  description: string;
  type: 'created' | 'status' | 'note' | 'payment' | 'ai';
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  channel: OrderChannel;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  items: OrderItem[];
  shippingFeeTnd: number;
  city: string;
  address: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  events: OrderEvent[];
}

export type CustomerSegment = 'vip' | 'returning' | 'new' | 'at_risk';

export interface Customer {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  address: string;
  preferredChannel: OrderChannel;
  segment: CustomerSegment;
  notes: string;
  joinedAt: string;
}

export interface ProductVariant {
  id: string;
  label: string;
  sku: string;
  priceTnd: number;
  stock: number;
  lowStockThreshold: number;
}

export interface Product {
  id: string;
  title: string;
  sku: string;
  category: string;
  description: string;
  imageUrl: string | null;
  basePriceTnd: number;
  isActive: boolean;
  variants: ProductVariant[];
}

export interface InventoryMovement {
  id: string;
  productId: string;
  productTitle: string;
  variantLabel: string;
  sku: string;
  delta: number;
  reason: 'sale' | 'restock' | 'return' | 'manual_adjustment' | 'damage';
  note: string;
  actor: string;
  createdAt: string;
}

export interface Message {
  id: string;
  sender: 'customer' | 'agent' | 'internal_note';
  authorName: string;
  body: string;
  timestamp: string;
}

export interface Conversation {
  id: string;
  customerId: string;
  customerName: string;
  handleOrPhone: string;
  channel: Exclude<OrderChannel, 'manual'>;
  status: 'open' | 'pending' | 'resolved';
  assignedTo: string;
  unreadCount: number;
  lastMessageAt: string;
  messages: Message[];
}

export interface AutomationRule {
  id: string;
  name: string;
  trigger: string;
  action: string;
  channel: OrderChannel | 'all';
  enabled: boolean;
  executionsDemo: number;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'admin' | 'manager' | 'agent';
  storeScope: string;
  lastActive: string;
  avatarUrl?: string;
}

export interface StoreLocation {
  id: string;
  name: string;
  city: string;
  country: string;
  currency: Currency;
  active: boolean;
}

export type InstagramConnectionState =
  | 'NOT_CONNECTED'
  | 'CONFIGURATION_REQUIRED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'EXPIRED'
  | 'PERMISSION_REQUIRED'
  | 'ERROR';

export type InstagramPermissionStatus =
  | 'not_configured'
  | 'pending'
  | 'granted'
  | 'missing';

export interface InstagramConnectStatus {
  organizationId: string;
  storeId: string;
  state: InstagramConnectionState;
  apiVersion: string;
  configured: boolean;
  missingEnvVars: string[];
  redirectUri: string;
  webhookUrl: string;
  account: {
    instagramUserId: string;
    username: string;
    displayName: string | null;
    accountType: string | null;
    profilePictureUrl: string | null;
    verifiedAt: string;
  } | null;
  permissions: Array<{
    name:
      | 'instagram_business_basic'
      | 'instagram_business_manage_messages'
      | 'instagram_business_manage_comments';
    status: InstagramPermissionStatus;
    verifiedAt: string | null;
  }>;
  tokenExpiresAt: string | null;
  lastSyncedAt: string | null;
  lastError: { code: string | null; message: string } | null;
  connectedAt: string | null;
  syncLogs: Array<{
    id: string;
    eventType: string;
    outcome: 'success' | 'warning' | 'error' | 'info';
    message: string;
    createdAt: string;
  }>;
}

export interface IntegrationStatusPayload {
  instagram: {
    configured: boolean;
    connected: boolean;
    state: InstagramConnectionState;
    webhookVerifyConfigured: boolean;
    missingEnvVars: string[];
    redirectUri: string;
    webhookUrl: string;
    requestedPermissions: string[];
    username: string | null;
    lastSyncedAt: string | null;
  };
  whatsapp: {
    configured: boolean;
    connected: boolean;
    missingEnvVars: string[];
    webhookUrl: string;
  };
  websiteApi: {
    configured: boolean;
    connected: boolean;
    endpoint: string;
  };
  supabase: {
    configured: boolean;
    missingEnvVars: string[];
  };
  aiExtraction: {
    configured: boolean;
  };
}

export interface ExtractedOrderDraft {
  customerName: string;
  phone: string;
  city: string;
  address: string;
  paymentPreference?: string;
  notes?: string;
  confidence: 'haute' | 'moyenne' | 'faible';
  items: Array<{
    productName: string;
    variant?: string;
    quantity: number;
  }>;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'info' | 'warning' | 'danger';
}
