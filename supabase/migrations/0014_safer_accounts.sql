-- Gurik: safer accounts.
--
-- 1. Only signing in with Google makes an account. The project also answered sign-ups by email,
--    which the game never offers: anybody could make any number of accounts that way, each with
--    any name and any picture.
-- 2. A player's picture is what Google says it is. Until now it followed the account's
--    user_metadata, and every signed-in player can write that themselves (supabase.auth.updateUser):
--    any picture at all, on any server, seen by everyone at the tables.
-- 3. Nobody can read the list of all players. Each player reads their own profile only; what
--    others see of them comes from player_card, the leaderboards, the friends list and the tables.
-- 4. A name cannot be a word from the owner's list (blocked_words), pass for the game itself or
--    its owners, or mix alphabets to look like somebody else's (a Cyrillic "а" in "Аna").
--
-- The app that is live keeps working: it reads and renames only its own player's profile.
-- Applied by the Deploy workflow after a merge; never change this file afterwards (write a new one).

-- ---------- names ----------

-- Whether a name may not be used. Not callable by players: the answer comes when they try it.
create or replace function public.name_refused(name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  low text := lower(coalesce(name, ''));
  -- "Admin_77" is "admin" with something round it
  parts text[] := regexp_split_to_array(low, '[_[:digit:]]+');
begin
  if position('gurik' in low) > 0
    or parts && array['admin', 'administrator', 'administratori', 'moderator', 'moderatori', 'mod', 'support',
                      'staff', 'official', 'zyrtar', 'owner', 'system', 'bot'] then
    return true;
  end if;
  -- Latin letters together with Greek or Cyrillic ones: many of them look the same
  if name ~ '[A-Za-z\u00C0-\u024F]' and name ~ '[\u0370-\u03FF\u0400-\u052F]' then
    return true;
  end if;
  -- the owner's words: on their own, and the longer ones anywhere (a short one is part of many a good name)
  return exists (
    select 1 from public.blocked_words w
    where replace(w.word, ' ', '') = any (parts)
      or (char_length(w.word) >= 5 and position(replace(w.word, ' ', '') in replace(low, '_', '')) > 0)
  );
end;
$$;
revoke all on function public.name_refused(text) from public, anon, authenticated;

-- A new name is checked as it is saved. The app knows the refusal by its code, GK001.
create or replace function public.check_new_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.name_refused(new.username) and not public.is_owner(new.id) then
    raise exception 'That name cannot be used' using errcode = 'GK001';
  end if;
  return new;
end;
$$;
revoke all on function public.check_new_name() from public, anon, authenticated;

drop trigger if exists profiles_name_checked on public.profiles;
create trigger profiles_name_checked
  before update of username on public.profiles
  for each row
  when (old.username is distinct from new.username)
  execute function public.check_new_name();

-- ---------- the picture ----------

-- The picture of a player's Google account, or null. Supabase keeps what Google said at the last
-- sign-in in auth.identities, which players cannot change. On the very first sign-in the account is
-- written a moment before its identity: then `said` counts, what Google said just now. Either way
-- only an address on Google's own picture server is taken.
create or replace function public.google_picture(who uuid, said jsonb) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  picture text;
begin
  select coalesce(i.identity_data ->> 'avatar_url', i.identity_data ->> 'picture') into picture
  from auth.identities i
  where i.user_id = who and i.provider = 'google'
  limit 1;
  if not found then
    picture := coalesce(said ->> 'avatar_url', said ->> 'picture');
  end if;
  if char_length(picture) <= 500 and picture ~ '^https://lh[0-9]+\.googleusercontent\.com/[A-Za-z0-9_/=.-]+$' then
    return picture;
  end if;
  return null;
end;
$$;
revoke all on function public.google_picture(uuid, jsonb) from public, anon, authenticated;

-- The account's data changed: at a sign-in (then Google's picture may be a new one), or by the
-- player's own hand (then it is the same as before). While there is no identity to go by, the
-- picture stays as it is.
create or replace function public.sync_google_picture()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  google text;
begin
  if not exists (select 1 from auth.identities i where i.user_id = new.id and i.provider = 'google') then
    return new;
  end if;
  google := public.google_picture(new.id, null);
  update public.profiles set avatar_url = google where id = new.id and avatar_url is distinct from google;
  return new;
end;
$$;

-- ---------- the first sign-in ----------

-- As in 0001_profiles.sql, with the picture from google_picture and a name that may be used.
create or replace function public.new_profile(user_id uuid, meta jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
  candidate text;
  new_id text;
begin
  base := left(regexp_replace(coalesce(meta ->> 'name', meta ->> 'full_name', ''), '[^[:alnum:]_]', '', 'g'), 16);
  if char_length(base) < 3 or public.name_refused(base) then
    base := 'Player';
  end if;
  candidate := base;
  while exists (select 1 from public.profiles where lower(username) = lower(candidate)) loop
    candidate := left(base, 12) || (floor(random() * 9000) + 1000)::int::text;
  end loop;

  loop
    new_id := lpad(floor(random() * 100000000)::bigint::text, 8, '0');
    exit when not exists (select 1 from public.profiles where public_id = new_id);
  end loop;

  insert into public.profiles (id, public_id, username, avatar_url)
  values (user_id, new_id, candidate, public.google_picture(user_id, meta));
end;
$$;

-- Makes the profile at the first sign-in, and refuses an account made in any other way. How it was
-- made (raw_app_meta_data) is written by Supabase alone.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'provider', 'google') <> 'google' then
    raise exception 'An account is made by signing in with Google' using errcode = '28000';
  end if;
  perform public.new_profile(new.id, coalesce(new.raw_user_meta_data, '{}'::jsonb));
  return new;
end;
$$;

-- Pictures that did not come from Google: back to Google's.
update public.profiles p
set avatar_url = public.google_picture(p.id, null)
where p.avatar_url is distinct from public.google_picture(p.id, null);

-- ---------- who may read profiles ----------

drop policy if exists "Profiles can be read by anyone" on public.profiles;
drop policy if exists "Players read their own profile" on public.profiles;
create policy "Players read their own profile" on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
revoke select on public.profiles from anon;

-- ---------- who may call what ----------

-- Left open until now, though only the database itself uses them.
revoke all on function public.game_coins_per_day() from public, anon, authenticated;
revoke all on function public.title_ladder() from public, anon, authenticated;
revoke all on function public.title_for(text, integer) from public, anon, authenticated;
revoke all on function public.achievement_list() from public, anon, authenticated;
