-- =====================================================================================
-- 007 · Admin-first order & pickup workflow
-- Run after 006_preorder.sql. Safe to run more than once.
--
--  * When a customer places an order, ONLY Admins are notified (not food makers).
--  * At cutoff, orders confirm without sending cooking-list alerts to food makers.
--  * Food makers already prepare the food, so delivery partners can collect from makers
--    as soon as the Admin assigns the order (no maker "cooking -> ready" step required).
-- =====================================================================================

create or replace function _create_order(
  p_customer uuid, p_name text, p_phone text, p_house text, p_street text, p_landmark text, p_area uuid,
  p_lat double precision, p_lng double precision, p_items jsonb, p_note text, p_date date, p_slot uuid,
  p_payment text, p_source text, p_staff boolean
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s shop_settings; sl slots; area delivery_areas; fi food_items; r record;
  sub numeric := 0; oid uuid := gen_random_uuid(); ono bigint; tok uuid; tot numeric;
  d date := coalesce(p_date, today_ist()); st order_status := 'placed'; past_cut boolean; left_ int;
begin
  if coalesce(trim(p_name), '') = '' or length(p_name) > 80 then raise exception 'Please enter your name'; end if;
  if p_phone is null or p_phone !~ '^[6-9][0-9]{9}$' then raise exception 'Please enter a valid 10-digit mobile number'; end if;
  if coalesce(trim(p_house), '') = '' or length(p_house) > 200 or length(coalesce(p_street, '')) > 200
     or length(coalesce(p_landmark, '')) > 200 or length(coalesce(p_note, '')) > 300 then raise exception 'Please check the address and note'; end if;
  if coalesce(p_payment, 'cod') not in ('cod', 'upi_later', 'upi_now') then raise exception 'Please choose how you will pay'; end if;

  select * into s from shop_settings where id = 1;
  if not p_staff and not s.is_open then raise exception '%', s.closed_message; end if;
  if d < today_ist() then raise exception 'Please choose today or a later date'; end if;
  if d > today_ist() + s.max_days_ahead then raise exception 'You can order up to % days ahead', s.max_days_ahead; end if;

  select * into sl from slots where id = p_slot and active;
  if not found then raise exception 'Please choose a delivery time'; end if;
  if not p_staff and sl.kind = 'hotel' then raise exception 'This delivery time is only for business customers'; end if;
  past_cut := d = today_ist() and now_ist_time() >= sl.cutoff_time;
  if past_cut and not p_staff then
    raise exception 'Orders for today''s % delivery closed at %. Please choose tomorrow.', sl.name, to_char(sl.cutoff_time, 'FMHH12:MI AM'); end if;
  if past_cut then st := 'confirmed'; end if;

  select * into area from delivery_areas where id = p_area and active;
  if not found then raise exception 'Sorry, we do not deliver to this area'; end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Your cart is empty'; end if;
  for r in select (e->>'item_id')::uuid item_id, sum((e->>'qty')::int)::int qty from jsonb_array_elements(p_items) e group by 1 order by 1 loop
    if r.qty < 1 or r.qty > 200 then raise exception 'Invalid quantity'; end if;
    select * into fi from food_items where id = r.item_id for update;
    if not found or fi.approval <> 'approved' or not fi.available then raise exception 'Sorry, an item in your cart is no longer available'; end if;
    left_ := fi.qty - item_ordered(fi.id, d);
    if left_ < r.qty then
      if left_ <= 0 then raise exception '"%" is sold out for %. Please choose another day.', fi.name, to_char(d, 'FMDD Mon');
      else raise exception '"%" has only % left for %', fi.name, left_, to_char(d, 'FMDD Mon'); end if;
    end if;
    sub := sub + fi.price * r.qty;
  end loop;
  if not p_staff and sub < s.min_order then raise exception 'Minimum order is ₹%', s.min_order; end if;
  tot := sub + area.charge;

  insert into orders (id, customer_id, status, customer_name, customer_phone, house, street, landmark, area_id, area_name, lat, lng, note,
                      subtotal, delivery_charge, total, payment, delivery_date, slot_id, slot_name, slot_start, slot_end, source, guest, confirmed_at)
  values (oid, p_customer, st, trim(p_name), p_phone, trim(p_house), nullif(trim(p_street), ''), nullif(trim(p_landmark), ''), area.id, area.name,
          p_lat, p_lng, nullif(trim(p_note), ''), sub, area.charge, tot, coalesce(p_payment, 'cod'), d, sl.id, sl.name, sl.start_time, sl.end_time,
          p_source, p_customer is null, case when st = 'confirmed' then now() end)
  returning order_no, tok into ono, tok;

  for r in select (e->>'item_id')::uuid item_id, sum((e->>'qty')::int)::int qty from jsonb_array_elements(p_items) e group by 1 order by 1 loop
    select * into fi from food_items where id = r.item_id;
    insert into order_items (order_id, item_id, maker_id, maker_name, name, price, qty, unit, prep)
    values (oid, fi.id, fi.maker_id, (select split_part(coalesce(name, ''), ' ', 1) from profiles where id = fi.maker_id), fi.name, fi.price, r.qty, fi.unit, 'ready');
  end loop;

  -- Notify ONLY admins on new order (food makers already have the food ready)
  perform notify_admins('new_order', 'New order #' || ono, sl.name || ' · ₹' || tot, '/admin/orders/' || oid);

  return jsonb_build_object('id', oid, 'order_no', ono, 'total', tot, 'token', tok, 'status', st, 'delivery_date', d);
end $$;

-- Cutoff confirms placed orders and notifies ONLY admins
create or replace function run_due_cutoffs() returns int
language plpgsql security definer set search_path = public as $$
declare sl slots; n int; total int := 0; d date := today_ist();
begin
  perform pg_advisory_xact_lock(hashtext('kadiveetta_cutoff'));
  for sl in select * from slots s where s.active and s.cutoff_time <= now_ist_time()
             and not exists (select 1 from cutoff_runs c where c.day = d and c.slot_id = s.id) loop
    update orders set status = 'confirmed', confirmed_at = now() where delivery_date = d and slot_id = sl.id and status = 'placed';
    get diagnostics n = row_count;
    insert into cutoff_runs (day, slot_id, confirmed) values (d, sl.id, n) on conflict do nothing;
    total := total + n;
    if n > 0 then
      perform notify_admins('cutoff', 'Cutoff: ' || n || ' orders confirmed for ' || sl.name, 'Ready to assign delivery partner', '/admin');
    end if;
  end loop;
  return total;
end $$;

-- Delivery partner sees all assigned stops as ready to collect immediately
create or replace function delivery_pickups(p_date date default null)
returns table (maker_id uuid, maker_name text, maker_phone text, pickup_address text, pickup_lat double precision, pickup_lng double precision,
               items jsonb, packs bigint, all_ready boolean, collected boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (has_role(auth.uid(), 'delivery') or has_role(auth.uid(), 'admin')) then raise exception 'Delivery staff only'; end if;
  return query
  select p.id, p.name, p.phone, p.pickup_address, p.pickup_lat, p.pickup_lng,
         (select jsonb_agg(jsonb_build_object('name', t.name, 'qty', t.q) order by t.name)
            from (select oi2.name, sum(oi2.qty) q from order_items oi2 join orders o2 on o2.id = oi2.order_id
                  where oi2.maker_id = p.id and o2.delivery_boy_id = auth.uid() and o2.delivery_date = coalesce(p_date, today_ist())
                    and o2.status::text in ('placed', 'confirmed', 'cooking', 'ready', 'picked_up', 'out_for_delivery') group by oi2.name) t),
         count(distinct o.id), true, bool_and(oi.collected)
  from order_items oi join orders o on o.id = oi.order_id join profiles p on p.id = oi.maker_id
  where o.delivery_boy_id = auth.uid() and o.delivery_date = coalesce(p_date, today_ist())
    and o.status::text in ('placed', 'confirmed', 'cooking', 'ready', 'picked_up', 'out_for_delivery')
  group by p.id
  order by bool_and(oi.collected), p.pickup_address nulls last, p.name;
end $$;

-- Delivery partner can collect from maker without waiting for maker prep status
create or replace function delivery_collect(p_date date, p_maker uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int; oid uuid;
begin
  update order_items oi set collected = true, prep = 'ready' from orders o
  where o.id = oi.order_id and o.delivery_boy_id = auth.uid() and o.delivery_date = p_date and oi.maker_id = p_maker
    and not oi.collected and o.status::text in ('placed', 'confirmed', 'cooking', 'ready');
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Nothing to collect here'; end if;
  for oid in select o.id from orders o where o.delivery_boy_id = auth.uid() and o.delivery_date = p_date
             and o.status::text in ('placed', 'confirmed', 'cooking', 'ready')
             and not exists (select 1 from order_items where order_id = o.id and not collected) loop
    update orders set status = 'picked_up' where id = oid;
  end loop;
  return n;
end $$;

-- Assigning a delivery partner confirms & marks the order ready for pickup (food is already made)
create or replace function assign_delivery(p_order uuid, p_boy uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  if not has_role(p_boy, 'delivery') then raise exception 'That user is not a delivery boy'; end if;
  update orders
  set delivery_boy_id = p_boy,
      confirmed_at = coalesce(confirmed_at, now()),
      status = case when status::text in ('placed', 'confirmed', 'cooking') then 'ready'::order_status else status end
  where id = p_order and status::text in ('placed', 'confirmed', 'cooking', 'ready', 'picked_up', 'out_for_delivery', 'not_delivered');
  if not found then raise exception 'This order is already finished'; end if;
end $$;

create or replace function admin_assign_run(p_date date, p_slot uuid, p_boy uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  if not has_role(p_boy, 'delivery') then raise exception 'That user is not a delivery boy'; end if;
  update orders
  set delivery_boy_id = p_boy,
      confirmed_at = coalesce(confirmed_at, now()),
      status = case when status::text in ('placed', 'confirmed', 'cooking') then 'ready'::order_status else status end
  where delivery_date = p_date and (p_slot is null or slot_id = p_slot) and status::text in ('placed', 'confirmed', 'cooking', 'ready');
  get diagnostics n = row_count; return n;
end $$;
