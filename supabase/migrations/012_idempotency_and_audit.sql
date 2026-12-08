-- =====================================================================================
-- 012 · Idempotency keys for order creation & suspicious activity logging
-- Run after 011_validation_and_storage.sql. Safe to run more than once.
-- =====================================================================================

alter table orders add column if not exists idempotency_key text;
create unique index if not exists orders_idempotency_key_idx
  on orders (idempotency_key)
  where idempotency_key is not null;

-- Log rate-limit hits to activity_log for abuse visibility
create or replace function _check_rate_limit(p_bucket text, p_max int, p_window interval) returns void
language plpgsql security definer set search_path = public as $$
declare k text := _caller_key(); cur int;
begin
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
    perform log_activity('rate_limit_exceeded', 'api', p_bucket, jsonb_build_object('caller', k, 'hits', cur));
    raise exception 'Too many requests. Please wait a few minutes and try again.';
  end if;
end $$;

-- Idempotent place_order (backward-compatible optional p_idempotency_key)
drop function if exists place_order(jsonb, uuid, text, date, uuid, text);
create or replace function place_order(
  p_items jsonb, p_address_id uuid, p_note text default null, p_date date default null,
  p_slot uuid default null, p_payment text default 'cod', p_idempotency_key text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare prof profiles; addr addresses; slot_ uuid := p_slot; existing orders; res jsonb;
        ikey text := nullif(trim(coalesce(p_idempotency_key, '')), '');
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  if ikey is not null then
    select * into existing from orders where idempotency_key = ikey and customer_id = auth.uid();
    if found then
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
    update orders set idempotency_key = ikey where id = (res->>'id')::uuid;
  end if;
  return res;
end $$;

-- Idempotent place_guest_order (backward-compatible optional p_idempotency_key)
drop function if exists place_guest_order(jsonb, text, text, text, text, text, uuid, double precision, double precision, text, date, uuid, text);
create or replace function place_guest_order(
  p_items jsonb, p_name text, p_phone text, p_house text, p_street text, p_landmark text,
  p_area uuid, p_lat double precision, p_lng double precision, p_note text,
  p_date date, p_slot uuid, p_payment text default 'cod', p_idempotency_key text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare existing orders; res jsonb; ikey text := nullif(trim(coalesce(p_idempotency_key, '')), '');
begin
  if ikey is not null then
    select * into existing from orders where idempotency_key = ikey and guest and customer_phone = p_phone;
    if found then
      return jsonb_build_object('id', existing.id, 'order_no', existing.order_no, 'total', existing.total,
                                'token', existing.guest_token, 'status', existing.status, 'delivery_date', existing.delivery_date);
    end if;
  end if;

  perform _check_rate_limit('guest_order', 5, interval '15 minutes');
  if p_items is not null and jsonb_typeof(p_items) = 'array' and jsonb_array_length(p_items) > 50 then
    raise exception 'Too many items in one order';
  end if;
  if (select count(*) from orders where guest and customer_phone = p_phone and status in ('placed', 'confirmed') and created_at > now() - interval '2 days') >= 3 then
    raise exception 'You already have 3 open orders. Please call or WhatsApp us to order more.'; end if;
  if (select count(*) from orders where guest and created_at > now() - interval '10 minutes') >= 40 then
    raise exception 'We are getting a lot of orders right now. Please try again in a few minutes.'; end if;

  res := _create_order(null, p_name, p_phone, p_house, p_street, p_landmark, p_area, p_lat, p_lng, p_items, p_note, p_date, p_slot, p_payment, 'web', false);
  if ikey is not null then
    update orders set idempotency_key = ikey where id = (res->>'id')::uuid;
  end if;
  return res;
end $$;

grant execute on function place_order(jsonb, uuid, text, date, uuid, text, text) to authenticated;
grant execute on function place_guest_order(jsonb, text, text, text, text, text, uuid, double precision, double precision, text, date, uuid, text, text) to anon, authenticated;
