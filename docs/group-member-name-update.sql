-- Apply after group-schema-v66.sql. This adds an operation to the existing group schema.
begin;

create or replace function dayflow_groups_private.rename_member(
  p_group_id uuid, p_member_id uuid, p_nickname text
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid();
  new_nickname text := btrim(p_nickname, E' \t\n\r');
begin
  if me is null or not coalesce(dayflow_private.google_member(), false) then
    return jsonb_build_object('error', 'LOGIN_REQUIRED');
  end if;
  if p_group_id is null or p_member_id is null then
    return jsonb_build_object('error', 'INVALID_INPUT');
  end if;
  if new_nickname is null or char_length(new_nickname) not between 1 and 30 or new_nickname ~ '[[:cntrl:]]' then
    return jsonb_build_object('error', 'INVALID_NICKNAME');
  end if;

  -- Match the lock order of existing group membership operations.
  perform 1
  from dayflow_groups_private.groups g
  join dayflow_groups_private.members m on m.group_id = g.id and m.user_id = me
  where g.id = p_group_id and g.owner_id = me
  for update of g;
  if not found then
    return jsonb_build_object('error', 'OWNER_REQUIRED');
  end if;

  update dayflow_groups_private.members m
  set nickname = new_nickname
  where m.group_id = p_group_id and m.user_id = p_member_id;
  if not found then
    return jsonb_build_object('error', 'MEMBER_NOT_FOUND');
  end if;

  return jsonb_build_object('nickname', new_nickname);
end;
$$;

revoke all on function dayflow_groups_private.rename_member(uuid,uuid,text) from public,anon,authenticated;
grant execute on function dayflow_groups_private.rename_member(uuid,uuid,text) to authenticated;

create or replace function public.dayflow_group_rename_member(
  p_group_id uuid, p_member_id uuid, p_nickname text
) returns jsonb
language sql security invoker set search_path='' as $$
  select dayflow_groups_private.rename_member(p_group_id,p_member_id,p_nickname);
$$;

revoke all on function public.dayflow_group_rename_member(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.dayflow_group_rename_member(uuid,uuid,text) to authenticated;

notify pgrst, 'reload schema';
commit;
