-- Bestie 关系双向修复。
--
-- 根因：bestie_relationships 是有方向的表（user_id = 邀请方，bestie_id = 接受方），
-- 但以下三处只按单方向处理，导致：
--   1. 用户通过"接受他人邀请"绑定的 bestie 收不到经期/PMS 通知
--      （fetch_bestie_notifications 只认 bestie 作为被邀请方的方向）。
--   2. 3 位 bestie 上限只统计 user_id 方向：自己发起邀请满 3 个后，
--      仍可通过"接受他人邀请"绑第 4 个（bestie_id 方向无校验）。
--
-- 修复：上限、通知可见性、回应权限全部按双向关系计算；
-- 上限按"对方用户"去重（同一对用户互发邀请形成两行时只算 1 位 bestie）。

-- ---------------------------------------------------------------------------
-- 1. 上限 guard：双向统计，双方各自最多 3 位 accepted bestie
-- ---------------------------------------------------------------------------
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
    -- 固定顺序加锁，避免 (A,B) 与 (B,A) 并发插入时死锁
    if new.user_id < new.bestie_id then
      perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
      perform pg_advisory_xact_lock(hashtextextended(new.bestie_id::text, 0));
    else
      perform pg_advisory_xact_lock(hashtextextended(new.bestie_id::text, 0));
      perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
    end if;

    -- 邀请方（new.user_id）视角：双向合计、按对方去重
    select count(distinct partner_id)
      into accepted_count
      from (
        select case when user_id = new.user_id then bestie_id else user_id end as partner_id
          from public.bestie_relationships
         where status = 'accepted'
           and (user_id = new.user_id or bestie_id = new.user_id)
           and (tg_op = 'INSERT' or id <> new.id)
      ) partners;

    if accepted_count >= 3 then
      raise exception 'a user can have at most 3 accepted bestie relationships';
    end if;

    -- 接受方（new.bestie_id）视角：双向合计、按对方去重
    select count(distinct partner_id)
      into accepted_count
      from (
        select case when user_id = new.bestie_id then bestie_id else user_id end as partner_id
          from public.bestie_relationships
         where status = 'accepted'
           and (user_id = new.bestie_id or bestie_id = new.bestie_id)
           and (tg_op = 'INSERT' or id <> new.id)
      ) partners;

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

-- ---------------------------------------------------------------------------
-- 2. Bestie 端通知可见性：任一方向的 accepted 关系都能看到对方的状态通知
-- ---------------------------------------------------------------------------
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
       where r.status = 'accepted'
         and (
           (r.user_id = n.user_id and r.bestie_id = auth.uid())
           or (r.user_id = auth.uid() and r.bestie_id = n.user_id)
         )
    )
    order by n.triggered_at desc;
$$;

-- ---------------------------------------------------------------------------
-- 3. Bestie 回应权限：任一方向的 accepted 关系都可以回应
-- ---------------------------------------------------------------------------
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
        on r.status = 'accepted'
       and (
         (r.user_id = n.user_id and r.bestie_id = auth.uid())
         or (r.user_id = auth.uid() and r.bestie_id = n.user_id)
       )
     where n.id = target_notification_id
  );
$$;

-- ---------------------------------------------------------------------------
-- 4. 权限保持不变（重新授回，防止被覆盖）
-- ---------------------------------------------------------------------------
revoke all on function public.fetch_bestie_notifications() from public;
grant execute on function public.fetch_bestie_notifications() to authenticated;

revoke all on function public.current_user_can_respond_to_bestie_notification(uuid) from public;
grant execute on function public.current_user_can_respond_to_bestie_notification(uuid) to authenticated;

comment on function public.fetch_bestie_notifications() is
  'Sanitized bestie-side feed: returns only notification_id and pms/period type, never user profile or cycle fields. Relationships are matched in both directions.';

comment on function public.current_user_can_respond_to_bestie_notification(uuid) is
  'Whether the current user may respond to a notification from any accepted bestie relationship, in either direction.';
