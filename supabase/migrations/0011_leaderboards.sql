-- Gurik: the leaderboards. Gur and Pishpirik each have their own: wins this week (since Monday)
-- and wins of all time, among everyone or among you and your friends. Only games the game server
-- recorded count (at least two real players); a game against bots never does.
--
-- Applied by the Deploy workflow after a merge; never change this file afterwards (write a new one).

-- The recent games: a row each time a player's stats change (the game server records a game with
-- record_game, 0009_shop.sql): games played (0 or 1), games won (0 or 1) and what happened in it
-- (closes, pishpiriks and the like, added up). The weekly boards count these; all-time numbers
-- stay in game_stats. A player's rows older than four weeks go when a new one comes in. Closed
-- like the other tables: only the functions below read it.
create table if not exists public.game_log (
  id bigint generated always as identity primary key,
  player uuid not null references public.profiles (id) on delete cascade,
  game text not null check (game in ('gur', 'pishpirik')),
  played integer not null default 0,
  wins integer not null default 0,
  counts jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists game_log_by_game on public.game_log (game, created_at);
create index if not exists game_log_by_player on public.game_log (player, created_at);
alter table public.game_log enable row level security;
revoke all on public.game_log from public, anon, authenticated;

-- Writes what a recorded game changed, from the stats before and after it.
create or replace function public.log_game() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  added jsonb := '{}'::jsonb;
  key text;
  more integer;
begin
  for key in select jsonb_object_keys(new.counts) loop
    -- the most in one game is a highest, not something to add up
    continue when key = 'bestInGame';
    more := coalesce((new.counts ->> key)::integer, 0) - coalesce((old.counts ->> key)::integer, 0);
    if more <> 0 then
      added := added || jsonb_build_object(key, more);
    end if;
  end loop;
  -- a round that paid coins and nothing else
  if new.played = old.played and new.won = old.won and added = '{}'::jsonb then
    return new;
  end if;
  insert into public.game_log (player, game, played, wins, counts)
  values (new.player, new.game, new.played - old.played, new.won - old.won, added);
  delete from public.game_log l where l.player = new.player and l.created_at < now() - interval '28 days';
  return new;
end;
$$;
revoke all on function public.log_game() from public, anon, authenticated;

drop trigger if exists game_stats_logged on public.game_stats;
create trigger game_stats_logged after update on public.game_stats
  for each row execute function public.log_game();

-- One leaderboard:
--   board_game    'gur' or 'pishpirik'
--   board_period  'week' (wins since Monday 00:00 UTC) or 'all' (every win)
--   board_scope   'everyone' (the top 50 with at least one win; anyone may look)
--                 or 'friends' (you and your friends, with wins or not; signed in only)
-- Players with as many wins share a rank; among them, fewer games played comes first. Answers
--   {"rows": [{"rank", "publicId", "username", "avatarUrl", "avatar", "frame", "owner", "wins",
--              "played", "you"}, ...],
--    "you": your own row wherever you are on that board, or null (signed out, or no win there yet)}
create or replace function public.leaderboard(board_game text, board_period text, board_scope text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  since timestamptz := date_trunc('week', now(), 'UTC');
  board jsonb;
  mine jsonb;
begin
  if board_game is null or board_game not in ('gur', 'pishpirik')
     or board_period is null or board_period not in ('week', 'all')
     or board_scope is null or board_scope not in ('everyone', 'friends') then
    raise exception 'Unknown leaderboard' using errcode = '22023';
  end if;
  if board_scope = 'friends' and me is null then
    raise exception 'Sign in first' using errcode = '28000';
  end if;

  with scores as (
    select s.player, s.won as wins, s.played
    from public.game_stats s
    where board_period = 'all' and s.game = board_game
    union all
    select l.player, sum(l.wins)::integer, sum(l.played)::integer
    from public.game_log l
    where board_period = 'week' and l.game = board_game and l.created_at >= since
    group by l.player
  ),
  circle as (
    select me as player
    where board_scope = 'friends'
    union
    select case when f.requester = me then f.addressee else f.requester end
    from public.friendships f
    where board_scope = 'friends' and f.accepted and (f.requester = me or f.addressee = me)
  ),
  ranked as (
    select c.player, coalesce(s.wins, 0) as wins, coalesce(s.played, 0) as played
    from circle c left join scores s on s.player = c.player
    union all
    select s.player, s.wins, s.played
    from scores s
    where board_scope = 'everyone' and s.wins > 0
  ),
  ordered as (
    select r.player, r.wins, r.played,
      rank() over (order by r.wins desc) as place,
      row_number() over (order by r.wins desc, r.played, lower(p.username), p.public_id) as n
    from ranked r join public.profiles p on p.id = r.player
  ),
  listed as (
    select o.player, o.n, jsonb_build_object(
      'rank', o.place,
      'publicId', p.public_id,
      'username', p.username,
      'avatarUrl', p.avatar_url,
      'avatar', coalesce((select l.design from public.loadouts l where l.player = o.player and l.kind = 'avatar'), 'classic'),
      'frame', coalesce((select l.design from public.loadouts l where l.player = o.player and l.kind = 'frame'), 'classic'),
      'owner', public.is_owner(o.player),
      'wins', o.wins,
      'played', o.played,
      'you', o.player is not distinct from me
    ) as item
    from ordered o join public.profiles p on p.id = o.player
    where o.n <= 50 or o.player is not distinct from me
  )
  select
    coalesce((select jsonb_agg(x.item order by x.n) from listed x where x.n <= 50), '[]'::jsonb),
    (select x.item from listed x where x.player is not distinct from me)
  into board, mine;

  return jsonb_build_object('rows', board, 'you', mine);
end;
$$;
revoke all on function public.leaderboard(text, text, text) from public;
grant execute on function public.leaderboard(text, text, text) to anon, authenticated;
