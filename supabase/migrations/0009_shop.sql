-- Coins, the shop, stats, titles and achievements, shared by Gur and Pishpirik (one account).
--
-- What a player may do here is decided here, not in the app:
-- * Coins are only ever added by the game server (`record_game`, with the project's secret key,
--   after a game it ran), the daily bonus (`claim_daily`) and the small capped reward for a game
--   against bots (`claim_practice`); and only ever spent on the shop (`buy_with_coins`). Every
--   change of coins is kept in `coin_ledger`.
-- * Prices live in `shop_items`, so they can change without a new app. Items for real money are
--   listed with their price; buying them comes later (purchases are not open yet).
-- * The owners (#owner) own every item.
-- All tables are closed; the functions only ever act for the player who calls them, except
-- `record_game`, which only the game server can call, and the public `player_card`.

-- ---------- the shop ----------

create table if not exists public.shop_items (
  id text primary key, -- '<kind>:<design>', e.g. 'cards:kosovoDiamond', 'avatar:tileMaster', 'set:emeraldFelt'
  kind text not null check (kind in ('cards', 'tiles', 'table', 'rack', 'frame', 'chat', 'avatar', 'set')),
  design text not null,
  coins integer check (coins > 0),
  euro_cents integer check (euro_cents > 0),
  -- a set: the items it gives
  contents text[],
  sort integer not null default 0,
  active boolean not null default true,
  constraint shop_items_one_price check ((coins is null) <> (euro_cents is null)),
  constraint shop_items_set_contents check ((kind = 'set') = (contents is not null))
);

alter table public.shop_items enable row level security;
revoke all on public.shop_items from anon, authenticated;

-- The designs: four for coins, six for real money, each for six kinds of item; a set of each.
insert into public.shop_items (id, kind, design, coins, euro_cents, contents, sort)
select k.kind || ':' || d.design, k.kind, d.design,
  case when d.premium then null else k.coins end,
  case when d.premium then k.cents else null end,
  null, d.sort * 10 + k.sort
from (values
  ('emeraldFelt', false, 1), ('arcticBlue', false, 2), ('sunsetCoral', false, 3), ('walnutPlus', false, 4),
  ('kosovoDiamond', true, 5), ('eagleDiamond', true, 6), ('obsidianElite', true, 7),
  ('royalGoldLuxe', true, 8), ('emeraldRoyal', true, 9), ('infernoOnyx', true, 10)
) as d(design, premium, sort)
cross join (values
  ('cards', 4000, 299, 1), ('tiles', 4000, 299, 2), ('table', 5000, 299, 3),
  ('rack', 3000, 199, 4), ('frame', 3000, 199, 5), ('chat', 2000, 149, 6)
) as k(kind, coins, cents, sort)
on conflict (id) do nothing;

insert into public.shop_items (id, kind, design, coins, euro_cents, contents, sort)
select 'set:' || d.design, 'set', d.design,
  case when d.premium then null else 16000 end,
  case when d.premium then 999 else null end,
  array['cards', 'tiles', 'table', 'rack', 'frame', 'chat']::text[],
  d.sort * 10
from (values
  ('emeraldFelt', false, 1), ('arcticBlue', false, 2), ('sunsetCoral', false, 3), ('walnutPlus', false, 4),
  ('kosovoDiamond', true, 5), ('eagleDiamond', true, 6), ('obsidianElite', true, 7),
  ('royalGoldLuxe', true, 8), ('emeraldRoyal', true, 9), ('infernoOnyx', true, 10)
) as d(design, premium, sort)
on conflict (id) do nothing;

-- a set's contents are item ids
update public.shop_items s set contents = array(select c || ':' || s.design from unnest(s.contents) c)
where s.kind = 'set' and s.contents[1] not like '%:%';

insert into public.shop_items (id, kind, design, coins, euro_cents, contents, sort)
values ('set:allPremium', 'set', 'allPremium', null, 3999,
  array(select id from public.shop_items where kind <> 'set' and euro_cents is not null order by sort), 1000)
on conflict (id) do nothing;

-- The ten avatars, for coins only.
insert into public.shop_items (id, kind, design, coins, euro_cents, contents, sort)
select 'avatar:' || a.design, 'avatar', a.design, 1500, null, null, a.sort
from (values
  ('tileMaster', 1), ('cardExpert', 2), ('aceStrategist', 3), ('jokerSmile', 4), ('queenOfHearts', 5),
  ('kingOfSpades', 6), ('blueTileGuardian', 7), ('yellowTileThinker', 8), ('redTileChallenger', 9),
  ('blackTileTactician', 10)
) as a(design, sort)
on conflict (id) do nothing;

-- ---------- what players have ----------

create table if not exists public.wallets (
  player uuid primary key references public.profiles (id) on delete cascade,
  coins bigint not null default 0 check (coins >= 0),
  daily_streak integer not null default 0,
  daily_last date
);

create table if not exists public.coin_ledger (
  id bigint generated always as identity primary key,
  player uuid not null references public.profiles (id) on delete cascade,
  amount integer not null,
  reason text not null,
  created_at timestamptz not null default now()
);
create index if not exists coin_ledger_player_day on public.coin_ledger (player, created_at);

create table if not exists public.owned_items (
  player uuid not null references public.profiles (id) on delete cascade,
  item text not null references public.shop_items (id),
  source text not null,
  created_at timestamptz not null default now(),
  primary key (player, item)
);

-- What each player uses: a design per kind ('classic' when nothing is chosen).
create table if not exists public.loadouts (
  player uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('cards', 'tiles', 'table', 'rack', 'frame', 'chat', 'avatar')),
  design text not null,
  primary key (player, kind)
);

create table if not exists public.game_stats (
  player uuid not null references public.profiles (id) on delete cascade,
  game text not null check (game in ('gur', 'pishpirik')),
  played integer not null default 0,
  won integer not null default 0,
  streak integer not null default 0,
  best_streak integer not null default 0,
  -- counters of the game: Gur closes, doubles, sevenPairs, mosaics, indicator;
  -- Pishpirik pishpiriks, jackPishpiriks, majorities, bestInGame
  counts jsonb not null default '{}'::jsonb,
  primary key (player, game)
);

create table if not exists public.achievements (
  player uuid not null references public.profiles (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  primary key (player, id)
);

-- #owner: the two owners, by their player ids.
create table if not exists public.staff (
  player uuid primary key references public.profiles (id) on delete cascade,
  tag text not null default 'owner'
);
insert into public.staff (player)
select id from public.profiles where public_id in ('63589976', '94314174')
on conflict (player) do nothing;

alter table public.wallets enable row level security;
alter table public.coin_ledger enable row level security;
alter table public.owned_items enable row level security;
alter table public.loadouts enable row level security;
alter table public.game_stats enable row level security;
alter table public.achievements enable row level security;
alter table public.staff enable row level security;
revoke all on public.wallets, public.coin_ledger, public.owned_items, public.loadouts, public.game_stats,
  public.achievements, public.staff from anon, authenticated;

-- ---------- rules, in one place ----------

-- The coins a game may pay a player in a day (bonuses for titles and achievements come on top).
create or replace function public.game_coins_per_day() returns integer language sql immutable as $$ select 400 $$;

-- Titles by games won: Gur wins, Pishpirik wins (shorter ladder: its games are longer), coins.
create or replace function public.title_ladder()
returns table (title text, rank integer, gur integer, pishpirik integer, reward integer)
language sql immutable as $$
  values ('beginner', 0, 0, 0, 0), ('amateur', 1, 10, 7, 200), ('skilled', 2, 30, 20, 400),
    ('pro', 3, 75, 50, 750), ('expert', 4, 150, 100, 1500), ('master', 5, 300, 200, 3000),
    ('legend', 6, 600, 400, 6000)
$$;

create or replace function public.title_for(game text, won integer) returns text
language sql immutable set search_path = '' as $$
  select t.title from public.title_ladder() t
  where won >= case when game = 'gur' then t.gur else t.pishpirik end
  order by t.rank desc limit 1
$$;

-- Adds (or takes) coins and notes why. Never below zero: false when there are not enough.
create or replace function public.move_coins(who uuid, amount integer, why text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if amount = 0 then return true; end if;
  insert into public.wallets (player) values (who) on conflict (player) do nothing;
  update public.wallets set coins = coins + amount where player = who and coins + amount >= 0;
  if not found then return false; end if;
  insert into public.coin_ledger (player, amount, reason) values (who, amount, why);
  return true;
end;
$$;
revoke all on function public.move_coins(uuid, integer, text) from public, anon, authenticated;

create or replace function public.is_owner(who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.player = who)
$$;
revoke all on function public.is_owner(uuid) from public, anon, authenticated;

create or replace function public.owns(who uuid, item text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_owner(who) or exists (select 1 from public.owned_items o where o.player = who and o.item = owns.item)
$$;
revoke all on function public.owns(uuid, text) from public, anon, authenticated;

-- ---------- for the app ----------

-- The catalogue, for everyone (guests can look).
create or replace function public.shop_catalogue()
returns table (id text, kind text, design text, coins integer, euro_cents integer, contents text[], sort integer)
language sql stable security definer set search_path = '' as $$
  select i.id, i.kind, i.design, i.coins, i.euro_cents, i.contents, i.sort
  from public.shop_items i where i.active order by i.sort
$$;
revoke all on function public.shop_catalogue() from public;
grant execute on function public.shop_catalogue() to anon, authenticated;

-- Your coins, what you own, what you use, and whether today's bonus is waiting.
create or replace function public.my_shop() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  w public.wallets;
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into w from public.wallets where player = me;
  return jsonb_build_object(
    'coins', coalesce(w.coins, 0),
    'owner', public.is_owner(me),
    'owned', case when public.is_owner(me)
      then coalesce((select jsonb_agg(i.id order by i.sort) from public.shop_items i where i.kind <> 'set'), '[]'::jsonb)
      else coalesce((select jsonb_agg(o.item order by o.created_at) from public.owned_items o where o.player = me), '[]'::jsonb) end,
    'loadout', coalesce((select jsonb_object_agg(l.kind, l.design) from public.loadouts l where l.player = me), '{}'::jsonb),
    'dailyStreak', coalesce(w.daily_streak, 0),
    'dailyWaiting', w.daily_last is distinct from current_date,
    -- the day of the streak today's bonus would be, and its coins (as claim_daily pays them)
    'dailyDay', case when w.daily_last = current_date - 1 then w.daily_streak % 7 + 1 else 1 end,
    'dailyNext', (array[10, 15, 20, 25, 30, 40, 50])[
      case when w.daily_last = current_date - 1 then w.daily_streak % 7 + 1 else 1 end]
  );
end;
$$;
revoke all on function public.my_shop() from public, anon;
grant execute on function public.my_shop() to authenticated;

-- Buys an item (or a set) with coins. Answers 'ok', 'owned', 'notEnough', 'notForCoins' or 'unknown'.
create or replace function public.buy_with_coins(item_id text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  it public.shop_items;
  wanted text[];
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into it from public.shop_items where id = item_id and active;
  if not found then return 'unknown'; end if;
  if it.coins is null then return 'notForCoins'; end if;
  wanted := case when it.kind = 'set' then it.contents else array[it.id] end;
  if public.is_owner(me) or not exists (
    select 1 from unnest(wanted) w where not exists (select 1 from public.owned_items o where o.player = me and o.item = w)
  ) then return 'owned'; end if;
  if not public.move_coins(me, -it.coins, 'buy:' || it.id) then return 'notEnough'; end if;
  insert into public.owned_items (player, item, source)
  select me, w, 'coins' from unnest(wanted) w on conflict do nothing;
  return 'ok';
end;
$$;
revoke all on function public.buy_with_coins(text) from public, anon;
grant execute on function public.buy_with_coins(text) to authenticated;

-- Uses a design for one kind of item ('classic' always; anything else only if you own it).
create or replace function public.use_item(kind text, design text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if kind not in ('cards', 'tiles', 'table', 'rack', 'frame', 'chat', 'avatar') then return false; end if;
  if design <> 'classic' and not public.owns(me, kind || ':' || design) then return false; end if;
  insert into public.loadouts as l (player, kind, design) values (me, use_item.kind, use_item.design)
  on conflict on constraint loadouts_pkey do update set design = excluded.design;
  return true;
end;
$$;
revoke all on function public.use_item(text, text) from public, anon;
grant execute on function public.use_item(text, text) to authenticated;

-- Today's bonus: 10, 15, 20, 25, 30, 40, 50 coins on days 1 to 7 of a streak, then round again.
-- Answers the coins added (0 when already taken today).
create or replace function public.claim_daily() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  w public.wallets;
  day integer;
  bonus integer;
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  insert into public.wallets (player) values (me) on conflict (player) do nothing;
  select * into w from public.wallets where player = me for update;
  if w.daily_last = current_date then return 0; end if;
  day := case when w.daily_last = current_date - 1 then w.daily_streak % 7 + 1 else 1 end;
  bonus := (array[10, 15, 20, 25, 30, 40, 50])[day];
  update public.wallets set daily_streak = day, daily_last = current_date where player = me;
  perform public.move_coins(me, bonus, 'daily');
  return bonus;
end;
$$;
revoke all on function public.claim_daily() from public, anon;
grant execute on function public.claim_daily() to authenticated;

-- A game against bots played to the end: 5 coins, at most 5 a day. Answers the coins added.
create or replace function public.claim_practice() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if (select count(*) from public.coin_ledger l
      where l.player = me and l.reason = 'practice' and l.created_at >= current_date) >= 5 then
    return 0;
  end if;
  perform public.move_coins(me, 5, 'practice');
  return 5;
end;
$$;
revoke all on function public.claim_practice() from public, anon;
grant execute on function public.claim_practice() to authenticated;

-- What anyone may see of a player (at the table, in a profile): name, picture, #owner, what they
-- use, titles, stats and achievements of both games. By their eight-digit id.
create or replace function public.player_card(player_public_id text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'username', p.username,
    'publicId', p.public_id,
    'avatarUrl', p.avatar_url,
    'owner', public.is_owner(p.id),
    'loadout', coalesce((select jsonb_object_agg(l.kind, l.design) from public.loadouts l where l.player = p.id), '{}'::jsonb),
    'games', jsonb_build_object(
      'gur', (select jsonb_build_object('played', coalesce(s.played, 0), 'won', coalesce(s.won, 0),
                'bestStreak', coalesce(s.best_streak, 0), 'counts', coalesce(s.counts, '{}'::jsonb),
                'title', public.title_for('gur', coalesce(s.won, 0)))
              from (select 1) one left join public.game_stats s on s.player = p.id and s.game = 'gur'),
      'pishpirik', (select jsonb_build_object('played', coalesce(s.played, 0), 'won', coalesce(s.won, 0),
                'bestStreak', coalesce(s.best_streak, 0), 'counts', coalesce(s.counts, '{}'::jsonb),
                'title', public.title_for('pishpirik', coalesce(s.won, 0)))
              from (select 1) one left join public.game_stats s on s.player = p.id and s.game = 'pishpirik')),
    'achievements', coalesce((select jsonb_agg(a.id order by a.created_at) from public.achievements a where a.player = p.id), '[]'::jsonb)
  )
  from public.profiles p where p.public_id = player_public_id
$$;
revoke all on function public.player_card(text) from public;
grant execute on function public.player_card(text) to anon, authenticated;

-- ---------- for the game server ----------

-- Achievements: id, game, coins, and when they are earned (from the stats after a game).
create or replace function public.achievement_list()
returns table (id text, game text, reward integer)
language sql immutable as $$
  values
    ('gur:firstClose', 'gur', 100), ('gur:double', 'gur', 150), ('gur:doubles25', 'gur', 1000),
    ('gur:sevenPairs', 'gur', 300), ('gur:mosaic', 'gur', 1000), ('gur:indicator', 'gur', 500),
    ('gur:streak5', 'gur', 500), ('gur:regular', 'gur', 100), ('gur:veteran', 'gur', 500), ('gur:pillar', 'gur', 2000),
    ('pishpirik:first', 'pishpirik', 100), ('pishpirik:jack', 'pishpirik', 300), ('pishpirik:five', 'pishpirik', 500),
    ('pishpirik:streak5', 'pishpirik', 500), ('pishpirik:regular', 'pishpirik', 100),
    ('pishpirik:veteran', 'pishpirik', 500), ('pishpirik:pillar', 'pishpirik', 2000)
$$;

/**
 * What a game the game server ran means for one signed-in player:
 *   {"player": "<uuid>", "game": "gur" | "pishpirik", "coins": <for this game, before the daily cap>,
 *    "played": 0 | 1, "won": true | false | null (null: no win or loss to count, as when the other
 *    player left), "counts": {"closes": 1, ...} (added up; "bestInGame" is a highest, not a sum)}
 * Pays the coins up to the day's cap, a first win of the day (+50), titles and achievements
 * reached. Answers {"coins": <all added>, "title": <a new title or null>, "achievements": [...]}.
 * Only the game server calls this (the project's secret key).
 */
create or replace function public.record_game(report jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (report ->> 'player')::uuid;
  r_game text := report ->> 'game';
  r_won boolean := (report ->> 'won')::boolean;
  r_played integer := coalesce((report ->> 'played')::integer, 0);
  asked integer := greatest(coalesce((report ->> 'coins')::integer, 0), 0);
  today integer;
  pay integer;
  added integer := 0;
  before public.game_stats;
  after public.game_stats;
  r_counts jsonb;
  key text;
  title_before text;
  title_after text;
  reward integer;
  new_achievements text[] := array[]::text[];
  a record;
begin
  if r_game not in ('gur', 'pishpirik') or not exists (select 1 from public.profiles where id = who) then
    return jsonb_build_object('coins', 0, 'title', null, 'achievements', '[]'::jsonb);
  end if;

  -- the game's coins, up to the day's cap
  select coalesce(sum(l.amount), 0) into today from public.coin_ledger l
  where l.player = who and l.reason = 'game' and l.created_at >= current_date;
  pay := least(asked, greatest(public.game_coins_per_day() - today, 0));
  if pay > 0 then perform public.move_coins(who, pay, 'game'); added := added + pay; end if;

  -- the first win of the day
  if r_won is true and not exists (select 1 from public.coin_ledger l
      where l.player = who and l.reason = 'firstWin' and l.created_at >= current_date) then
    perform public.move_coins(who, 50, 'firstWin');
    added := added + 50;
  end if;

  -- the stats
  insert into public.game_stats (player, game) values (who, r_game) on conflict do nothing;
  select * into before from public.game_stats s where s.player = who and s.game = r_game for update;
  r_counts := before.counts;
  for key in select jsonb_object_keys(coalesce(report -> 'counts', '{}'::jsonb)) loop
    if key = 'bestInGame' then
      r_counts := r_counts || jsonb_build_object(key, greatest(coalesce((r_counts ->> key)::integer, 0), ((report -> 'counts') ->> key)::integer));
    else
      r_counts := r_counts || jsonb_build_object(key, coalesce((r_counts ->> key)::integer, 0) + ((report -> 'counts') ->> key)::integer);
    end if;
  end loop;
  update public.game_stats s set
    played = s.played + r_played,
    won = s.won + case when r_won is true then 1 else 0 end,
    streak = case when r_won is true then s.streak + 1 when r_won is false then 0 else s.streak end,
    best_streak = greatest(s.best_streak, case when r_won is true then s.streak + 1 else 0 end),
    counts = r_counts
  where s.player = who and s.game = r_game
  returning * into after;

  -- a new title pays its reward
  title_before := public.title_for(r_game, before.won);
  title_after := public.title_for(r_game, after.won);
  if title_after <> title_before then
    select t.reward into reward from public.title_ladder() t where t.title = title_after;
    perform public.move_coins(who, reward, 'title:' || r_game || ':' || title_after);
    added := added + reward;
  end if;

  -- achievements reached
  for a in
    select l.id, l.reward from public.achievement_list() l
    where l.game = r_game
      and not exists (select 1 from public.achievements x where x.player = who and x.id = l.id)
      and case l.id
        when 'gur:firstClose' then coalesce((after.counts ->> 'closes')::integer, 0) >= 1
        when 'gur:double' then coalesce((after.counts ->> 'doubles')::integer, 0) >= 1
        when 'gur:doubles25' then coalesce((after.counts ->> 'doubles')::integer, 0) >= 25
        when 'gur:sevenPairs' then coalesce((after.counts ->> 'sevenPairs')::integer, 0) >= 1
        when 'gur:mosaic' then coalesce((after.counts ->> 'mosaics')::integer, 0) >= 1
        when 'gur:indicator' then coalesce((after.counts ->> 'indicator')::integer, 0) >= 1
        when 'pishpirik:first' then coalesce((after.counts ->> 'pishpiriks')::integer, 0) >= 1
        when 'pishpirik:jack' then coalesce((after.counts ->> 'jackPishpiriks')::integer, 0) >= 1
        when 'pishpirik:five' then coalesce((after.counts ->> 'bestInGame')::integer, 0) >= 5
        else case split_part(l.id, ':', 2)
          when 'streak5' then after.best_streak >= 5
          when 'regular' then after.played >= 50
          when 'veteran' then after.played >= 250
          when 'pillar' then after.played >= 1000
          else false end
      end
  loop
    insert into public.achievements (player, id) values (who, a.id);
    perform public.move_coins(who, a.reward, 'achievement:' || a.id);
    added := added + a.reward;
    new_achievements := new_achievements || a.id;
  end loop;

  return jsonb_build_object(
    'coins', added,
    'title', case when title_after <> title_before then title_after else null end,
    'achievements', to_jsonb(new_achievements)
  );
end;
$$;
revoke all on function public.record_game(jsonb) from public, anon, authenticated;
grant execute on function public.record_game(jsonb) to service_role;
