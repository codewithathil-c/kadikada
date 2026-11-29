-- Run after 001-003. Safe to run more than once.
-- Web push: every row inserted into `notifications` (the in-app bell) is also sent to the user's
-- phones by the `send-push` Edge Function. So push alerts == in-app notifications, by construction.

create extension if not exists pg_net;   -- lets the database call the Edge Function

-- one row per phone/browser that turned alerts on
create table if not exists push_subscriptions (
  id         bigserial primary key,
  user_id    uuid not null references profiles(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on push_subscriptions (user_id);
alter table push_subscriptions enable row level security;
revoke all on push_subscriptions from public, anon, authenticated;   -- no direct access: only the functions below + the Edge Function

-- where to send pushes (filled in by you after deploying the function; see README). Never readable by the app.
create table if not exists app_config (key text primary key, value text not null);
alter table app_config enable row level security;
revoke all on app_config from public, anon, authenticated;

-- ---------- register / unregister this phone ----------
create or replace function save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  -- only real browser push services (stops the server from being pointed at arbitrary websites)
  if p_endpoint !~ '^https://(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/' then
    raise exception 'Unsupported push service'; end if;
  if length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100 then raise exception 'Invalid subscription'; end if;

  insert into push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_ua, 300))
  on conflict (endpoint) do update
    set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, updated_at = now();

  -- keep at most 10 devices per person
  delete from push_subscriptions where user_id = auth.uid() and id not in
    (select id from push_subscriptions where user_id = auth.uid() order by updated_at desc limit 10);
end $$;

create or replace function remove_push_subscription(p_endpoint text) returns void
language sql security definer set search_path = public as
$$ delete from push_subscriptions where endpoint = p_endpoint and user_id = auth.uid() $$;

-- sends a real notification through the whole chain, so you can check alerts work end-to-end
create or replace function send_test_notification() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  if exists (select 1 from notifications where user_id = auth.uid() and kind = 'test' and created_at > now() - interval '20 seconds') then
    raise exception 'Please wait a few seconds before sending another test'; end if;
  insert into notifications (user_id, kind, title, body, link)
  values (auth.uid(), 'test', 'Test alert 🔔', 'If you can see this, phone alerts are working.', '/notifications');
end $$;

-- ---------- dispatch: notification row -> Edge Function ----------
create or replace function notifications_push() returns trigger
language plpgsql security definer set search_path = public as $$
declare _url text; _secret text;
begin
  select value into _url    from app_config where key = 'push_url';
  select value into _secret from app_config where key = 'push_secret';
  if _url is null or _secret is null then return new; end if;     -- push not configured yet: in-app notifications still work
  begin
    perform net.http_post(
      url     := _url,
      body    := jsonb_build_object('record', jsonb_build_object(
                   'id', new.id, 'user_id', new.user_id, 'kind', new.kind, 'title', new.title, 'body', new.body, 'link', new.link)),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', _secret),
      timeout_milliseconds := 5000);
  exception when others then
    raise warning 'push dispatch failed: %', sqlerrm;               -- never block the order because a push failed
  end;
  return new;
end $$;

drop trigger if exists notifications_push_t on notifications;
create trigger notifications_push_t after insert on notifications for each row execute function notifications_push();

-- ---------- permissions ----------
revoke all on function save_push_subscription(text, text, text, text), remove_push_subscription(text),
  send_test_notification(), notifications_push() from public, anon, authenticated;
grant execute on function save_push_subscription(text, text, text, text), remove_push_subscription(text),
  send_test_notification() to authenticated;
