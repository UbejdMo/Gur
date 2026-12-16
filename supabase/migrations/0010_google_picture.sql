-- A player's picture is the one from their Google account, and nothing else.
--
-- Until now a signed-in player could change their own avatar_url through the database's API, to
-- any address: any picture at all, seen by everyone at the tables. The app never did that, but
-- anybody with their own sign-in could. Now only the database sets it, from what Google says about
-- the account: on the first sign-in (new_profile, 0001_profiles.sql) and whenever Google's picture
-- changes (each sign-in brings Google's account data again). The other pictures a player can show
-- are the shop's avatars.
--
-- Safe to run again.

revoke update (avatar_url) on public.profiles from authenticated;

-- Google's picture changed: so does the player's.
create or replace function public.sync_google_picture()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  google text := coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture');
begin
  update public.profiles set avatar_url = google where id = new.id and avatar_url is distinct from google;
  return new;
end;
$$;

revoke all on function public.sync_google_picture() from public, anon, authenticated;

drop trigger if exists on_auth_user_picture on auth.users;
create trigger on_auth_user_picture
  after update of raw_user_meta_data on auth.users
  for each row
  when (old.raw_user_meta_data is distinct from new.raw_user_meta_data)
  execute function public.sync_google_picture();

-- Any picture set by hand before this: back to the Google one.
update public.profiles p
set avatar_url = coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture')
from auth.users u
where u.id = p.id
  and p.avatar_url is distinct from coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture');
