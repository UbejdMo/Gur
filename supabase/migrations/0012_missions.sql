-- Gurik: the daily missions. Every day three missions, the same for every player: one for
-- playing, one for winning, one for something done in a game. Each pays its coins once, when the
-- player claims it done (claim_mission). They count what the game server recorded that day
-- (game_log, 0011_leaderboards.sql: games with at least two real players) and the games against
-- bots the app was paid for (claim_practice, 0009_shop.sql). A day is a UTC day, as for the daily
-- bonus and the daily cap on game coins.
--
-- Applied by the Deploy workflow after a merge; never change this file afterwards (write a new one).

-- Every mission: its id (the app gives it its words), its slot (1 playing, 2 winning, 3 doing),
-- how many it takes, and its coins.
create or replace function public.mission_list()
returns table (id text, slot integer, goal integer, reward integer)
language sql immutable as $$
  values
    ('play3', 1, 3, 30), ('gur2', 1, 2, 30), ('pishpirik2', 1, 2, 30), ('bots3', 1, 3, 20), ('both', 1, 2, 40),
    ('win1', 2, 1, 40), ('win2', 2, 2, 50),
    ('closes2', 3, 2, 40), ('pishpiriks1', 3, 1, 40), ('majority1', 3, 1, 30)
$$;

-- A day's three missions: one of each slot, each slot taking its turns from day to day.
create or replace function public.missions_of(day date)
returns table (id text, slot integer, goal integer, reward integer)
language sql immutable as $$
  select m.id, m.slot, m.goal, m.reward
  from (
    select l.id, l.slot, l.goal, l.reward,
      row_number() over (partition by l.slot order by l.id) - 1 as k,
      count(*) over (partition by l.slot) as n
    from public.mission_list() l
  ) m
  where m.k = (((day - date '2026-01-05') % m.n) + m.n) % m.n
  order by m.slot
$$;

-- How far a player has come with a mission on a day.
create or replace function public.mission_progress(who uuid, mission text, day date) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  since timestamptz := day::timestamptz;
  till timestamptz := (day + 1)::timestamptz;
  n integer;
begin
  if mission = 'bots3' then
    select count(*)::integer into n from public.coin_ledger c
    where c.player = who and c.reason = 'practice' and c.created_at >= since and c.created_at < till;
    return n;
  end if;
  select case
      when mission = 'play3' then coalesce(sum(l.played), 0)
      when mission = 'gur2' then coalesce(sum(l.played) filter (where l.game = 'gur'), 0)
      when mission = 'pishpirik2' then coalesce(sum(l.played) filter (where l.game = 'pishpirik'), 0)
      when mission = 'both' then
        (case when bool_or(l.game = 'gur' and l.played > 0) then 1 else 0 end)
        + (case when bool_or(l.game = 'pishpirik' and l.played > 0) then 1 else 0 end)
      when mission in ('win1', 'win2') then coalesce(sum(l.wins), 0)
      when mission = 'closes2' then
        coalesce(sum(coalesce((l.counts ->> 'closes')::integer, 0)) filter (where l.game = 'gur'), 0)
      when mission = 'pishpiriks1' then
        coalesce(sum(coalesce((l.counts ->> 'pishpiriks')::integer, 0)
          + coalesce((l.counts ->> 'jackPishpiriks')::integer, 0)) filter (where l.game = 'pishpirik'), 0)
      when mission = 'majority1' then
        coalesce(sum(coalesce((l.counts ->> 'majorities')::integer, 0)) filter (where l.game = 'pishpirik'), 0)
      else 0
    end
    into n
  from public.game_log l
  where l.player = who and l.created_at >= since and l.created_at < till;
  return coalesce(n, 0);
end;
$$;

-- Today's missions for the player who asks:
--   {"day": "2026-12-17", "missions": [{"id", "goal", "progress" (at most the goal), "reward",
--                                       "claimed"}, ...]}
create or replace function public.my_missions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := current_date;
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return jsonb_build_object(
    'day', today,
    'missions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'goal', m.goal,
        'reward', m.reward,
        'progress', least(public.mission_progress(me, m.id, today), m.goal),
        'claimed', exists (select 1 from public.coin_ledger c
          where c.player = me and c.reason = 'mission:' || m.id and c.created_at >= today::timestamptz)
      ) order by m.slot)
      from public.missions_of(today) m), '[]'::jsonb)
  );
end;
$$;

-- Claims one of today's missions once it is done. Answers the coins added: 0 when it is not one
-- of today's, not done yet, or already claimed.
create or replace function public.claim_mission(mission text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := current_date;
  m record;
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into m from public.missions_of(today) t where t.id = mission;
  if not found then return 0; end if;
  -- one claim at a time for a player, so a mission never pays twice
  insert into public.wallets (player) values (me) on conflict (player) do nothing;
  perform 1 from public.wallets w where w.player = me for update;
  if exists (select 1 from public.coin_ledger c
      where c.player = me and c.reason = 'mission:' || mission and c.created_at >= today::timestamptz) then
    return 0;
  end if;
  if public.mission_progress(me, mission, today) < m.goal then return 0; end if;
  perform public.move_coins(me, m.reward, 'mission:' || mission);
  return m.reward;
end;
$$;

revoke all on function public.mission_list() from public, anon, authenticated;
revoke all on function public.missions_of(date) from public, anon, authenticated;
revoke all on function public.mission_progress(uuid, text, date) from public, anon, authenticated;
revoke all on function public.my_missions() from public, anon;
grant execute on function public.my_missions() to authenticated;
revoke all on function public.claim_mission(text) from public, anon;
grant execute on function public.claim_mission(text) to authenticated;
