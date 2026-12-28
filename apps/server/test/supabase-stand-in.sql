-- The few parts of a Supabase project that the migrations lean on, for trying them out on a
-- plain Postgres: the sign-ins, the two roles a request runs as, and who is signed in.
create schema auth;
-- raw_user_meta_data: what the sign-in said about the player, and what the player may change themselves.
-- raw_app_meta_data: how the account was made ({"provider": "google"}); only Supabase writes it.
create table auth.users (id uuid primary key, raw_user_meta_data jsonb, raw_app_meta_data jsonb);
-- What Google said at the last sign-in; only Supabase writes it (just after the account, the first time).
create table auth.identities (
  id serial primary key,
  user_id uuid not null references auth.users on delete cascade,
  provider text not null,
  identity_data jsonb not null
);
-- What Supabase keeps beside a sign-in (sessions and the like) goes when the sign-in goes.
create table auth.sessions (id serial primary key, user_id uuid references auth.users on delete cascade);
create role anon;
create role authenticated;
grant usage on schema public to anon, authenticated;
-- Supabase reads the signed-in user from the request; here a setting plays that part.
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
-- The role the project's secret key runs as (the game server).
create role service_role;
grant usage on schema public to service_role;
-- As a Supabase project does unless told otherwise: whatever is made in the public schema is open to
-- everybody until the migration that makes it closes it (so a forgotten "revoke" shows in the tests).
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
