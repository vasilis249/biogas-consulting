-- ============================================================================
--  BioGas — database tests for migration 0016 (hardening): the second login
--  step enforced by RLS, nothing for anon, no forged audit lines, fixed
--  search_path. FRESH database, after the phase 7–15 tests.
-- ============================================================================
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;
\o /dev/null

\set A    'a0000000-0000-0000-0000-00000000000a'
\set AADM 'a1000000-0000-0000-0000-000000000001'
\set AOP  'a2000000-0000-0000-0000-000000000002'
\set PADM 'f0000000-0000-0000-0000-00000000000f'

reset role;
select set_config('app.current_user_id', '', false), set_config('app.current_jwt', '', false);
create or replace function public._t_assert(c boolean, msg text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FAIL: %', msg; end if; end $$;
create or replace function public._t_as(u uuid) returns void language sql as $$
  select set_config('app.current_user_id', u::text, false); $$;
create or replace function public._t_state(stmt text) returns text language plpgsql as $$
begin execute stmt; return '';
exception when others then return sqlstate; end $$;

\echo '[P16.1] a verified authenticator: no data until the session is aal2'
set role authenticated;
select public._t_as(:'AADM');
select public._t_assert((select count(*) from public.units) > 0, 'without a factor: data as before');
reset role;
insert into auth.mfa_factors (user_id, status) values (:'AADM', 'unverified');
set role authenticated;
select public._t_assert((select count(*) from public.units) > 0, 'an unverified factor changes nothing');
reset role;
update auth.mfa_factors set status = 'verified' where user_id = :'AADM';
set role authenticated;
select set_config('app.current_jwt', '{"aal":"aal1"}', false);
select public._t_assert((select count(*) from public.units) = 0, 'password only (aal1): no client data');
select public._t_assert(public.auth_tenant_id() is null and public.auth_role() is null, 'aal1: no client, no role');
select public._t_assert(public._t_state(format('update public.units set name = name where tenant_id = %L', :'A')) = '' and
                        (select count(*) from public.units) = 0, 'aal1: cannot write either');
select set_config('app.current_jwt', '{"aal":"aal2"}', false);
select public._t_assert((select count(*) from public.units) > 0 and public.auth_role() = 'admin', 'second step done (aal2): data back');
reset role;
select set_config('app.current_jwt', '', false);

\echo '[P16.2] the platform administrator: rights only at aal2 once a factor exists'
insert into auth.mfa_factors (user_id, status) values (:'PADM', 'verified');
set role authenticated;
select public._t_as(:'PADM');
select set_config('app.current_jwt', '{"aal":"aal1"}', false);
select public._t_assert(not public.is_platform_admin() and (select count(*) from public.tenants) = 0, 'aal1: no platform rights, no clients');
select set_config('app.current_jwt', '{"aal":"aal2"}', false);
select public._t_assert(public.is_platform_admin() and (select count(*) from public.tenants) >= 2, 'aal2: all clients');
reset role;
select set_config('app.current_jwt', '', false);
delete from auth.mfa_factors;

\echo '[P16.3] anon (no login) gets nothing at all'
select public._t_assert(not exists (select 1 from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'), 'no table grant for anon');
select public._t_assert(not has_table_privilege('anon', 'public.units', 'select'), 'anon cannot select units');
select public._t_assert(not has_function_privilege('anon', 'public.acknowledge_alert(uuid, text)', 'execute'), 'anon cannot call RPCs');
select public._t_assert(not has_function_privilege('anon', 'public.replace_feeding(uuid, uuid, date, jsonb)', 'execute'), 'anon cannot call replace_feeding');
select public._t_assert(has_function_privilege('authenticated', 'public.replace_feeding(uuid, uuid, date, jsonb)', 'execute'), 'signed-in users still can');
select public._t_assert(has_function_privilege('authenticated', 'public.auth_tenant_id()', 'execute'), 'RLS helpers still callable when signed in');
select public._t_assert(not has_function_privilege('authenticated', 'public.apply_invitation(uuid, text)', 'execute'), 'apply_invitation stays closed');
grant execute on function public._t_state(text) to anon;
set role anon;
select public._t_state('select count(*) from public.tenants') as anon_state \gset
reset role;
select public._t_assert(:'anon_state' = '42501', 'anon: permission denied, not just zero rows');

\echo '[P16.4] the audit log cannot be forged; triggers still write it'
set role authenticated;
select public._t_as(:'AOP');
select public._t_assert(public._t_state(format('insert into public.audit_log (tenant_id, user_id, action, entity) values (%L, %L, ''delete'', ''units'')', :'A', :'AADM')) = '42501', 'operator cannot write an audit line');
select public._t_assert(public._t_state(format('insert into public.shift_log (tenant_id, shift_date, shift, body) values (%L, current_date, ''morning'', ''παράδοση 0016'')', :'A')) = '', 'normal entry');
reset role;
select public._t_assert((select count(*) from public.audit_log where entity = 'shift_log' and user_id = :'AOP' and action = 'insert') > 0, 'the trigger logged it');

\echo '[P16.5] every function has a fixed search_path'
select public._t_assert(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prokind = 'f' and p.proname !~ '^_t_'
     and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')   -- extensions (pgcrypto) are not ours
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')), 'no mutable search_path');

\o
\echo 'ALL PHASE 16 DATABASE TESTS PASSED'
