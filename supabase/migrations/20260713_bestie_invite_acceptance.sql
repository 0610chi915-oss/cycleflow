-- Bestie invitation acceptance.
-- The invite URL is a bearer-style link containing the inviter user id. When an
-- authenticated user opens it, this RPC creates or accepts the directional
-- relationship without exposing any cycle/profile data.

create or replace function public.accept_bestie_invite(inviter_user_id uuid)
returns table (
  id uuid,
  user_id uuid,
  bestie_id uuid,
  status text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_bestie_id uuid := auth.uid();
begin
  if current_bestie_id is null then
    raise exception 'not authenticated';
  end if;

  if inviter_user_id is null then
    raise exception 'missing bestie inviter';
  end if;

  if inviter_user_id = current_bestie_id then
    raise exception 'cannot accept your own bestie invite';
  end if;

  return query
    insert into public.bestie_relationships (user_id, bestie_id, status)
    values (inviter_user_id, current_bestie_id, 'accepted')
    on conflict (user_id, bestie_id)
    do update set status = 'accepted'
    returning
      bestie_relationships.id,
      bestie_relationships.user_id,
      bestie_relationships.bestie_id,
      bestie_relationships.status,
      bestie_relationships.created_at;
end;
$$;

revoke all on function public.accept_bestie_invite(uuid) from public;
grant execute on function public.accept_bestie_invite(uuid) to authenticated;

comment on function public.accept_bestie_invite(uuid) is
  'Accepts a Bestie invitation link for the current authenticated user. Returns only the relationship row.';
