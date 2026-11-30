-- ============================================================================
--  BioGas — database tests for migration 0014: the digesters of a plant
--  (units.digesters → digester_m3 = total). FRESH database, after 7–13.
-- ============================================================================
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;
\o /dev/null

\set A    'a0000000-0000-0000-0000-00000000000a'
\set AADM 'a1000000-0000-0000-0000-000000000001'
\set U3   'aa000000-0000-0000-0000-000000000003'

reset role;
create or replace function public._t_assert(c boolean, msg text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FAIL: %', msg; end if; end $$;
create or replace function public._t_as(u uuid) returns void language sql as $$
  select set_config('app.current_user_id', u::text, false); $$;
create or replace function public._t_state(stmt text) returns text language plpgsql as $$
begin execute stmt; return '';
exception when others then return sqlstate; end $$;

\echo '[P14.1] digesters list keeps digester_m3 = total; OLR uses it'
select public._t_assert((select digesters = '[]'::jsonb from public.units where id = :'U3'), 'default: empty list');
set role authenticated;
select public._t_as(:'AADM');
update public.units set digesters = '[{"name":"Χ1","volume_m3":3000},{"name":"Χ2","volume_m3":3000},{"name":"Χ3","volume_m3":2500}]' where id = :'U3';
select public._t_assert((select digester_m3 = 8500 from public.units where id = :'U3'), 'digester_m3 = 3000 + 3000 + 2500');
update public.units set digester_m3 = 1 where id = :'U3';
select public._t_assert((select digester_m3 = 8500 from public.units where id = :'U3'), 'total cannot drift from the list');
select public._t_assert(public._t_state(format($q$update public.units set digesters = '[{"name":"Χ1","volume_m3":-5}]' where id = %L$q$, :'U3')) = '23514', 'negative volume rejected');
select public._t_assert(public._t_state(format($q$update public.units set digesters = '[{"volume_m3":100}]' where id = %L$q$, :'U3')) = '23514', 'name required');
select public._t_assert(public._t_state(format($q$update public.units set digesters = '{"a":1}' where id = %L$q$, :'U3')) = '23514', 'must be an array');
update public.units set digesters = '[]' where id = :'U3';
update public.units set digester_m3 = 2500 where id = :'U3';
select public._t_assert((select digester_m3 = 2500 from public.units where id = :'U3'), 'empty list: digester_m3 edited directly, as before');
reset role;

\o
\echo 'ALL PHASE 14 DATABASE TESTS PASSED'
