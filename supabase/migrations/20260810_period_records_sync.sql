create table if not exists public.period_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  period_start_date date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, period_start_date)
);

alter table public.period_records enable row level security;

create policy "period_records_select_own" on public.period_records for select using (auth.uid() = user_id);
create policy "period_records_insert_own" on public.period_records for insert with check (auth.uid() = user_id);
create policy "period_records_delete_own" on public.period_records for delete using (auth.uid() = user_id);

grant select, insert, delete on table public.period_records to authenticated;
