create table if not exists public.workspace_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint workspace_data_size_limit check (pg_column_size(data) <= 100000)
);

alter table public.workspace_data enable row level security;

create policy "Users can read their own workspace"
  on public.workspace_data for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own workspace"
  on public.workspace_data for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own workspace"
  on public.workspace_data for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update on public.workspace_data to authenticated;
