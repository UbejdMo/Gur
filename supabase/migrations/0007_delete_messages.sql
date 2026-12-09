-- Deleting messages, as in most chat apps (swipe a message left):
--
-- * Unsend (`unsend_message`): only whoever sent a message can, and it is gone for both players.
--   A report already made keeps its own copy (`reports.recent_messages`).
-- * Delete for me (`hide_message`): either player can take a message out of their own view; the
--   other player still sees it. A player's hidden messages are theirs alone (`message_hides`,
--   closed; gone with the message or the account).
--
-- `conversation` and `my_conversations` are replaced to leave out what you hid, with the same
-- arguments and the same columns, so the app that is live keeps working. A conversation whose
-- messages you all deleted for yourself leaves your list until a new message comes.

create table if not exists public.message_hides (
  owner uuid not null references public.profiles (id) on delete cascade,
  message bigint not null references public.messages (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner, message)
);

alter table public.message_hides enable row level security;
revoke all on public.message_hides from anon, authenticated;

-- Unsends one of your own messages. False when it is not yours or no longer there.
create or replace function public.unsend_message(message_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in first' using errcode = '28000';
  end if;
  delete from public.messages m where m.id = message_id and m.sender = me;
  return found;
end;
$$;

revoke all on function public.unsend_message(bigint) from public, anon;
grant execute on function public.unsend_message(bigint) to authenticated;

-- Deletes a message for you only. False when it is not in one of your conversations.
create or replace function public.hide_message(message_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in first' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.messages m where m.id = message_id and (m.sender = me or m.recipient = me)
  ) then
    return false;
  end if;
  insert into public.message_hides (owner, message) values (me, message_id) on conflict do nothing;
  return true;
end;
$$;

revoke all on function public.hide_message(bigint) from public, anon;
grant execute on function public.hide_message(bigint) to authenticated;

-- As in 0004, without the messages you deleted for yourself.
create or replace function public.conversation(other uuid, before_id bigint default null, max_rows integer default 50)
returns table (id bigint, from_me boolean, body text, created_at timestamptz, read_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.sender = auth.uid(), m.body, m.created_at, m.read_at
  from public.messages m
  where ((m.sender = auth.uid() and m.recipient = other) or (m.sender = other and m.recipient = auth.uid()))
    and (before_id is null or m.id < before_id)
    and not exists (select 1 from public.message_hides h where h.owner = auth.uid() and h.message = m.id)
  order by m.id desc
  limit least(greatest(coalesce(max_rows, 50), 1), 100);
$$;

-- As in 0004, without the messages you deleted for yourself: the latest one left is shown, and
-- only those left count as unread.
create or replace function public.my_conversations()
returns table (
  id uuid,
  public_id text,
  username text,
  avatar_url text,
  last_body text,
  last_at timestamptz,
  last_from_me boolean,
  unread integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.public_id, p.username, p.avatar_url, l.body, l.created_at, l.sender = auth.uid(),
    (select count(*)::integer from public.messages u
     where u.sender = p.id and u.recipient = auth.uid() and u.read_at is null
       and not exists (select 1 from public.message_hides h where h.owner = auth.uid() and h.message = u.id))
  from (
    select distinct on (case when m.sender = auth.uid() then m.recipient else m.sender end)
      case when m.sender = auth.uid() then m.recipient else m.sender end as other,
      m.body, m.created_at, m.sender
    from public.messages m
    where (m.sender = auth.uid() or m.recipient = auth.uid())
      and not exists (select 1 from public.message_hides h where h.owner = auth.uid() and h.message = m.id)
    order by case when m.sender = auth.uid() then m.recipient else m.sender end, m.id desc
  ) l
  join public.profiles p on p.id = l.other
  where not exists (select 1 from public.blocks k where k.blocker = auth.uid() and k.blocked = p.id)
  order by l.created_at desc;
$$;
