-- OrderFlow: authenticated per-user workspace snapshots for reliable cross-device persistence.
create table if not exists public.workspace_snapshots (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index if not exists idx_workspace_snapshots_user_updated
  on public.workspace_snapshots(user_id, updated_at desc);

alter table public.workspace_snapshots enable row level security;

drop policy if exists workspace_snapshots_select_own on public.workspace_snapshots;
create policy workspace_snapshots_select_own
  on public.workspace_snapshots for select to authenticated
  using (user_id = (select auth.uid()) and private.is_org_member(organization_id));

drop policy if exists workspace_snapshots_insert_own on public.workspace_snapshots;
create policy workspace_snapshots_insert_own
  on public.workspace_snapshots for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_org_member(organization_id));

drop policy if exists workspace_snapshots_update_own on public.workspace_snapshots;
create policy workspace_snapshots_update_own
  on public.workspace_snapshots for update to authenticated
  using (user_id = (select auth.uid()) and private.is_org_member(organization_id))
  with check (user_id = (select auth.uid()) and private.is_org_member(organization_id));

drop policy if exists workspace_snapshots_delete_own on public.workspace_snapshots;
create policy workspace_snapshots_delete_own
  on public.workspace_snapshots for delete to authenticated
  using (user_id = (select auth.uid()) and private.is_org_member(organization_id));

grant select, insert, update, delete on public.workspace_snapshots to authenticated;
