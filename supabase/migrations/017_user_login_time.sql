-- =====================================================================================
-- 017_user_login_time.sql — Expose last login time to admins for the Users page
-- =====================================================================================

create or replace function admin_user_login_times()
returns table (
  user_id         uuid,
  last_sign_in_at timestamptz
)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if auth.uid() is null or not has_role(auth.uid(), 'admin'::app_role) then
    raise exception 'forbidden';
  end if;

  return query
  select u.id as user_id, u.last_sign_in_at
  from auth.users u;
end;
$$;

revoke all on function admin_user_login_times() from public, anon;
grant execute on function admin_user_login_times() to authenticated;
