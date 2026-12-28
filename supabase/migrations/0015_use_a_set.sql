-- Gurik: a whole set is put to use at once.
--
-- The app used a set's six pieces one after another. A player who closed the game in between, or
-- lost the connection, was left with half of the new design and half of the old one. Now it is one
-- change: all of it, or none.
--
-- Older apps go on using one piece at a time (use_item, 0009_shop.sql).
-- Applied by the Deploy workflow after a merge; never change this file afterwards (write a new one).

-- Uses a design for cards, tiles, table, rack, frame and chat bubble ('classic' always; anything
-- else only if you own all of it). The avatar is no part of a set and stays.
create or replace function public.use_set(design text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  pieces constant text[] := array['cards', 'tiles', 'table', 'rack', 'frame', 'chat'];
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if use_set.design is null then return false; end if;
  if use_set.design <> 'classic' and exists (
    select 1 from unnest(pieces) piece where not public.owns(me, piece || ':' || use_set.design)
  ) then return false; end if;
  insert into public.loadouts as l (player, kind, design)
  select me, piece, use_set.design from unnest(pieces) piece
  on conflict on constraint loadouts_pkey do update set design = excluded.design;
  return true;
end;
$$;
revoke all on function public.use_set(text) from public, anon;
grant execute on function public.use_set(text) to authenticated;
