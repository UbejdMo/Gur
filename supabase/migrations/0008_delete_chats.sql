-- Deleting a whole chat from your list (swipe it left): every message in it is deleted for you
-- (as `hide_message` in 0007 does one by one), so it leaves your list; the other player keeps
-- theirs. A new message brings the chat back, with only what comes after.

create or replace function public.hide_conversation(other uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  hidden integer;
begin
  if me is null then
    raise exception 'Sign in first' using errcode = '28000';
  end if;
  insert into public.message_hides (owner, message)
  select me, m.id
  from public.messages m
  where (m.sender = me and m.recipient = other) or (m.sender = other and m.recipient = me)
  on conflict do nothing;
  get diagnostics hidden = row_count;
  return hidden;
end;
$$;

revoke all on function public.hide_conversation(uuid) from public, anon;
grant execute on function public.hide_conversation(uuid) to authenticated;
