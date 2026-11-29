-- Run after 001. Safe to run more than once.
-- Repairs accounts that exist in auth.users but have no profile/role row
-- (e.g. users who signed up before 001 was run), and lets the app self-heal.

create or replace function ensure_profile() returns void
language plpgsql security definer set search_path = public as $$
declare u record;
begin
  select id, email, raw_user_meta_data into u from auth.users where id = auth.uid();
  if not found then return; end if;
  insert into profiles (id, email, name)
  values (u.id, u.email, coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name'))
  on conflict (id) do nothing;
  insert into user_roles (user_id, role) values (u.id, 'customer') on conflict (user_id) do nothing;
end $$;

revoke all on function ensure_profile() from public, anon, authenticated;
grant execute on function ensure_profile() to authenticated;

-- one-time backfill for everyone who is already registered
insert into profiles (id, email, name)
select id, email, coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name') from auth.users
on conflict (id) do nothing;
insert into user_roles (user_id, role) select id, 'customer' from auth.users on conflict (user_id) do nothing;
