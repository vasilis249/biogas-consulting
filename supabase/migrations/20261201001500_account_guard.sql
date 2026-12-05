-- ============================================================================
--  0015 — Accounts: a user stays inside their own client.
--
--  1. profiles: only the platform administrator may change a user's client
--     (tenant_id), platform rights (is_platform_admin) or e-mail. A client
--     administrator may change the role of the *other* users of their client;
--     nobody may change their own role. The RLS policy alone let any signed-in
--     user rewrite these columns on their own row through the REST API.
--  2. invitations: consumed only once the e-mail address is confirmed. Before,
--     a sign-up with someone else's (invited) address took the invitation at
--     once, before the address had been proven.
--
--  Direct SQL (SQL editor, migrations, the auth service itself) has no
--  auth.uid() and is not restricted. Idempotent.
-- ============================================================================

-- >>> BEGIN PHASE15 OBJECTS
create or replace function public.trg_profiles_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_platform_admin() then return new; end if;
  if tg_op = 'INSERT' then
    if new.id is distinct from auth.uid() or new.is_platform_admin or new.tenant_id is not null
       or new.role is distinct from 'viewer'::public.user_role then
      raise exception 'a new account starts without a client, as viewer' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.id is distinct from old.id or new.is_platform_admin is distinct from old.is_platform_admin
     or new.tenant_id is distinct from old.tenant_id or new.email is distinct from old.email then
    raise exception 'only the platform administrator can change a user''s client, rights or e-mail' using errcode = '42501';
  end if;
  if new.role is distinct from old.role
     and (new.id = auth.uid() or public.auth_role() is distinct from 'admin'::public.user_role) then
    raise exception 'only a client administrator can change the role of another user' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before insert or update on public.profiles
  for each row execute function public.trg_profiles_guard();

-- Give a confirmed account the latest pending invitation for its address.
create or replace function public.apply_invitation(p_user uuid, p_email text)
returns void language plpgsql security definer set search_path = public as $$
declare inv public.invitations;
begin
  select * into inv from public.invitations
   where lower(email) = lower(p_email) and accepted_at is null
   order by created_at desc limit 1;
  if inv.id is null then return; end if;
  update public.profiles set tenant_id = inv.tenant_id, role = inv.role
   where id = p_user and tenant_id is null and not is_platform_admin;
  if found then update public.invitations set accepted_at = now() where id = inv.id; end if;
end;
$$;
revoke all on function public.apply_invitation(uuid, text) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.email))
  on conflict (id) do nothing;
  if new.email_confirmed_at is not null then perform public.apply_invitation(new.id, new.email); end if;
  return new;
end;
$$;

create or replace function public.handle_user_confirmed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.apply_invitation(new.id, new.email);
  return new;
end;
$$;
revoke all on function public.handle_new_user()       from public, anon, authenticated;
revoke all on function public.handle_user_confirmed() from public, anon, authenticated;
drop trigger if exists on_auth_user_confirmed on auth.users;
create trigger on_auth_user_confirmed
  after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.handle_user_confirmed();
-- <<< END PHASE15 OBJECTS
