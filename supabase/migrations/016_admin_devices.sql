-- =====================================================================================
-- 016_admin_devices.sql — Admin signed-in device tracking & remote session sign-out
-- =====================================================================================

create table if not exists admin_device_sessions (
  session_id     uuid primary key,
  user_id        uuid not null references auth.users(id) on delete cascade,
  device_type    text not null default 'desktop',
  os             text not null default 'Unknown',
  browser        text not null default 'Browser',
  device_name    text not null default 'Unknown device',
  ip             text,
  signed_out_at  timestamptz,
  last_active_at timestamptz not null default now(),
  created_at     timestamptz not null default now()
);

create index if not exists idx_admin_device_sessions_user
  on admin_device_sessions (user_id, last_active_at desc);

alter table admin_device_sessions enable row level security;
revoke all on admin_device_sessions from public, anon, authenticated;
grant all on admin_device_sessions to service_role;

-- Register / heartbeat the current admin browser session
create or replace function admin_register_device(
  p_device_type text default 'desktop',
  p_os          text default 'Unknown',
  p_browser     text default 'Browser',
  p_device_name text default 'Unknown device'
) returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_sid uuid;
  v_ip  text;
begin
  if v_uid is null or not has_role(v_uid, 'admin'::app_role) then
    return;
  end if;

  begin
    v_sid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  exception when others then
    v_sid := null;
  end;

  if v_sid is null then
    return;
  end if;

  select to_jsonb(s) ->> 'ip' into v_ip
  from auth.sessions s
  where s.id = v_sid and s.user_id = v_uid;

  insert into admin_device_sessions (
    session_id, user_id, device_type, os, browser, device_name, ip, signed_out_at, last_active_at
  ) values (
    v_sid,
    v_uid,
    coalesce(nullif(trim(p_device_type), ''), 'desktop'),
    coalesce(nullif(trim(p_os), ''), 'Unknown'),
    coalesce(nullif(trim(p_browser), ''), 'Browser'),
    coalesce(nullif(trim(p_device_name), ''), 'Unknown device'),
    v_ip,
    null,
    now()
  )
  on conflict (session_id) do update set
    device_type    = excluded.device_type,
    os             = excluded.os,
    browser        = excluded.browser,
    device_name    = excluded.device_name,
    ip             = coalesce(excluded.ip, admin_device_sessions.ip),
    signed_out_at  = null,
    last_active_at = now();
end;
$$;

revoke all on function admin_register_device(text, text, text, text) from public, anon;
grant execute on function admin_register_device(text, text, text, text) to authenticated;

-- List all sessions for the current admin user (syncing against auth.sessions)
create or replace function admin_list_devices()
returns table (
  session_id     uuid,
  device_type    text,
  os             text,
  browser        text,
  device_name    text,
  ip             text,
  is_current     boolean,
  signed_out_at  timestamptz,
  last_active_at timestamptz,
  created_at     timestamptz
)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_sid uuid;
begin
  if v_uid is null or not has_role(v_uid, 'admin'::app_role) then
    raise exception 'forbidden';
  end if;

  begin
    v_sid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  exception when others then
    v_sid := null;
  end;

  -- Backfill any active auth.sessions that haven't called admin_register_device yet
  insert into admin_device_sessions (
    session_id, user_id, device_type, os, browser, device_name, ip, last_active_at, created_at
  )
  select
    s.id,
    s.user_id,
    case
      when coalesce(s.user_agent, '') ~* '(android|iphone|mobile)' then 'mobile'
      when coalesce(s.user_agent, '') ~* '(ipad|tablet)' then 'tablet'
      else 'desktop'
    end,
    case
      when coalesce(s.user_agent, '') ~* 'android' then 'Android'
      when coalesce(s.user_agent, '') ~* 'iphone|ipad|ios' then 'iOS'
      when coalesce(s.user_agent, '') ~* 'windows' then 'Windows'
      when coalesce(s.user_agent, '') ~* 'mac os|macintosh' then 'macOS'
      when coalesce(s.user_agent, '') ~* 'linux' then 'Linux'
      else 'Unknown'
    end,
    case
      when coalesce(s.user_agent, '') ~* 'edg/' then 'Microsoft Edge'
      when coalesce(s.user_agent, '') ~* 'chrome|crios' then 'Google Chrome'
      when coalesce(s.user_agent, '') ~* 'firefox|fxios' then 'Firefox'
      when coalesce(s.user_agent, '') ~* 'safari' then 'Safari'
      else 'Browser'
    end,
    case
      when coalesce(s.user_agent, '') ~* 'android' then 'Android'
      when coalesce(s.user_agent, '') ~* 'iphone' then 'iPhone'
      when coalesce(s.user_agent, '') ~* 'ipad' then 'iPad'
      when coalesce(s.user_agent, '') ~* 'windows' then 'Windows'
      when coalesce(s.user_agent, '') ~* 'mac os|macintosh' then 'Mac'
      when coalesce(s.user_agent, '') ~* 'linux' then 'Linux'
      else 'Unknown device'
    end,
    to_jsonb(s) ->> 'ip',
    coalesce(nullif(to_jsonb(s) ->> 'refreshed_at', '')::timestamptz, s.updated_at, s.created_at, now()),
    coalesce(s.created_at, now())
  from auth.sessions s
  where s.user_id = v_uid
  on conflict (session_id) do nothing;

  -- Mark any session no longer present in auth.sessions as signed out
  update admin_device_sessions d
  set signed_out_at = coalesce(d.signed_out_at, now())
  where d.user_id = v_uid
    and d.signed_out_at is null
    and not exists (
      select 1 from auth.sessions s
      where s.id = d.session_id and s.user_id = v_uid
    );

  return query
  select
    d.session_id,
    d.device_type,
    d.os,
    d.browser,
    d.device_name,
    d.ip,
    (d.session_id = v_sid) as is_current,
    d.signed_out_at,
    d.last_active_at,
    d.created_at
  from admin_device_sessions d
  where d.user_id = v_uid
  order by (d.signed_out_at is not null), (d.session_id = v_sid) desc, d.last_active_at desc
  limit 40;
end;
$$;

revoke all on function admin_list_devices() from public, anon;
grant execute on function admin_list_devices() to authenticated;

-- Revoke a specific admin session (signs out that device)
create or replace function admin_revoke_device(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not has_role(v_uid, 'admin'::app_role) then
    raise exception 'forbidden';
  end if;

  update admin_device_sessions
  set signed_out_at = now()
  where session_id = p_session_id and user_id = v_uid;

  delete from auth.refresh_tokens where session_id = p_session_id and user_id::uuid = v_uid;
  delete from auth.sessions where id = p_session_id and user_id = v_uid;

  insert into activity_log (actor_id, action, target_type, target_id, meta)
  values (v_uid, 'admin_session_revoked', 'session', p_session_id::text, jsonb_build_object('session_id', p_session_id));
end;
$$;

revoke all on function admin_revoke_device(uuid) from public, anon;
grant execute on function admin_revoke_device(uuid) to authenticated;

-- Revoke all other active admin sessions except the current one
create or replace function admin_revoke_other_devices()
returns int
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_sid uuid;
  v_cnt int := 0;
begin
  if v_uid is null or not has_role(v_uid, 'admin'::app_role) then
    raise exception 'forbidden';
  end if;

  begin
    v_sid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  exception when others then
    v_sid := null;
  end;

  update admin_device_sessions
  set signed_out_at = now()
  where user_id = v_uid
    and signed_out_at is null
    and (v_sid is null or session_id <> v_sid);

  delete from auth.refresh_tokens
  where user_id::uuid = v_uid
    and (v_sid is null or session_id <> v_sid);

  delete from auth.sessions
  where user_id = v_uid
    and (v_sid is null or id <> v_sid);

  get diagnostics v_cnt = row_count;
  return v_cnt;
end;
$$;

revoke all on function admin_revoke_other_devices() from public, anon;
grant execute on function admin_revoke_other_devices() to authenticated;

notify pgrst, 'reload schema';
