-- =====================================================================================
-- 014 · Final security hardening:
--   1. Revoke PUBLIC/anon EXECUTE on 008 delivery RPCs and internal _check_rate_limit
--   2. Enforce blocked-account rejection on all customer/maker/delivery mutation RPCs
--   3. Complete guest idempotency payload hash (street, landmark, lat, lng, note)
--   4. Backfill any pre-013 idempotency_scope values
-- Run after 013_adversarial_hardening.sql. Safe to run more than once.
-- =====================================================================================

-- 1. Lock down function EXECUTE privileges
revoke all on function _check_rate_limit(text, int, interval) from public, anon, authenticated;
revoke all on function delivery_mark_picked_up(uuid), delivery_start_order(uuid), delivery_update_payment(uuid, text, numeric) from public, anon;
grant execute on function delivery_mark_picked_up(uuid), delivery_start_order(uuid), delivery_update_payment(uuid, text, numeric) to authenticated;

-- 2. Enforce blocked-account check across remaining mutation RPCs
create or replace function _assert_not_blocked() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is not null and exists (select 1 from profiles where id = auth.uid() and blocked) then
    raise exception 'Your account is blocked. Please contact the shop.';
  end if;
end $$;
revoke all on function _assert_not_blocked() from public, anon, authenticated;

create or replace function cancel_order(p_order uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare o orders; sl slots; _admin boolean := has_role(auth.uid(), 'admin');
begin
  perform _assert_not_blocked();
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if _admin then
    if o.status::text not in ('placed', 'confirmed', 'cooking', 'ready') then raise exception 'This order has been picked up and can no longer be cancelled'; end if;
  else
    select * into sl from slots where id = o.slot_id;
    if o.customer_id is distinct from auth.uid() then raise exception 'Not your order'; end if;
    if o.status <> 'placed' or (o.delivery_date = today_ist() and now_ist_time() >= coalesce(sl.cutoff_time, '00:00')) then
      raise exception 'The cutoff has passed, so this order is already being cooked. Please call us.'; end if;
  end if;
  update orders set status = 'cancelled',
    cancel_reason = coalesce(nullif(trim(p_reason), ''), case when _admin then 'Cancelled by shop' else 'Cancelled by customer' end)
  where id = p_order;
end $$;

create or replace function delivery_mark_picked_up(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  perform _assert_not_blocked();
  if not (has_role(auth.uid(), 'delivery') or has_role(auth.uid(), 'admin')) then raise exception 'Delivery staff only'; end if;
  select * into o from orders where id = p_order and delivery_boy_id = auth.uid() for update;
  if not found then raise exception 'This order is not assigned to you'; end if;
  if o.status::text not in ('placed', 'confirmed', 'cooking', 'ready', 'picked_up') then
    raise exception 'Order cannot be marked picked up from %', o.status;
  end if;
  update order_items set collected = true, prep = 'ready' where order_id = p_order and not collected;
  if o.status::text <> 'picked_up' then
    update orders set status = 'picked_up' where id = p_order;
  end if;
end $$;

create or replace function delivery_start_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  perform _assert_not_blocked();
  if not (has_role(auth.uid(), 'delivery') or has_role(auth.uid(), 'admin')) then raise exception 'Delivery staff only'; end if;
  select * into o from orders where id = p_order and delivery_boy_id = auth.uid() for update;
  if not found then raise exception 'This order is not assigned to you'; end if;
  if o.status::text not in ('placed', 'confirmed', 'cooking', 'ready', 'picked_up', 'out_for_delivery') then
    raise exception 'Order cannot be marked out for delivery from %', o.status;
  end if;
  update order_items set collected = true, prep = 'ready' where order_id = p_order and not collected;
  if o.status::text <> 'out_for_delivery' then
    update orders set status = 'out_for_delivery' where id = p_order;
  end if;
end $$;

create or replace function delivery_mark_delivered(p_order uuid, p_paid_via text, p_amount numeric default null) returns void
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  perform _assert_not_blocked();
  if not (has_role(auth.uid(), 'delivery') or has_role(auth.uid(), 'admin')) then raise exception 'Delivery staff only'; end if;
  if p_paid_via not in ('cash', 'upi', 'already_paid', 'monthly_bill') then raise exception 'Choose how the customer paid'; end if;
  select * into o from orders where id = p_order and delivery_boy_id = auth.uid() for update;
  if not found then raise exception 'This order is not assigned to you'; end if;
  if o.status::text not in ('picked_up', 'out_for_delivery') then raise exception 'Collect this order from the maker first'; end if;
  if p_amount is not null and p_amount < 0 then raise exception 'Invalid amount'; end if;
  update orders set status = 'delivered', delivered_at = now(), paid_via = p_paid_via,
    payment_status = case when p_paid_via = 'monthly_bill' then payment_status else 'paid' end,
    cash_collected = case when p_paid_via = 'cash' then coalesce(p_amount, o.total) end,
    upi_collected  = case when p_paid_via = 'upi'  then coalesce(p_amount, o.total) end
  where id = p_order;
end $$;

create or replace function delivery_not_delivered(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _assert_not_blocked();
  if not (has_role(auth.uid(), 'delivery') or has_role(auth.uid(), 'admin')) then raise exception 'Delivery staff only'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Choose a reason'; end if;
  update orders set status = 'not_delivered', not_delivered_reason = trim(p_reason)
  where id = p_order and delivery_boy_id = auth.uid() and status::text in ('picked_up', 'out_for_delivery');
  if not found then raise exception 'This order is not out for delivery'; end if;
end $$;

create or replace function delivery_update_payment(p_order uuid, p_paid_via text, p_amount numeric default null) returns void
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  perform _assert_not_blocked();
  if not (has_role(auth.uid(), 'delivery') or has_role(auth.uid(), 'admin')) then raise exception 'Delivery staff only'; end if;
  if p_paid_via not in ('cash', 'upi', 'already_paid', 'monthly_bill') then raise exception 'Choose how the customer paid'; end if;
  select * into o from orders where id = p_order and delivery_boy_id = auth.uid() for update;
  if not found then raise exception 'This order is not assigned to you'; end if;
  if o.status::text <> 'delivered' then raise exception 'Mark the order delivered first'; end if;
  if o.cash_settled then raise exception 'Cash for this order is already settled with admin'; end if;
  if p_amount is not null and p_amount < 0 then raise exception 'Invalid amount'; end if;
  update orders set
    paid_via = p_paid_via,
    payment_status = case when p_paid_via = 'monthly_bill' then 'unpaid' else 'paid' end,
    cash_collected = case when p_paid_via = 'cash' then coalesce(p_amount, o.total) else null end,
    upi_collected  = case when p_paid_via = 'upi'  then coalesce(p_amount, o.total) else null end
  where id = p_order;
end $$;

-- 3. Backfill any pre-013 idempotency_scope rows and include all guest fields in hash
update orders
set idempotency_scope = coalesce('u:' || customer_id::text, 'g:' || customer_phone)
where idempotency_key is not null and idempotency_scope is null;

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
    'street', trim(coalesce(p_street, '')),
    'landmark', trim(coalesce(p_landmark, '')),
    'area', p_area,
    'lat', p_lat,
    'lng', p_lng,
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
