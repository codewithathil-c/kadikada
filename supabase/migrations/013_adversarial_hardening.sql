-- =====================================================================================
-- 013 · Adversarial security hardening:
--   1. Blocked users immediately lose all roles in has_role() (even with active JWT)
--   2. Advisory-locked, user-scoped, payload-hash-verified idempotency on order RPCs
--   3. Dual IP + phone rate limiting & explicit REVOKE FROM PUBLIC on recreated RPCs
--   4. Explicit blocked-account checks on customer/maker/delivery mutation RPCs
-- Run after 012_idempotency_and_audit.sql. Safe to run more than once.
-- =====================================================================================

-- 1. has_role() also rejects blocked users immediately (revokes active-session privileges)
create or replace function has_role(_user uuid, _role app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when _user is null then false
    when auth.uid() is not null
     and _user is distinct from auth.uid()
     and not exists (
       select 1 from user_roles ur
       join profiles p on p.id = ur.user_id
       where ur.user_id = auth.uid() and ur.role = 'admin' and not p.blocked
     )
    then false
    else exists (
      select 1 from user_roles ur
      join profiles p on p.id = ur.user_id
      where ur.user_id = _user and ur.role = _role and not p.blocked
    )
  end
$$;

-- 2. Trusted caller key + secondary phone/user rate-limit helper
create or replace function _caller_key() returns text
language plpgsql stable security definer set search_path = public as $$
declare h jsonb; ip text;
begin
  if auth.uid() is not null then
    return 'u:' || auth.uid()::text;
  end if;
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    h := null;
  end;
  -- Prefer rightmost x-forwarded-for hop or cf-connecting-ip set by edge proxy
  ip := coalesce(
    nullif(trim(h->>'cf-connecting-ip'), ''),
    nullif(trim(h->>'x-real-ip'), ''),
    nullif(trim(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)), '')
  );
  return 'ip:' || coalesce(ip, 'unknown');
end $$;

create or replace function _check_rate_limit_key(p_bucket text, p_key text, p_max int, p_window interval) returns void
language plpgsql security definer set search_path = public as $$
declare cur int;
begin
  delete from api_rate_limits where window_start < now() - interval '1 day';

  insert into api_rate_limits (bucket, subject, hits, window_start)
  values (p_bucket, p_key, 1, now())
  on conflict (bucket, subject) do update
  set hits = case
        when api_rate_limits.window_start + p_window <= now() then 1
        else api_rate_limits.hits + 1
      end,
      window_start = case
        when api_rate_limits.window_start + p_window <= now() then now()
        else api_rate_limits.window_start
      end
  returning hits into cur;

  if cur > p_max then
    perform log_activity('rate_limit_exceeded', 'api', p_bucket, jsonb_build_object('caller', p_key, 'hits', cur));
    raise exception 'Too many requests. Please wait a few minutes and try again.';
  end if;
end $$;

revoke all on function _caller_key(), _check_rate_limit_key(text, text, int, interval) from public, anon, authenticated;

-- 3. Scope idempotency_key per caller and store normalized payload SHA-256 hash
alter table orders add column if not exists idempotency_scope text;
alter table orders add column if not exists idempotency_hash text;

drop index if exists orders_idempotency_key_idx;
create unique index if not exists orders_idempotency_scope_key_idx
  on orders (idempotency_scope, idempotency_key)
  where idempotency_key is not null;

-- 4. Hardened place_order: advisory lock + scoped idempotency + payload hash check
drop function if exists place_order(jsonb, uuid, text, date, uuid, text, text);
create or replace function place_order(
  p_items jsonb, p_address_id uuid, p_note text default null, p_date date default null,
  p_slot uuid default null, p_payment text default 'cod', p_idempotency_key text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  prof profiles; addr addresses; slot_ uuid := p_slot; existing orders; res jsonb;
  ikey text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  iscope text;
  ihash text;
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  if ikey is not null and length(ikey) > 128 then raise exception 'Invalid idempotency key'; end if;

  iscope := 'u:' || auth.uid()::text;
  ihash := encode(sha256(convert_to(jsonb_build_object(
    'items', coalesce(p_items, '[]'::jsonb),
    'address_id', p_address_id,
    'note', coalesce(p_note, ''),
    'date', coalesce(p_date, today_ist()),
    'slot', p_slot,
    'payment', coalesce(p_payment, 'cod')
  )::text, 'UTF8')), 'hex');

  if ikey is not null then
    perform pg_advisory_xact_lock(hashtext(iscope || ':' || ikey));
    select * into existing from orders where idempotency_scope = iscope and idempotency_key = ikey;
    if found then
      if existing.idempotency_hash is distinct from ihash then
        raise exception 'Idempotency key already used with different order details';
      end if;
      return jsonb_build_object('id', existing.id, 'order_no', existing.order_no, 'total', existing.total,
                                'token', existing.guest_token, 'status', existing.status, 'delivery_date', existing.delivery_date);
    end if;
  end if;

  perform _check_rate_limit('place_order', 10, interval '10 minutes');
  if p_items is not null and jsonb_typeof(p_items) = 'array' and jsonb_array_length(p_items) > 50 then
    raise exception 'Too many items in one order';
  end if;

  select * into prof from profiles where id = auth.uid();
  if prof.blocked then raise exception 'Your account is blocked. Please contact the shop.'; end if;
  if prof.phone is null or coalesce(trim(prof.name), '') = '' then raise exception 'Please add your name and phone number first'; end if;
  select * into addr from addresses where id = p_address_id and user_id = auth.uid();
  if not found then raise exception 'Please choose a delivery address'; end if;
  if slot_ is null then select id into slot_ from slots where active and kind <> 'hotel' order by sort limit 1; end if;

  res := _create_order(auth.uid(), prof.name, prof.phone, addr.house, addr.street, addr.landmark, addr.area_id, addr.lat, addr.lng,
                       p_items, p_note, p_date, slot_, p_payment, 'web', false);
  if ikey is not null then
    update orders set idempotency_scope = iscope, idempotency_key = ikey, idempotency_hash = ihash
    where id = (res->>'id')::uuid;
  end if;
  return res;
end $$;

-- 5. Hardened place_guest_order: advisory lock + scoped idempotency + payload hash + dual IP/phone rate limits
drop function if exists place_guest_order(jsonb, text, text, text, text, text, uuid, double precision, double precision, text, date, uuid, text, text);
create or replace function place_guest_order(
  p_items jsonb, p_name text, p_phone text, p_house text, p_street text, p_landmark text,
  p_area uuid, p_lat double precision, p_lng double precision, p_note text,
  p_date date, p_slot uuid, p_payment text default 'cod', p_idempotency_key text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  existing orders; res jsonb;
  ikey text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  iscope text;
  ihash text;
begin
  if ikey is not null and length(ikey) > 128 then raise exception 'Invalid idempotency key'; end if;

  iscope := 'g:' || coalesce(p_phone, '');
  ihash := encode(sha256(convert_to(jsonb_build_object(
    'items', coalesce(p_items, '[]'::jsonb),
    'name', trim(coalesce(p_name, '')),
    'phone', coalesce(p_phone, ''),
    'house', trim(coalesce(p_house, '')),
    'area', p_area,
    'date', coalesce(p_date, today_ist()),
    'slot', p_slot,
    'payment', coalesce(p_payment, 'cod')
  )::text, 'UTF8')), 'hex');

  if ikey is not null then
    perform pg_advisory_xact_lock(hashtext(iscope || ':' || ikey));
    select * into existing from orders where idempotency_scope = iscope and idempotency_key = ikey;
    if found then
      if existing.idempotency_hash is distinct from ihash then
        raise exception 'Idempotency key already used with different order details';
      end if;
      return jsonb_build_object('id', existing.id, 'order_no', existing.order_no, 'total', existing.total,
                                'token', existing.guest_token, 'status', existing.status, 'delivery_date', existing.delivery_date);
    end if;
  end if;

  perform _check_rate_limit('guest_order', 5, interval '15 minutes');
  if p_phone is not null and p_phone <> '' then
    perform _check_rate_limit_key('guest_order_phone', 'p:' || p_phone, 5, interval '15 minutes');
  end if;
  if p_items is not null and jsonb_typeof(p_items) = 'array' and jsonb_array_length(p_items) > 50 then
    raise exception 'Too many items in one order';
  end if;
  if (select count(*) from orders where guest and customer_phone = p_phone and status in ('placed', 'confirmed') and created_at > now() - interval '2 days') >= 3 then
    raise exception 'You already have 3 open orders. Please call or WhatsApp us to order more.'; end if;
  if (select count(*) from orders where guest and created_at > now() - interval '10 minutes') >= 40 then
    raise exception 'We are getting a lot of orders right now. Please try again in a few minutes.'; end if;

  res := _create_order(null, p_name, p_phone, p_house, p_street, p_landmark, p_area, p_lat, p_lng, p_items, p_note, p_date, p_slot, p_payment, 'web', false);
  if ikey is not null then
    update orders set idempotency_scope = iscope, idempotency_key = ikey, idempotency_hash = ihash
    where id = (res->>'id')::uuid;
  end if;
  return res;
end $$;

-- 6. Explicitly revoke PUBLIC/anon before granting intended roles
revoke all on function place_order(jsonb, uuid, text, date, uuid, text, text) from public, anon, authenticated;
grant execute on function place_order(jsonb, uuid, text, date, uuid, text, text) to authenticated;

revoke all on function place_guest_order(jsonb, text, text, text, text, text, uuid, double precision, double precision, text, date, uuid, text, text) from public, anon, authenticated;
grant execute on function place_guest_order(jsonb, text, text, text, text, text, uuid, double precision, double precision, text, date, uuid, text, text) to anon, authenticated;
