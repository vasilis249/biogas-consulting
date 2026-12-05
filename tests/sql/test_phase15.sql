-- ============================================================================
--  BioGas — database tests for migration 0015: a user stays inside their own
--  client (profile guard) and invitations wait for a confirmed e-mail.
--  FRESH database, after the phase 7–14 tests (same tenants and users).
-- ============================================================================
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;
\o /dev/null

\set A    'a0000000-0000-0000-0000-00000000000a'
\set B    'b0000000-0000-0000-0000-00000000000b'
\set AADM 'a1000000-0000-0000-0000-000000000001'
\set AOP  'a2000000-0000-0000-0000-000000000002'
\set AVW  'a3000000-0000-0000-0000-000000000003'
\set BADM 'b1000000-0000-0000-0000-000000000001'
\set PADM 'f0000000-0000-0000-0000-00000000000f'
\set N1   'c1000000-0000-0000-0000-000000000001'
\set N2   'c2000000-0000-0000-0000-000000000002'
\set N3   'c3000000-0000-0000-0000-000000000003'

reset role;
select set_config('app.current_user_id', '', false);
create or replace function public._t_assert(c boolean, msg text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FAIL: %', msg; end if; end $$;
create or replace function public._t_as(u uuid) returns void language sql as $$
  select set_config('app.current_user_id', u::text, false); $$;
create or replace function public._t_state(stmt text) returns text language plpgsql as $$
begin execute stmt; return '';
exception when others then return sqlstate; end $$;

\echo '[P15.1] a user cannot move to another client or raise their own rights'
set role authenticated;
select public._t_as(:'AOP');
select public._t_assert(public._t_state(format('update public.profiles set is_platform_admin = true where id = %L', :'AOP')) = '42501', 'operator → platform admin refused');
select public._t_assert(public._t_state(format('update public.profiles set tenant_id = %L where id = %L', :'B', :'AOP')) <> '', 'operator → other client refused');
select public._t_assert(public._t_state(format('update public.profiles set role = ''admin'' where id = %L', :'AOP')) = '42501', 'operator → own role admin refused');
select public._t_assert(public._t_state(format('update public.profiles set email = ''x@b.gr'' where id = %L', :'AOP')) = '42501', 'own e-mail cannot be rewritten');
select public._t_assert(public._t_state(format('update public.profiles set last_seen = now(), full_name = ''Χειριστής Α'' where id = %L', :'AOP')) = '', 'presence and own name still update');
select public._t_assert(public._t_state(format('insert into public.profiles (id, tenant_id, is_platform_admin) values (%L, %L, true)', :'N1', :'B')) <> '', 'cannot insert a privileged profile');
reset role;
select public._t_assert((select tenant_id = :'A' and role = 'operator' and not is_platform_admin from public.profiles where id = :'AOP'), 'operator unchanged');

\echo '[P15.2] a client administrator manages roles inside the client only'
set role authenticated;
select public._t_as(:'AADM');
select public._t_assert(public._t_state(format('update public.profiles set role = ''operator'' where id = %L', :'AVW')) = '', 'admin changes a colleague''s role');
select public._t_assert(public._t_state(format('update public.profiles set is_platform_admin = true where id = %L', :'AVW')) = '42501', 'admin cannot grant platform rights');
select public._t_assert(public._t_state(format('update public.profiles set tenant_id = %L where id = %L', :'B', :'AVW')) <> '', 'admin cannot move a colleague to another client');
select public._t_assert(public._t_state(format('update public.profiles set tenant_id = null where id = %L', :'AVW')) = '42501', 'admin cannot detach a colleague (platform admin does that)');
select public._t_assert(public._t_state(format('update public.profiles set role = ''viewer'' where id = %L', :'AADM')) = '42501', 'admin cannot change their own role');
select public._t_assert((select count(*) from public.profiles where tenant_id = :'B') = 0, 'admin of A sees no profile of B');
reset role;
select public._t_assert((select role = 'operator' and tenant_id = :'A' from public.profiles where id = :'AVW'), 'only the role changed');
update public.profiles set role = 'viewer' where id = :'AVW';

\echo '[P15.3] the platform administrator still assigns users'
set role authenticated;
select public._t_as(:'PADM');
select public._t_assert(public._t_state(format('update public.profiles set tenant_id = %L, role = ''viewer'' where id = %L', :'B', :'AVW')) = '', 'platform admin moves a user');
select public._t_assert(public._t_state(format('update public.profiles set tenant_id = %L where id = %L', :'A', :'AVW')) = '', 'and back');
reset role;
select public._t_assert((select tenant_id = :'A' from public.profiles where id = :'AVW'), 'platform admin change applied');

\echo '[P15.4] invitations wait for a confirmed e-mail'
select set_config('app.current_user_id', '', false);
insert into public.invitations (tenant_id, email, role) values (:'A', 'new.op@a.gr', 'operator'), (:'B', 'boss@b.gr', 'admin');
insert into auth.users (id, email) values (:'N1', 'New.Op@a.gr');                         -- sign-up, not confirmed
select public._t_assert((select tenant_id is null and role = 'viewer' from public.profiles where id = :'N1'), 'unconfirmed sign-up gets no client');
select public._t_assert((select accepted_at is null from public.invitations where email = 'new.op@a.gr'), 'invitation still pending');
update auth.users set email_confirmed_at = now() where id = :'N1';                         -- the link in the e-mail
select public._t_assert((select tenant_id = :'A' and role = 'operator' from public.profiles where id = :'N1'), 'confirmation assigns the invited client and role');
select public._t_assert((select accepted_at is not null from public.invitations where email = 'new.op@a.gr'), 'invitation consumed');
insert into auth.users (id, email, email_confirmed_at) values (:'N2', 'boss@b.gr', now()); -- created confirmed (dashboard «Auto Confirm»)
select public._t_assert((select tenant_id = :'B' and role = 'admin' from public.profiles where id = :'N2'), 'an account created confirmed is assigned at once');
insert into auth.users (id, email, email_confirmed_at) values (:'N3', 'nobody@x.gr', now());
select public._t_assert((select tenant_id is null and role = 'viewer' from public.profiles where id = :'N3'), 'no invitation → no client');
select public._t_assert(not has_function_privilege('authenticated', 'public.apply_invitation(uuid, text)', 'execute'), 'apply_invitation is not callable from the API');
select public._t_assert(not has_function_privilege('anon', 'public.apply_invitation(uuid, text)', 'execute'), 'nor by anon');

\o
\echo 'ALL PHASE 15 DATABASE TESTS PASSED'
