-- ORDERFLOW Initial PostgreSQL / Supabase Schema Migration
-- Multi-tenant architecture with strict Row Level Security (RLS)
-- Target markets: Tunisia (TND), French-speaking regions, International

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. Identity & Multi-Tenancy
-- ---------------------------------------------------------------------------
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  default_currency text not null default 'TND' check (default_currency in ('TND', 'EUR', 'USD', 'MAD')),
  default_locale text not null default 'fr' check (default_locale in ('fr', 'en', 'ar')),
  timezone text not null default 'Africa/Tunis',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  avatar_url text,
  preferred_locale text not null default 'fr' check (preferred_locale in ('fr', 'en', 'ar')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'manager', 'agent', 'viewer')),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  city text,
  country_code char(2) not null default 'TN',
  currency text not null default 'TND',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Helper function for tenant isolation inside RLS policies
create or replace function public.is_org_member(target_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = target_org_id
      and m.user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------------
-- 2. Customers (CRM)
-- ---------------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  full_name text not null,
  email text,
  phone text,
  city text,
  address text,
  preferred_channel text check (preferred_channel in ('instagram', 'whatsapp', 'website', 'manual')),
  segment text not null default 'new' check (segment in ('vip', 'returning', 'new', 'at_risk')),
  notes text,
  total_spent numeric(12, 3) not null default 0,
  orders_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customers_org on public.customers(organization_id);
create index if not exists idx_customers_phone on public.customers(organization_id, phone);

-- ---------------------------------------------------------------------------
-- 3. Products, Variants & Inventory
-- ---------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  store_id uuid references public.stores(id) on delete set null,
  title text not null,
  sku text not null,
  category text,
  description text,
  image_url text,
  base_price numeric(12, 3) not null check (base_price >= 0),
  currency text not null default 'TND',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, sku)
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  label text not null,
  sku text not null,
  price_override numeric(12, 3) check (price_override >= 0),
  created_at timestamptz not null default now(),
  unique (organization_id, sku)
);

create table if not exists public.inventory (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  store_id uuid references public.stores(id) on delete set null,
  quantity_on_hand integer not null default 0 check (quantity_on_hand >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  updated_at timestamptz not null default now(),
  unique (organization_id, variant_id, store_id)
);

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  delta integer not null,
  reason text not null check (reason in ('sale', 'restock', 'return', 'manual_adjustment', 'damage')),
  reference_id uuid,
  created_by uuid references public.profiles(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_inventory_movements_org on public.inventory_movements(organization_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 4. Orders, Line Items & Event Timeline
-- ---------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  store_id uuid references public.stores(id) on delete set null,
  customer_id uuid references public.customers(id) on delete set null,
  order_number text not null,
  channel text not null check (channel in ('instagram', 'whatsapp', 'website', 'manual')),
  status text not null default 'pending' check (
    status in ('pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled')
  ),
  payment_status text not null default 'unpaid' check (
    payment_status in ('unpaid', 'paid', 'cod', 'refunded')
  ),
  currency text not null default 'TND',
  subtotal numeric(12, 3) not null default 0,
  shipping_fee numeric(12, 3) not null default 0,
  total numeric(12, 3) not null default 0,
  shipping_city text,
  shipping_address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, order_number)
);

create index if not exists idx_orders_org_status on public.orders(organization_id, status, created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  title_snapshot text not null,
  variant_snapshot text,
  unit_price numeric(12, 3) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0)
);

create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  event_type text not null,
  description text not null,
  actor_id uuid references public.profiles(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 5. Integrations & Secure Account Credentials (server-side access only)
-- ---------------------------------------------------------------------------
create table if not exists public.integrations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null check (provider in ('instagram', 'whatsapp', 'website_api', 'webhook')),
  status text not null default 'not_configured' check (
    status in ('not_configured', 'pending_verification', 'connected', 'error', 'disconnected')
  ),
  granted_scopes text[] not null default '{}',
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, provider)
);

-- Sensitive encrypted tokens live in integration_accounts with NO client SELECT policy
create table if not exists public.integration_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  integration_id uuid not null references public.integrations(id) on delete cascade,
  external_account_id text not null,
  external_username text,
  access_token_encrypted text not null,
  token_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 6. Unified Inbox (Conversations & Messages)
-- ---------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  channel text not null check (channel in ('instagram', 'whatsapp', 'website')),
  external_thread_id text,
  status text not null default 'open' check (status in ('open', 'pending', 'resolved')),
  assigned_to uuid references public.profiles(id) on delete set null,
  unread_count integer not null default 0,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_type text not null check (sender_type in ('customer', 'agent', 'internal_note', 'system')),
  sender_id uuid references public.profiles(id) on delete set null,
  body text not null,
  external_message_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_conversation on public.messages(conversation_id, created_at asc);

-- ---------------------------------------------------------------------------
-- 7. Notifications & Audit Activity Logs
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  title text not null,
  body text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 8. Row Level Security (Strict Tenant Isolation)
-- ---------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'organizations', 'profiles', 'organization_members', 'stores',
    'customers', 'products', 'product_variants', 'inventory', 'inventory_movements',
    'orders', 'order_items', 'order_events', 'integrations', 'integration_accounts',
    'conversations', 'messages', 'notifications', 'activity_logs'
  ] loop
    execute format('alter table public.%I enable row level security;', tbl);
  end loop;
end $$;

create policy "org_member_select_orgs" on public.organizations
  for select using (public.is_org_member(id));

create policy "self_profile_all" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

create policy "org_member_select_members" on public.organization_members
  for select using (public.is_org_member(organization_id));

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'stores', 'customers', 'products', 'product_variants', 'inventory',
    'inventory_movements', 'orders', 'order_items', 'order_events',
    'integrations', 'conversations', 'messages', 'notifications', 'activity_logs'
  ] loop
    execute format(
      'create policy "tenant_isolation_all_%I" on public.%I for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));',
      tbl, tbl
    );
  end loop;
end $$;

-- integration_accounts intentionally has NO client-facing policy:
-- only service-role backend Edge Functions / server routes can read or write encrypted tokens.
