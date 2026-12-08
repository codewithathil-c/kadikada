-- =====================================================================================
-- Non-destructive security regression test suite for staging PostgreSQL / Supabase
-- Wraps all mutations in BEGIN ... ROLLBACK so staging data is never polluted.
-- =====================================================================================
begin;

-- 1. Verify RLS is enabled on every public table
do $$
declare missing text;
begin
  select string_agg(tablename, ', ') into missing
  from pg_tables
  where schemaname = 'public' and not rowsecurity;
  if missing is not null then
    raise exception 'Tables missing RLS: %', missing;
  end if;
end $$;

-- 2. Verify no sensitive or internal functions are executable by PUBLIC or anon
do $$
declare bad text;
begin
  select string_agg(p.proname, ', ') into bad
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in (
      'place_order', 'admin_create_order', 'admin_reject_order', 'assign_delivery',
      'admin_assign_run', 'admin_mark_paid', 'admin_refund', 'admin_retry_delivery',
      'admin_set_pickup', 'admin_settle_cash', 'admin_set_role', 'admin_set_blocked',
      'run_due_cutoffs', 'daily_report', '_check_rate_limit', '_check_rate_limit_key',
      '_caller_key', '_create_order', 'delivery_mark_picked_up', 'delivery_start_order',
      'delivery_update_payment'
    )
    and (has_function_privilege('anon', p.oid, 'EXECUTE')
         or has_function_privilege('public', p.oid, 'EXECUTE'));
  if bad is not null then
    raise exception 'Sensitive/internal functions executable by anon/PUBLIC: %', bad;
  end if;
end $$;

-- 3. Verify _check_rate_limit_key blocks after p_max hits
do $$
declare caught boolean := false;
begin
  perform _check_rate_limit_key('test_bucket', 'test_subj', 2, interval '5 minutes');
  perform _check_rate_limit_key('test_bucket', 'test_subj', 2, interval '5 minutes');
  begin
    perform _check_rate_limit_key('test_bucket', 'test_subj', 2, interval '5 minutes');
  exception when others then
    caught := true;
  end;
  if not caught then
    raise exception 'Rate limit did not block 3rd request when max=2';
  end if;
end $$;

-- 4. Verify blocked user immediately loses has_role() privileges
do $$
declare test_admin uuid;
begin
  select user_id into test_admin from user_roles where role = 'admin' limit 1;
  if test_admin is not null then
    update profiles set blocked = true where id = test_admin;
    if has_role(test_admin, 'admin') then
      raise exception 'Blocked user still passed has_role()';
    end if;
  end if;
end $$;

-- 5. Verify all SECURITY DEFINER functions in public schema set search_path
do $$
declare missing_sp text;
begin
  select string_agg(p.proname, ', ') into missing_sp
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prosecdef
    and (p.proconfig is null or not exists (
      select 1 from unnest(p.proconfig) cfg where cfg like 'search_path=%'
    ));
  if missing_sp is not null then
    raise exception 'SECURITY DEFINER functions missing fixed search_path: %', missing_sp;
  end if;
end $$;

rollback;
