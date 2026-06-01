-- Email-auth bound profile and survey persistence.
-- Privacy P0: stores only whitelisted structured settings + structured survey answers.
-- No chat/prompt/response content tables are created.

create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_period_start_date date not null,
  cycle_length_days integer not null,
  age_range text,
  supplement_library jsonb not null default '[]'::jsonb,
  goals_or_issues jsonb not null default '[]'::jsonb,
  special_cycle_mode jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_profiles_cycle_length_range
    check (cycle_length_days >= 1 and cycle_length_days <= 120)
);

create table if not exists public.survey_responses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  answers jsonb not null,
  survey_version text not null,
  created_at timestamptz not null default now()
);

alter table public.user_profiles enable row level security;
alter table public.survey_responses enable row level security;

drop policy if exists "user_profiles_select_own" on public.user_profiles;
create policy "user_profiles_select_own"
  on public.user_profiles for select
  using (auth.uid() = user_id);

drop policy if exists "user_profiles_insert_own" on public.user_profiles;
create policy "user_profiles_insert_own"
  on public.user_profiles for insert
  with check (auth.uid() = user_id);

drop policy if exists "user_profiles_update_own" on public.user_profiles;
create policy "user_profiles_update_own"
  on public.user_profiles for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_profiles_delete_own" on public.user_profiles;
create policy "user_profiles_delete_own"
  on public.user_profiles for delete
  using (auth.uid() = user_id);

drop policy if exists "survey_responses_select_own" on public.survey_responses;
create policy "survey_responses_select_own"
  on public.survey_responses for select
  using (auth.uid() = user_id);

drop policy if exists "survey_responses_insert_own" on public.survey_responses;
create policy "survey_responses_insert_own"
  on public.survey_responses for insert
  with check (auth.uid() = user_id);

drop policy if exists "survey_responses_update_own" on public.survey_responses;
create policy "survey_responses_update_own"
  on public.survey_responses for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "survey_responses_delete_own" on public.survey_responses;
create policy "survey_responses_delete_own"
  on public.survey_responses for delete
  using (auth.uid() = user_id);

create or replace function public.user_profiles_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_user_profiles_updated_at on public.user_profiles;
create trigger trg_user_profiles_updated_at
  before update on public.user_profiles
  for each row execute function public.user_profiles_set_updated_at();
