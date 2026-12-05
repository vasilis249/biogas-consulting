-- ============================================================================
--  Minimal stand-ins for what Supabase provides, so the schema can be tested
--  on plain PostgreSQL ≥ 15. Run BEFORE db/schema.sql.
--  auth.uid() reads the session setting app.current_user_id (Supabase reads
--  it from the JWT). Default privileges mirror Supabase: anon/authenticated get
--  ALL on new tables, sequences and functions — so the schema's own REVOKEs
--  are exercised for real.
-- ============================================================================
create schema if not exists auth;
create table if not exists auth.users (
  id                 uuid primary key default gen_random_uuid(),
  email              text,
  raw_user_meta_data jsonb default '{}'::jsonb
);
alter table auth.users add column if not exists email_confirmed_at timestamptz;
-- second factors (Supabase: auth.mfa_factors, status 'unverified' | 'verified') and the JWT claims
-- (Supabase reads request.jwt.claims; here the session setting app.current_jwt, e.g. '{"aal":"aal2"}')
create table if not exists auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null, status text not null default 'unverified');
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('app.current_jwt', true), '')::jsonb, '{}'::jsonb);
$$;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('app.current_user_id', true), '')::uuid;
$$;

do $$ begin create role anon nologin;                   exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin;          exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema auth   to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant execute on function auth.jwt() to anon, authenticated, service_role;
grant select on auth.mfa_factors to service_role;

alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
