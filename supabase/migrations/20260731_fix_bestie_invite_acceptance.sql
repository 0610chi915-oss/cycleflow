-- Fix Bestie invitation acceptance failing with:
--   column reference "user_id" is ambiguous
--
-- accept_bestie_invite() returns a table whose output parameters include
-- user_id and bestie_id. In PL/pgSQL those output parameters are variables, so
-- using the same unqualified names as an ON CONFLICT column inference target
-- is ambiguous at runtime.
--
-- Target the existing named unique constraint instead. This preserves the RPC
-- signature and response shape while avoiding all output-parameter ambiguity.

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
    insert into public.bestie_relationships as relationship (user_id, bestie_id, status)
    values (inviter_user_id, current_bestie_id, 'accepted')
    on conflict on constraint bestie_relationships_unique_pair
    do update set status = 'accepted'
    returning
      relationship.id,
      relationship.user_id,
      relationship.bestie_id,
      relationship.status,
      relationship.created_at;
end;
$$;

revoke all on function public.accept_bestie_invite(uuid) from public;
revoke execute on function public.accept_bestie_invite(uuid) from anon;
grant execute on function public.accept_bestie_invite(uuid) to authenticated;

comment on function public.accept_bestie_invite(uuid) is
  'Accepts a Bestie invitation link for the current authenticated user. Returns only the relationship row.';
