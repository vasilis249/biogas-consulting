-- ============================================================================
--  0016 — Security hardening (defence in depth). Idempotent.
--
--  1. Two-step login enforced by the database, not only by the screen: a user
--     who has a verified authenticator gets no client data and no platform
--     rights until the session is upgraded to aal2. Before, a stolen password
--     alone opened the REST API (the second step was asked only by the UI).
--  2. The anonymous role (no login) gets no table, sequence or function at all;
--     RLS already returned nothing, now the API refuses outright.
--  3. The audit log cannot be forged from the API: lines are written by the
--     database triggers only (as the table owner).
--  4. Every function in public runs with a fixed search_path.
--  5. Attachments: at most 25 MB, and only documents / photos — no HTML or SVG
--     (they could carry script) — when Supabase Storage is present.
-- ============================================================================

-- >>> BEGIN PHASE16 OBJECTS
-- 1. aal2 when the user has a verified second factor
create or replace function public.mfa_ok()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt()->>'aal', '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_platform_admin from public.profiles where id = auth.uid()), false) and public.mfa_ok();
$$;

create or replace function public.auth_tenant_id()
returns uuid language sql stable security definer set search_path = public as $$
  select tenant_id from public.profiles where id = auth.uid() and public.mfa_ok();
$$;

create or replace function public.auth_role()
returns public.user_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and public.mfa_ok();
$$;

-- 3. audit lines come from the triggers (owner, not subject to RLS); nobody inserts them by hand
drop policy if exists audit_insert on public.audit_log;
create policy audit_insert on public.audit_log for insert
  with check (public.is_platform_admin());

-- 4. fixed search_path for every function of ours that lacks one
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f' and p.proname !~ '^_t_'
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
       and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
  loop
    begin
      execute format('alter function %s set search_path = public', f.sig);
    exception when insufficient_privilege then
      raise notice 'search_path: % is owned by another role — left as is', f.sig;
    end;
  end loop;
end $$;

-- 2. nothing for the anonymous role (now and for objects created later)
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables    from anon;
alter default privileges in schema public revoke all on sequences from anon;
-- functions: PostgreSQL lets PUBLIC (so also anon) execute every new function. Keep exactly the
-- signed-in / service grants each function had, and drop PUBLIC and anon.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig,
           has_function_privilege('authenticated', p.oid, 'execute') or p.proname = 'mfa_ok' as auth_ok,
           has_function_privilege('service_role',  p.oid, 'execute') or p.proname = 'mfa_ok' as svc_ok
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname !~ '^_t_'
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    if f.auth_ok then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.svc_ok  then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on functions from anon;

-- 5. attachments bucket limits (Supabase only)
do $$ begin
  if to_regclass('storage.buckets') is not null then
    update storage.buckets
       set file_size_limit = 26214400,
           allowed_mime_types = array[
             'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
             'text/csv', 'text/plain',
             'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
             'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
     where id = 'attachments';
  end if;
end $$;
-- <<< END PHASE16 OBJECTS
