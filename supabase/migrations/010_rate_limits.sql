-- =====================================================================================
-- 010 · Server-side rate limiting, payload caps, and query bounds
-- Run after 009_security_hardening.sql. Safe to run more than once.
-- =====================================================================================

-- 1. Private rate-limit bucket table (not directly accessible by anon or authenticated)
create table if not exists api_rate_limits (
  bucket text not null,
  subject text not null,
  hits int not null default 1,
  window_start timestamptz not null default now(),
  primary key (bucket, subject)
);
alter table api_rate_limits enable row level security;
revoke all on api_rate_limits from public, anon, authenticated;

-- Extract caller IP from gateway-injected request.headers (cannot be bypassed by body params)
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
  ip := coalesce(
    nullif(trim(h->>'cf-connecting-ip'), ''),
    nullif(trim(h->>'x-real-ip'), ''),
    nullif(trim(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)), '')
  );
  return 'ip:' || coalesce(ip, 'unknown');
end $$;

create or replace function _check_rate_limit(p_bucket text, p_max int, p_window interval) returns void
language plpgsql security definer set search_path = public as $$
declare k text := _caller_key(); cur int;
begin
  -- Periodic cleanup of stale buckets older than 1 day
  delete from api_rate_limits where window_start < now() - interval '1 day';

  insert into api_rate_limits (bucket, subject, hits, window_start)
  values (p_bucket, k, 1, now())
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
    raise exception 'Too many requests. Please wait a few minutes and try again.';
  end if;
end $$;

revoke all on function _caller_key(), _check_rate_limit(text, int, interval) from public, anon, authenticated;

-- 2. Rate-limit & cap place_guest_order (public/anon)
create or replace function place_guest_order(
  p_items jsonb, p_name text, p_phone text, p_house text, p_street text, p_landmark text,
  p_area uuid, p_lat double precision, p_lng double precision, p_note text,
  p_date date, p_slot uuid, p_payment text default 'cod'
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _check_rate_limit('guest_order', 5, interval '15 minutes');
  if p_items is not null and jsonb_typeof(p_items) = 'array' and jsonb_array_length(p_items) > 50 then
    raise exception 'Too many items in one order';
  end if;
  if (select count(*) from orders where guest and customer_phone = p_phone and status in ('placed', 'confirmed') and created_at > now() - interval '2 days') >= 3 then
    raise exception 'You already have 3 open orders. Please call or WhatsApp us to order more.'; end if;
  if (select count(*) from orders where guest and created_at > now() - interval '10 minutes') >= 40 then
    raise exception 'We are getting a lot of orders right now. Please try again in a few minutes.'; end if;
  return _create_order(null, p_name, p_phone, p_house, p_street, p_landmark, p_area, p_lat, p_lng, p_items, p_note, p_date, p_slot, p_payment, 'web', false);
end $$;

-- 3. Rate-limit & cap place_order (authenticated)
create or replace function place_order(
  p_items jsonb, p_address_id uuid, p_note text default null, p_date date default null,
  p_slot uuid default null, p_payment text default 'cod'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare prof profiles; addr addresses; slot_ uuid := p_slot;
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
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
  return _create_order(auth.uid(), prof.name, prof.phone, addr.house, addr.street, addr.landmark, addr.area_id, addr.lat, addr.lng,
                       p_items, p_note, p_date, slot_, p_payment, 'web', false);
end $$;

-- 4. Rate-limit cancel_guest_order (public/anon)
create or replace function cancel_guest_order(p_token uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare o orders; sl slots;
begin
  perform _check_rate_limit('cancel_guest', 10, interval '10 minutes');
  select * into o from orders where guest_token = p_token for update;
  if not found then raise exception 'Order not found'; end if;
  select * into sl from slots where id = o.slot_id;
  if o.status <> 'placed' or (o.delivery_date = today_ist() and now_ist_time() >= coalesce(sl.cutoff_time, '00:00')) then
    raise exception 'The cutoff has passed, so this order is already being cooked. Please call us.'; end if;
  update orders set status = 'cancelled', cancel_reason = coalesce(nullif(trim(p_reason), ''), 'Cancelled by customer') where id = o.id;
end $$;

-- 5. Bound p_days (1..365) on analytics RPCs to prevent expensive full-history scans
create or replace function earnings_daily(p_days int default 62)
returns table (day date, maker_id uuid, maker_name text, items bigint, amount numeric)
language sql stable security definer set search_path = public as $$
  select (o.delivered_at at time zone 'Asia/Kolkata')::date, oi.maker_id, p.name, sum(oi.qty)::bigint, sum(oi.price*oi.qty)
  from order_items oi
  join orders o on o.id = oi.order_id
  join profiles p on p.id = oi.maker_id
  where o.status = 'delivered'
    and o.delivered_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') - make_interval(days => least(365, greatest(1, coalesce(p_days, 62))) - 1)) at time zone 'Asia/Kolkata'
    and (has_role(auth.uid(),'admin') or oi.maker_id = auth.uid())
  group by 1,2,3 order by 1 desc
$$;

create or replace function delivery_daily(p_days int default 31)
returns table (day date, boy_id uuid, boy_name text, deliveries bigint, cash numeric, unsettled numeric)
language sql stable security definer set search_path = public as $$
  select (o.delivered_at at time zone 'Asia/Kolkata')::date, o.delivery_boy_id, p.name, count(*)::bigint,
         coalesce(sum(o.cash_collected),0), coalesce(sum(o.cash_collected) filter (where not o.cash_settled),0)
  from orders o join profiles p on p.id = o.delivery_boy_id
  where o.status = 'delivered'
    and o.delivered_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') - make_interval(days => least(365, greatest(1, coalesce(p_days, 31))) - 1)) at time zone 'Asia/Kolkata'
    and (has_role(auth.uid(),'admin') or o.delivery_boy_id = auth.uid())
  group by 1,2,3 order by 1 desc
$$;

create or replace function popular_items(p_days int default 30)
returns table (item_id uuid, order_count bigint)
language sql stable security definer set search_path = public as $$
  select oi.item_id, sum(oi.qty)::bigint
  from order_items oi join orders o on o.id = oi.order_id
  where oi.item_id is not null
    and o.status not in ('cancelled', 'rejected', 'refunded')
    and o.created_at >= now() - make_interval(days => least(365, greatest(1, coalesce(p_days, 30))))
  group by oi.item_id
  order by 2 desc
  limit 20
$$;
