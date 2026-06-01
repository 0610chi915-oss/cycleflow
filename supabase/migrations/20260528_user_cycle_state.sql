-- Minimal cycle persistence for CycleFlow.
-- Stores ONLY the three approved fields per user. No chat content, no profile data.

create table if not exists public.user_cycle_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_period_start_date date not null,
  cycle_length_days integer not null,
  current_period_start_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_cycle_state_cycle_length_range
    check (cycle_length_days >= 1 and cycle_length_days <= 120),
  constraint user_cycle_state_date_order
    check (current_period_start_date >= last_period_start_date)
);

alter table public.user_cycle_state enable row level security;

drop policy if exists "user_cycle_state_select_own" on public.user_cycle_state;
create policy "user_cycle_state_select_own"
  on public.user_cycle_state for select
  using (auth.uid() = user_id);

drop policy if exists "user_cycle_state_insert_own" on public.user_cycle_state;
create policy "user_cycle_state_insert_own"
  on public.user_cycle_state for insert
  with check (auth.uid() = user_id);

drop policy if exists "user_cycle_state_update_own" on public.user_cycle_state;
create policy "user_cycle_state_update_own"
  on public.user_cycle_state for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_cycle_state_delete_own" on public.user_cycle_state;
create policy "user_cycle_state_delete_own"
  on public.user_cycle_state for delete
  using (auth.uid() = user_id);

create or replace function public.user_cycle_state_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_user_cycle_state_updated_at on public.user_cycle_state;
create trigger trg_user_cycle_state_updated_at
  before update on public.user_cycle_state
  for each row execute function public.user_cycle_state_set_updated_at();
