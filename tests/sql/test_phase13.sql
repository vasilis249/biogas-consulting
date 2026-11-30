-- ============================================================================
--  BioGas — database tests for migration 0013: CHP electrical efficiency per
--  plant (units.eta_el). Runs on the FRESH database after test_phase7–12.sql.
-- ============================================================================
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;
\o /dev/null

\set AADM 'a1000000-0000-0000-0000-000000000001'
\set AOP  'a2000000-0000-0000-0000-000000000002'
\set U1   'aa000000-0000-0000-0000-000000000001'

reset role;
create or replace function public._t_assert(c boolean, msg text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FAIL: %', msg; end if; end $$;
create or replace function public._t_as(u uuid) returns void language sql as $$
  select set_config('app.current_user_id', u::text, false); $$;
create or replace function public._t_state(stmt text) returns text language plpgsql as $$
begin execute stmt; return '';
exception when others then return sqlstate; end $$;

\echo '[P13.1] units.eta_el: admin sets it, limits enforced, operators cannot'
select public._t_assert((select eta_el is null from public.units where id = :'U1'), 'default: null (= indicative 40 %)');
set role authenticated;
select public._t_as(:'AADM');
update public.units set eta_el = 0.42 where id = :'U1';
select public._t_assert((select eta_el = 0.42 from public.units where id = :'U1'), 'tenant admin sets η_el 42 %');
select public._t_assert(public._t_state(format($q$update public.units set eta_el = 42 where id = %L$q$, :'U1')) = '23514', 'percent instead of fraction rejected (42)');
select public._t_assert(public._t_state(format($q$update public.units set eta_el = 0 where id = %L$q$, :'U1')) = '23514', 'zero rejected');
select public._t_as(:'AOP');
update public.units set eta_el = 0.30 where id = :'U1';
reset role;
select public._t_assert((select eta_el = 0.42 from public.units where id = :'U1'), 'operator cannot change it (admin-only plant setup)');

\o
\echo 'ALL PHASE 13 DATABASE TESTS PASSED'
