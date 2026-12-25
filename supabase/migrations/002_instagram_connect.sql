-- ORDERFLOW Migration 002: Instagram API with Instagram Login
-- Multi-tenant schema with strict Row Level Security (RLS)
-- Sensitive encrypted credentials live strictly in server-side accessible tables.

create table if not exists public.instagram_connections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  store_id uuid references public.stores(id) on delete set null,
  status text not null default 'CONFIGURATION_REQUIRED' check (
    status in (
      'NOT_CONNECTED',
      'CONFIGURATION_REQUIRED',
      'CONNECTING',
      'CONNECTED',
      'EXPIRED',
      'PERMISSION_REQUIRED',
      'ERROR'
    )
  ),
  api_version text not null default 'v27.0',
  access_token_encrypted text,
  encryption_iv text,
  encryption_auth_tag text,
  token_type text default 'bearer',
  token_expires_at timestamptz,
  last_synced_at timestamptz,
  last_error_code text,
  last_error_message text,
  connected_at timestamptz,
  disconnected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, store_id)
);

create index if not exists idx_ig_connections_org_status
  on public.instagram_connections(organization_id, status);

create table if not exists public.instagram_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  store_id uuid references public.stores(id) on delete set null,
  connection_id uuid not null unique references public.instagram_connections(id) on delete cascade,
  instagram_user_id text not null,
  username text not null,
  display_name text,
  account_type text,
  profile_picture_url text,
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, instagram_user_id)
);

create index if not exists idx_ig_accounts_org on public.instagram_accounts(organization_id);

create table if not exists public.instagram_permissions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  connection_id uuid not null references public.instagram_connections(id) on delete cascade,
  permission_name text not null check (
    permission_name in (
      'instagram_business_basic',
      'instagram_business_manage_messages',
      'instagram_business_manage_comments'
    )
  ),
  status text not null default 'not_configured' check (
    status in ('not_configured', 'pending', 'granted', 'missing')
  ),
  verified_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (connection_id, permission_name)
);

create index if not exists idx_ig_permissions_conn on public.instagram_permissions(connection_id);

create table if not exists public.instagram_sync_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  store_id uuid references public.stores(id) on delete set null,
  connection_id uuid references public.instagram_connections(id) on delete cascade,
  event_type text not null check (
    event_type in (
      'oauth_initiated',
      'oauth_callback_success',
      'oauth_callback_error',
      'oauth_cancelled',
      'state_rejected',
      'token_exchanged',
      'profile_synced',
      'permission_check',
      'token_expired',
      'disconnected'
    )
  ),
  outcome text not null check (outcome in ('success', 'warning', 'error', 'info')),
  message text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_ig_sync_logs_org_created
  on public.instagram_sync_logs(organization_id, created_at desc);

-- Enable Row Level Security across all four Instagram integration tables
alter table public.instagram_connections enable row level security;
alter table public.instagram_accounts enable row level security;
alter table public.instagram_permissions enable row level security;
alter table public.instagram_sync_logs enable row level security;

-- SECURITY: instagram_connections holds encrypted token columns and intentionally
-- exposes NO direct client SELECT/INSERT/UPDATE/DELETE policy. All mutations and
-- reads go through trusted server-side routes / service-role functions.
-- Expose only a safe projection view without encrypted credential columns:
create or replace view public.instagram_connections_safe
with (security_invoker = false) as
  select
    id,
    organization_id,
    store_id,
    status,
    api_version,
    token_expires_at,
    last_synced_at,
    last_error_code,
    last_error_message,
    connected_at,
    disconnected_at,
    created_at,
    updated_at
  from public.instagram_connections
  where public.is_org_member(organization_id);

-- Read-only tenant-scoped access for verified metadata, permissions, and audit logs
create policy "ig_accounts_tenant_select" on public.instagram_accounts
  for select using (public.is_org_member(organization_id));

create policy "ig_permissions_tenant_select" on public.instagram_permissions
  for select using (public.is_org_member(organization_id));

create policy "ig_sync_logs_tenant_select" on public.instagram_sync_logs
  for select using (public.is_org_member(organization_id));
