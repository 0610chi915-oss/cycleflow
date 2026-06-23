-- Bestie sharing data layer.
-- Privacy P0: besties do not get direct table access to notification owner data.
-- Bestie-side reads should use fetch_bestie_notifications(), which exposes only
-- the notification id needed for a one-time response plus the status type.

create table if not exists public.bestie_relationships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bestie_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  constraint bestie_relationships_status_check
    check (status in ('pending', 'accepted')),
  constraint bestie_relationships_not_self
    check (user_id <> bestie_id),
  constraint bestie_relationships_unique_pair
    unique (user_id, bestie_id)
);

create table if not exists public.bestie_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  triggered_at timestamptz not null default now(),
  constraint bestie_notifications_type_check
    check (type in ('pms', 'period'))
);

create table if not exists public.bestie_responses (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.bestie_notifications(id) on delete cascade,
  responder_id uuid not null references auth.users(id) on delete cascade,
  card_id text,
  emoji text,
  created_at timestamptz not null default now(),
  constraint bestie_responses_one_per_notification
    unique (notification_id),
  constraint bestie_responses_content_present
    check (
      nullif(btrim(coalesce(card_id, '')), '') is not null
      or nullif(btrim(coalesce(emoji, '')), '') is not null
    )
);

create index if not exists idx_bestie_relationships_user_status
  on public.bestie_relationships (user_id, status);

create index if not exists idx_bestie_relationships_bestie_status
  on public.bestie_relationships (bestie_id, status);

create index if not exists idx_bestie_notifications_user_triggered
  on public.bestie_notifications (user_id, triggered_at desc);

create index if not exists idx_bestie_responses_responder_created
  on public.bestie_responses (responder_id, created_at desc);

create or replace function public.bestie_relationships_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  accepted_count integer;
begin
  if tg_op = 'UPDATE' and (new.user_id <> old.user_id or new.bestie_id <> old.bestie_id) then
    raise exception 'bestie relationship participants cannot be changed';
  end if;

  if new.status = 'accepted' then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));

    select count(*)
      into accepted_count
      from public.bestie_relationships
      where user_id = new.user_id
        and status = 'accepted'
        and (tg_op = 'INSERT' or id <> new.id);

    if accepted_count >= 3 then
      raise exception 'a user can have at most 3 accepted bestie relationships';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_bestie_relationships_guard on public.bestie_relationships;
create trigger trg_bestie_relationships_guard
  before insert or update on public.bestie_relationships
  for each row execute function public.bestie_relationships_guard();

create or replace function public.current_user_owns_bestie_notification(target_notification_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.bestie_notifications n
      where n.id = target_notification_id
        and n.user_id = auth.uid()
  );
$$;

create or replace function public.current_user_can_respond_to_bestie_notification(target_notification_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.bestie_notifications n
      join public.bestie_relationships r
        on r.user_id = n.user_id
       and r.bestie_id = auth.uid()
       and r.status = 'accepted'
      where n.id = target_notification_id
  );
$$;

create or replace function public.fetch_bestie_notifications()
returns table (
  notification_id uuid,
  type text
)
language sql
stable
security definer
set search_path = public
as $$
  select n.id as notification_id,
         n.type
    from public.bestie_notifications n
    where exists (
      select 1
        from public.bestie_relationships r
        where r.user_id = n.user_id
          and r.bestie_id = auth.uid()
          and r.status = 'accepted'
    )
    order by n.triggered_at desc;
$$;

alter table public.bestie_relationships enable row level security;
alter table public.bestie_notifications enable row level security;
alter table public.bestie_responses enable row level security;

drop policy if exists "bestie_relationships_select_related" on public.bestie_relationships;
create policy "bestie_relationships_select_related"
  on public.bestie_relationships for select
  using (auth.uid() = user_id or auth.uid() = bestie_id);

drop policy if exists "bestie_relationships_insert_own_pending" on public.bestie_relationships;
create policy "bestie_relationships_insert_own_pending"
  on public.bestie_relationships for insert
  with check (
    auth.uid() = user_id
    and status = 'pending'
    and user_id <> bestie_id
  );

drop policy if exists "bestie_relationships_accept_invite" on public.bestie_relationships;
create policy "bestie_relationships_accept_invite"
  on public.bestie_relationships for update
  using (
    auth.uid() = bestie_id
    and status = 'pending'
  )
  with check (
    auth.uid() = bestie_id
    and status = 'accepted'
  );

drop policy if exists "bestie_relationships_delete_related" on public.bestie_relationships;
create policy "bestie_relationships_delete_related"
  on public.bestie_relationships for delete
  using (auth.uid() = user_id or auth.uid() = bestie_id);

drop policy if exists "bestie_notifications_select_own" on public.bestie_notifications;
create policy "bestie_notifications_select_own"
  on public.bestie_notifications for select
  using (auth.uid() = user_id);

drop policy if exists "bestie_notifications_insert_own" on public.bestie_notifications;
create policy "bestie_notifications_insert_own"
  on public.bestie_notifications for insert
  with check (auth.uid() = user_id);

drop policy if exists "bestie_responses_select_related" on public.bestie_responses;
create policy "bestie_responses_select_related"
  on public.bestie_responses for select
  using (
    auth.uid() = responder_id
    or public.current_user_owns_bestie_notification(notification_id)
  );

drop policy if exists "bestie_responses_insert_accepted_bestie" on public.bestie_responses;
create policy "bestie_responses_insert_accepted_bestie"
  on public.bestie_responses for insert
  with check (
    auth.uid() = responder_id
    and public.current_user_can_respond_to_bestie_notification(notification_id)
  );

grant usage on schema public to authenticated;

grant select, insert, update, delete on table public.bestie_relationships to authenticated;
grant select, insert on table public.bestie_notifications to authenticated;
grant select, insert on table public.bestie_responses to authenticated;

revoke all on function public.current_user_owns_bestie_notification(uuid) from public;
revoke all on function public.current_user_can_respond_to_bestie_notification(uuid) from public;
revoke all on function public.fetch_bestie_notifications() from public;

grant execute on function public.current_user_owns_bestie_notification(uuid) to authenticated;
grant execute on function public.current_user_can_respond_to_bestie_notification(uuid) to authenticated;
grant execute on function public.fetch_bestie_notifications() to authenticated;

comment on table public.bestie_relationships is
  'Directional relationship from a CycleFlow user to an invited bestie.';

comment on table public.bestie_notifications is
  'PMS or period status notifications emitted by a user to accepted besties.';

comment on table public.bestie_responses is
  'One-time preset card or emoji response from an accepted bestie to a notification.';

comment on function public.fetch_bestie_notifications() is
  'Sanitized bestie-side feed: returns only notification_id and pms/period type, never user profile or cycle fields.';
