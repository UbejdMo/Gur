-- The designs a signed-in player chose for Gur's tiles and Pishpirik's cards, so the choice
-- follows them to every device they sign in on.
--
-- Private: only the player reads their own row (`my_designs`) and only they change it
-- (`set_design`). The table itself is closed. Deleting the account deletes the row.
-- Every design is free for now; when designs can be bought, what a player owns goes in a
-- table of its own, and `set_design` will check it.

create table if not exists public.player_designs (
  id uuid primary key references auth.users (id) on delete cascade,
  gur text not null default 'classic',
  pishpirik text not null default 'classic',
  updated_at timestamptz not null default now(),
  constraint player_designs_gur check (gur in ('classic', 'obsidian', 'kosovo', 'eagle', 'blackGold', 'royalGold')),
  constraint player_designs_pishpirik check (
    pishpirik in ('classic', 'obsidian', 'kosovo', 'eagle', 'blackGold', 'royalGold')
  )
);

alter table public.player_designs enable row level security;
revoke all on public.player_designs from anon, authenticated;

-- Your two designs; no row (nothing chosen yet) when you never chose one.
create or replace function public.my_designs()
returns table (gur text, pishpirik text)
language sql
stable
security definer
set search_path = ''
as $$
  select d.gur, d.pishpirik from public.player_designs d where d.id = auth.uid();
$$;

revoke all on function public.my_designs() from public, anon;
grant execute on function public.my_designs() to authenticated;

-- Chooses your design for one game ('gur' or 'pishpirik'). Returns false for a game or a design
-- that does not exist.
create or replace function public.set_design(game text, design text)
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
  if game not in ('gur', 'pishpirik')
    or design is null
    or design not in ('classic', 'obsidian', 'kosovo', 'eagle', 'blackGold', 'royalGold') then
    return false;
  end if;
  insert into public.player_designs (id) values (me) on conflict (id) do nothing;
  if game = 'gur' then
    update public.player_designs set gur = design, updated_at = now() where id = me;
  else
    update public.player_designs set pishpirik = design, updated_at = now() where id = me;
  end if;
  return true;
end;
$$;

revoke all on function public.set_design(text, text) from public, anon;
grant execute on function public.set_design(text, text) to authenticated;
