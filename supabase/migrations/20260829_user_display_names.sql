-- User display names (nicknames) for Bestie-facing UI.
--
-- Privacy P0: nicknames deliberately live in their OWN table, NOT in
-- public.user_profiles. user_profiles holds age_range and special_cycle_mode
-- (PCOS, endometriosis, ...) under own-only RLS; granting besties read access
-- to that table to surface a nickname would breach the agreed privacy boundary.
--
-- The ONLY read path opened to a bestie is fetch_bestie_display_names(), which
-- returns exactly (user_id, nickname) for counterparties in an accepted
-- relationship. Nothing else about the other user is exposed.
--
-- Nicknames are NOT unique: the account identifier is still the phone number,
-- so duplicate nicknames are harmless and avoid a username-enumeration surface.

create table if not exists public.user_display_names (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_display_names_nickname_length
    check (char_length(btrim(nickname)) between 1 and 20),
  constraint user_display_names_nickname_trimmed
    check (nickname = btrim(nickname))
);

alter table public.user_display_names enable row level security;

drop policy if exists "user_display_names_select_own" on public.user_display_names;
create policy "user_display_names_select_own"
  on public.user_display_names for select
  using (auth.uid() = user_id);

drop policy if exists "user_display_names_insert_own" on public.user_display_names;
create policy "user_display_names_insert_own"
  on public.user_display_names for insert
  with check (auth.uid() = user_id);

drop policy if exists "user_display_names_update_own" on public.user_display_names;
create policy "user_display_names_update_own"
  on public.user_display_names for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_display_names_delete_own" on public.user_display_names;
create policy "user_display_names_delete_own"
  on public.user_display_names for delete
  using (auth.uid() = user_id);

create or replace function public.user_display_names_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_user_display_names_updated_at on public.user_display_names;
create trigger trg_user_display_names_updated_at
  before update on public.user_display_names
  for each row execute function public.user_display_names_set_updated_at();

-- Sanitized bestie-side read.
--
-- Covers BOTH directions of the relationship, because the UI renders a name for
-- people the current user cares for (relationship.bestie_id) and for people who
-- care for the current user (relationship.user_id). Only 'accepted' pairs count;
-- a pending or deleted relationship yields nothing.
create or replace function public.fetch_bestie_display_names()
returns table (
  user_id uuid,
  nickname text
)
language sql
stable
security definer
set search_path = public
as $$
  select d.user_id,
         d.nickname
    from public.user_display_names d
    where exists (
      select 1
        from public.bestie_relationships r
        where r.status = 'accepted'
          and (
            (r.user_id = auth.uid() and r.bestie_id = d.user_id)
            or (r.bestie_id = auth.uid() and r.user_id = d.user_id)
          )
    );
$$;

grant select, insert, update, delete on table public.user_display_names to authenticated;

revoke all on function public.fetch_bestie_display_names() from public;
revoke execute on function public.fetch_bestie_display_names() from anon;
grant execute on function public.fetch_bestie_display_names() to authenticated;

comment on table public.user_display_names is
  'Self-chosen nickname shown to accepted besties. Intentionally separate from user_profiles so that no health or demographic field is ever reachable through the bestie read path.';

comment on function public.fetch_bestie_display_names() is
  'Returns only (user_id, nickname) for counterparties in an accepted bestie relationship, in either direction. Never exposes profile, cycle, or health fields.';
