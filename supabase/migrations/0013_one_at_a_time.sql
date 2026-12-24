-- Gurik: coins move one at a time for a player.
--
-- Two requests at the same moment (a tap sent twice over a slow line, two devices, or somebody
-- trying) each looked before the other had finished: an item could be paid for twice, and more
-- than five games against bots a day could pay. Both functions now take the player's wallet first
-- and wait their turn for it, as claim_daily (0009_shop.sql) and claim_mission (0012_missions.sql)
-- already do. Nothing else about them changes, so the live app works with it as before.
--
-- Applied by the Deploy workflow after a merge; never change this file afterwards (write a new one).

-- Takes a player's wallet (made if there is none yet) until the request is finished.
create or replace function public.take_wallet(who uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.wallets (player) values (who) on conflict (player) do nothing;
  perform 1 from public.wallets w where w.player = who for update;
end;
$$;

revoke all on function public.take_wallet(uuid) from public, anon, authenticated;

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
  -- one purchase at a time: the second of two sees what the first one bought
  perform public.take_wallet(me);
  if public.is_owner(me) or not exists (
    select 1 from unnest(wanted) w where not exists (select 1 from public.owned_items o where o.player = me and o.item = w)
  ) then return 'owned'; end if;
  if not public.move_coins(me, -it.coins, 'buy:' || it.id) then return 'notEnough'; end if;
  insert into public.owned_items (player, item, source)
  select me, w, 'coins' from unnest(wanted) w on conflict do nothing;
  return 'ok';
end;
$$;

create or replace function public.claim_practice() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  -- one claim at a time: the day's five are counted before the next one looks
  perform public.take_wallet(me);
  if (select count(*) from public.coin_ledger l
      where l.player = me and l.reason = 'practice' and l.created_at >= current_date) >= 5 then
    return 0;
  end if;
  perform public.move_coins(me, 5, 'practice');
  return 5;
end;
$$;

revoke all on function public.buy_with_coins(text) from public, anon;
grant execute on function public.buy_with_coins(text) to authenticated;
revoke all on function public.claim_practice() from public, anon;
grant execute on function public.claim_practice() to authenticated;
