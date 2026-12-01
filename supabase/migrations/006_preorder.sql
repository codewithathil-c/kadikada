-- =====================================================================================
-- 006 · Pre-order service (Phase 1 of the plan)
-- Run after 001-005. Safe to run more than once.
--
--  * Delivery slots, each with its own cutoff time. Customers order for today until the
--    cutoff, or for a later date any time. At cutoff, orders confirm automatically and each
--    maker gets a cooking list.
--  * Stock is a daily limit per dish ("max 100 per day"), counted per delivery date.
--  * Guest checkout (no account), a private tracking link, phone orders entered by the admin.
--  * Statuses: placed → confirmed → cooking → ready → picked_up → out_for_delivery → delivered
--              (+ cancelled, not_delivered, refunded)
--  * Payment: cash on delivery, UPI on delivery, or pay now by UPI (admin marks paid).
--  * Delivery run: pickups at each maker's house, then deliveries.
-- =====================================================================================

-- ---------- 1. statuses ----------
do $$
begin
  if exists (select 1 from pg_enum where enumtypid = 'order_status'::regtype and enumlabel = 'accepted') then
    alter type order_status rename value 'accepted' to 'confirmed'; end if;
  if exists (select 1 from pg_enum where enumtypid = 'order_status'::regtype and enumlabel = 'preparing') then
    alter type order_status rename value 'preparing' to 'cooking'; end if;
  if exists (select 1 from pg_enum where enumtypid = 'prep_status'::regtype and enumlabel = 'preparing') then
    alter type prep_status rename value 'preparing' to 'cooking'; end if;
end $$;
alter type order_status add value if not exists 'out_for_delivery' after 'picked_up';
alter type order_status add value if not exists 'not_delivered';
alter type order_status add value if not exists 'refunded';
-- (the three new values are only used inside plpgsql bodies below, so this file works in one transaction)

-- ---------- 2. slots + settings ----------
create table if not exists slots (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  kind        text not null default 'any' check (kind in ('home', 'hotel', 'any')),
  start_time  time not null,
  end_time    time not null,
  cutoff_time time not null default '13:00',
  sort        int  not null default 0,
  active      boolean not null default true
);
insert into slots (name, kind, start_time, end_time, cutoff_time, sort)
select * from (values ('Hotels & tea shops', 'hotel', time '15:30', time '16:30', time '13:00', 1),
                      ('Homes',              'home',  time '16:30', time '18:30', time '13:00', 2)) v
where not exists (select 1 from slots);

alter table shop_settings
  add column if not exists pickup_time    time not null default '15:15',
  add column if not exists upi_id         text,
  add column if not exists upi_name       text,
  add column if not exists whatsapp       text,
  add column if not exists fssai          text,
  add column if not exists banner         text,
  add column if not exists max_days_ahead int  not null default 7;
do $$ begin
  alter table shop_settings add constraint shop_whatsapp_ok check (whatsapp is null or whatsapp ~ '^[6-9][0-9]{9}$');
  alter table shop_settings add constraint shop_fssai_ok    check (fssai is null or fssai ~ '^[0-9]{14}$');
  alter table shop_settings add constraint shop_days_ok     check (max_days_ahead between 0 and 30);
  alter table shop_settings add constraint shop_upi_ok      check (upi_id is null or upi_id ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,32}$');
exception when duplicate_object then null; end $$;

-- ---------- 3. orders, items, dishes, people ----------
alter table orders alter column customer_id drop not null;     -- guest and phone orders have no account
alter table orders
  add column if not exists delivery_date date,
  add column if not exists slot_id    uuid references slots(id) on delete set null,
  add column if not exists slot_name  text,
  add column if not exists slot_start time,
  add column if not exists slot_end   time,
  add column if not exists source     text not null default 'web',
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists paid_via   text,
  add column if not exists upi_collected numeric(10,2),
  add column if not exists guest      boolean not null default false,
  add column if not exists guest_token uuid not null default gen_random_uuid(),
  add column if not exists not_delivered_reason text,
  add column if not exists refund_reason text,
  add column if not exists confirmed_at timestamptz;
update orders set delivery_date = (created_at at time zone 'Asia/Kolkata')::date where delivery_date is null;
alter table orders alter column delivery_date set default ((now() at time zone 'Asia/Kolkata')::date);
alter table orders alter column delivery_date set not null;
update orders set payment_status = 'paid', paid_via = 'cash' where status = 'delivered' and payment_status = 'unpaid';
do $$ begin
  alter table orders add constraint orders_source_ok  check (source in ('web', 'phone', 'whatsapp', 'standing'));
  alter table orders add constraint orders_payment_ok check (payment in ('cod', 'upi_later', 'upi_now'));
  alter table orders add constraint orders_paystat_ok check (payment_status in ('unpaid', 'paid', 'refunded'));
  alter table orders add constraint orders_paidvia_ok check (paid_via is null or paid_via in ('cash', 'upi', 'already_paid', 'monthly_bill'));
exception when duplicate_object then null; end $$;
create unique index if not exists orders_guest_token on orders (guest_token);
create index if not exists orders_day on orders (delivery_date, slot_id);

alter table order_items
  add column if not exists maker_name text,
  add column if not exists packed    boolean not null default false,
  add column if not exists collected boolean not null default false;
update order_items oi set maker_name = split_part(coalesce(p.name, ''), ' ', 1) from profiles p where p.id = oi.maker_id and oi.maker_name is null;

alter table food_items add column if not exists name_ml text;   -- Malayalam name; `qty` now means "max per day"

alter table profiles
  add column if not exists language       text,
  add column if not exists pickup_address text,
  add column if not exists pickup_lat     double precision,
  add column if not exists pickup_lng     double precision;
do $$ begin
  alter table profiles add constraint profiles_lang_ok check (language is null or language in ('en', 'ml'));
exception when duplicate_object then null; end $$;

create table if not exists cutoff_runs (
  day date not null, slot_id uuid not null, ran_at timestamptz not null default now(), confirmed int not null default 0,
  primary key (day, slot_id)
);

-- ---------- 4. small helpers ----------
create or replace function today_ist() returns date language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;
create or replace function now_ist_time() returns time language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::time $$;

-- how many of a dish are already ordered for a delivery date
create or replace function item_ordered(p_item uuid, p_date date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(oi.qty), 0)::int from order_items oi join orders o on o.id = oi.order_id
  where oi.item_id = p_item and o.delivery_date = p_date and o.status not in ('cancelled', 'rejected')
$$;

-- "Only 9 left today" for every dish on the menu
create or replace function menu_remaining(p_date date default null) returns table (item_id uuid, remaining int)
language sql stable security definer set search_path = public as $$
  select f.id, greatest(f.qty - item_ordered(f.id, coalesce(p_date, today_ist())), 0)
  from food_items f where f.approval = 'approved' and f.available
$$;

-- ---------- 5. creating orders ----------
drop function if exists place_order(jsonb, uuid, text);
drop function if exists _restock(uuid);

create or replace function _create_order(
  p_customer uuid, p_name text, p_phone text, p_house text, p_street text, p_landmark text, p_area uuid,
  p_lat double precision, p_lng double precision, p_items jsonb, p_note text, p_date date, p_slot uuid,
  p_payment text, p_source text, p_staff boolean
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s shop_settings; sl slots; area delivery_areas; fi food_items; r record;
  sub numeric := 0; oid uuid := gen_random_uuid(); ono bigint; tok uuid; tot numeric;
  d date := coalesce(p_date, today_ist()); st order_status := 'placed'; past_cut boolean; left_ int; m record;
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
  if past_cut then st := 'confirmed'; end if;                      -- a phone order taken after cutoff goes straight to the kitchen

  select * into area from delivery_areas where id = p_area and active;
  if not found then raise exception 'Sorry, we do not deliver to this area'; end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Your cart is empty'; end if;
  for r in select (e->>'item_id')::uuid item_id, sum((e->>'qty')::int)::int qty from jsonb_array_elements(p_items) e group by 1 order by 1 loop
    if r.qty < 1 or r.qty > 200 then raise exception 'Invalid quantity'; end if;
    select * into fi from food_items where id = r.item_id for update;          -- serialises orders for the same dish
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
  returning order_no, guest_token into ono, tok;

  for r in select (e->>'item_id')::uuid item_id, sum((e->>'qty')::int)::int qty from jsonb_array_elements(p_items) e group by 1 order by 1 loop
    select * into fi from food_items where id = r.item_id;
    insert into order_items (order_id, item_id, maker_id, maker_name, name, price, qty, unit)
    values (oid, fi.id, fi.maker_id, (select split_part(coalesce(name, ''), ' ', 1) from profiles where id = fi.maker_id), fi.name, fi.price, r.qty, fi.unit);
  end loop;

  if st = 'confirmed' then                                          -- the cooking list already went out: tell the makers about this one
    for m in select distinct maker_id from order_items where order_id = oid loop
      perform notify(m.maker_id, 'new_order', 'Added to today''s cooking list: order #' || ono, sl.name, '/maker');
    end loop;
  end if;
  return jsonb_build_object('id', oid, 'order_no', ono, 'total', tot, 'token', tok, 'status', st, 'delivery_date', d);
end $$;

-- logged-in customer, using a saved address
create or replace function place_order(p_items jsonb, p_address_id uuid, p_note text default null, p_date date default null,
                                       p_slot uuid default null, p_payment text default 'cod') returns jsonb
language plpgsql security definer set search_path = public as $$
declare prof profiles; addr addresses; slot_ uuid := p_slot;
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  select * into prof from profiles where id = auth.uid();
  if prof.blocked then raise exception 'Your account is blocked. Please contact the shop.'; end if;
  if prof.phone is null or coalesce(trim(prof.name), '') = '' then raise exception 'Please add your name and phone number first'; end if;
  select * into addr from addresses where id = p_address_id and user_id = auth.uid();
  if not found then raise exception 'Please choose a delivery address'; end if;
  if slot_ is null then select id into slot_ from slots where active and kind <> 'hotel' order by sort limit 1; end if;
  return _create_order(auth.uid(), prof.name, prof.phone, addr.house, addr.street, addr.landmark, addr.area_id, addr.lat, addr.lng,
                       p_items, p_note, p_date, slot_, p_payment, 'web', false);
end $$;

-- guest checkout: no account needed
create or replace function place_guest_order(p_items jsonb, p_name text, p_phone text, p_house text, p_street text, p_landmark text,
                                             p_area uuid, p_lat double precision, p_lng double precision, p_note text,
                                             p_date date, p_slot uuid, p_payment text default 'cod') returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  -- simple abuse limits: max 3 open guest orders per phone, and a cap on guest orders across the shop
  if (select count(*) from orders where guest and customer_phone = p_phone and status in ('placed', 'confirmed') and created_at > now() - interval '2 days') >= 3 then
    raise exception 'You already have 3 open orders. Please call or WhatsApp us to order more.'; end if;
  if (select count(*) from orders where guest and created_at > now() - interval '10 minutes') >= 40 then
    raise exception 'We are getting a lot of orders right now. Please try again in a few minutes.'; end if;
  return _create_order(null, p_name, p_phone, p_house, p_street, p_landmark, p_area, p_lat, p_lng, p_items, p_note, p_date, p_slot, p_payment, 'web', false);
end $$;

-- admin enters a phone / WhatsApp order (links it to the customer's account if their phone matches one)
create or replace function admin_create_order(p_name text, p_phone text, p_house text, p_street text, p_landmark text, p_area uuid,
                                              p_items jsonb, p_note text, p_date date, p_slot uuid, p_payment text default 'cod',
                                              p_source text default 'phone') returns jsonb
language plpgsql security definer set search_path = public as $$
declare cust uuid;
begin
  if not has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  if p_source not in ('phone', 'whatsapp') then raise exception 'Invalid source'; end if;
  select id into cust from profiles where phone = p_phone and not blocked limit 1;
  return _create_order(cust, p_name, p_phone, p_house, p_street, p_landmark, p_area, null, null, p_items, p_note, p_date, p_slot, p_payment, p_source, true);
end $$;

-- private tracking page for guests (the token is in their link)
create or replace function track_order(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where guest_token = p_token;
  if not found then return null; end if;
  return jsonb_build_object(
    'order', to_jsonb(o) - 'customer_id' - 'delivery_boy_id' - 'area_id' - 'slot_id' - 'cash_settled' - 'settled_at' - 'guest_token',
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'qty', qty, 'price', price, 'unit', unit, 'maker_name', maker_name, 'prep', prep) order by name), '[]')
              from order_items where order_id = o.id),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'status', status, 'note', note, 'created_at', created_at) order by id), '[]')
               from order_events where order_id = o.id),
    'boy', case when o.delivery_boy_id is not null and o.status::text in ('picked_up', 'out_for_delivery')
                then (select jsonb_build_object('name', split_part(name, ' ', 1), 'phone', phone) from profiles where id = o.delivery_boy_id) end);
end $$;

create or replace function cancel_guest_order(p_token uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare o orders; sl slots;
begin
  select * into o from orders where guest_token = p_token for update;
  if not found then raise exception 'Order not found'; end if;
  select * into sl from slots where id = o.slot_id;
  if o.status <> 'placed' or (o.delivery_date = today_ist() and now_ist_time() >= coalesce(sl.cutoff_time, '00:00')) then
    raise exception 'The cutoff has passed, so this order is already being cooked. Please call us.'; end if;
  update orders set status = 'cancelled', cancel_reason = coalesce(nullif(trim(p_reason), ''), 'Cancelled by customer') where id = o.id;
end $$;

-- ---------- 6. cancelling, assigning, paying ----------
create or replace function cancel_order(p_order uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare o orders; sl slots; _admin boolean := has_role(auth.uid(), 'admin');
begin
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

create or replace function admin_reject_order(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Please give a reason'; end if;
  update orders set status = 'rejected', reject_reason = trim(p_reason) where id = p_order and status = 'placed';
  if not found then raise exception 'Only orders that are still Placed can be rejected'; end if;
end $$;

create or replace function assign_delivery(p_order uuid, p_boy uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  if not has_role(p_boy, 'delivery') then raise exception 'That user is not a delivery boy'; end if;
  update orders set delivery_boy_id = p_boy
  where id = p_order and status::text in ('placed', 'confirmed', 'cooking', 'ready', 'picked_up', 'out_for_delivery', 'not_delivered');
  if not found then raise exception 'This order is already finished'; end if;
end $$;

-- give a whole day's (or slot's) run to one delivery boy
create or replace function admin_assign_run(p_date date, p_slot uuid, p_boy uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  if not has_role(p_boy, 'delivery') then raise exception 'That user is not a delivery boy'; end if;
  update orders set delivery_boy_id = p_boy
  where delivery_date = p_date and (p_slot is null or slot_id = p_slot) and status::text in ('placed', 'confirmed', 'cooking', 'ready');
  get diagnostics n = row_count; return n;
end $$;

create or replace function admin_mark_paid(p_order uuid, p_via text default 'upi') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  if p_via not in ('cash', 'upi', 'already_paid', 'monthly_bill') then raise exception 'Invalid payment type'; end if;
  update orders set payment_status = 'paid', paid_via = coalesce(paid_via, p_via) where id = p_order and payment_status = 'unpaid';
  if not found then raise exception 'This order is already paid or refunded'; end if;
  perform log_activity('order_marked_paid', 'order', p_order::text, jsonb_build_object('via', p_via));
end $$;

create or replace function admin_refund(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Please give a reason'; end if;
  update orders set status = 'refunded', payment_status = 'refunded', refund_reason = trim(p_reason) where id = p_order and status::text = 'delivered';
  if not found then raise exception 'Only delivered orders can be refunded'; end if;
end $$;

-- not delivered → try again
create or replace function admin_retry_delivery(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  update orders set status = 'out_for_delivery', not_delivered_reason = null where id = p_order and status::text = 'not_delivered';
  if not found then raise exception 'Only orders marked Not delivered can be retried'; end if;
end $$;

create or replace function admin_set_pickup(p_user uuid, p_address text, p_lat double precision, p_lng double precision) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  update profiles set pickup_address = nullif(trim(p_address), ''), pickup_lat = p_lat, pickup_lng = p_lng where id = p_user;
end $$;

-- ---------- 7. cutoff: confirm orders + send each maker a cooking list ----------
create or replace function run_due_cutoffs() returns int
language plpgsql security definer set search_path = public as $$
declare sl slots; n int; total int := 0; m record; d date := today_ist();
begin
  perform pg_advisory_xact_lock(hashtext('kadiveetta_cutoff'));     -- one run at a time, so lists are sent once
  for sl in select * from slots s where s.active and s.cutoff_time <= now_ist_time()
             and not exists (select 1 from cutoff_runs c where c.day = d and c.slot_id = s.id) loop
    update orders set status = 'confirmed', confirmed_at = now() where delivery_date = d and slot_id = sl.id and status = 'placed';
    get diagnostics n = row_count;
    insert into cutoff_runs (day, slot_id, confirmed) values (d, sl.id, n) on conflict do nothing;
    total := total + n;
    if n > 0 then
      for m in select oi.maker_id, string_agg(x.nm || ' × ' || x.q, ', ' order by x.nm) txt
               from (select oi2.maker_id, oi2.name nm, sum(oi2.qty) q from order_items oi2 join orders o on o.id = oi2.order_id
                     where o.delivery_date = d and o.slot_id = sl.id and o.status = 'confirmed' group by 1, 2) x
               join (select distinct maker_id from order_items) oi on oi.maker_id = x.maker_id group by oi.maker_id loop
        perform notify(m.maker_id, 'cooking_list', 'Cooking list: ' || sl.name || ' ' || to_char(sl.start_time, 'FMHH12:MI AM'), m.txt, '/maker');
      end loop;
      perform notify_admins('cutoff', 'Cutoff: ' || n || ' orders confirmed for ' || sl.name, 'Cooking lists sent to makers', '/admin');
    end if;
  end loop;
  return total;
end $$;

-- run it every 5 minutes if pg_cron is available (the app also runs it whenever staff open their screens)
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('kadiveetta-cutoff', '*/5 * * * *', 'select public.run_due_cutoffs()');
exception when others then raise notice 'pg_cron not available (%), cutoffs will run when staff open the app', sqlerrm;
end $$;

-- ---------- 8. maker: cooking list, packing list, batch buttons ----------
drop view if exists maker_queue;
drop function if exists admin_accept_order(uuid, timestamptz);

create or replace function maker_day(p_date date default null)
returns table (item_id uuid, order_id uuid, order_no bigint, first_name text, area text, slot_id uuid, slot_name text, slot_start time,
               order_status order_status, name text, name_ml text, qty int, unit item_unit, prep prep_status, packed boolean, locked boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  -- makers see the order number, first name and area only: never the phone or full address
  return query
  select oi.id, o.id, o.order_no, split_part(o.customer_name, ' ', 1), o.area_name, o.slot_id, o.slot_name, o.slot_start, o.status,
         oi.name, f.name_ml, oi.qty, oi.unit, oi.prep, oi.packed,
         (o.delivery_date < today_ist() or (o.delivery_date = today_ist() and now_ist_time() >= coalesce(sl.cutoff_time, '00:00')))
  from order_items oi join orders o on o.id = oi.order_id
  left join food_items f on f.id = oi.item_id left join slots sl on sl.id = o.slot_id
  where oi.maker_id = auth.uid() and o.delivery_date = coalesce(p_date, today_ist())
    and o.status::text in ('placed', 'confirmed', 'cooking', 'ready', 'picked_up', 'out_for_delivery', 'delivered')
  order by o.slot_start, o.order_no, oi.name;
end $$;

-- recompute an order's status from its items (any started → cooking, all ready → ready)
create or replace function _order_from_items(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update orders o set status = 'cooking' where o.id = p_order and o.status = 'confirmed'
    and exists (select 1 from order_items where order_id = o.id and prep <> 'pending');
  update orders o set status = 'ready' where o.id = p_order and o.status in ('confirmed', 'cooking')
    and not exists (select 1 from order_items where order_id = o.id and prep <> 'ready');
end $$;

-- "Started cooking" / "Ready for pickup" for all of this maker's dishes in one slot
create or replace function maker_set_batch(p_date date, p_slot uuid, p_to prep_status) returns int
language plpgsql security definer set search_path = public as $$
declare n int; oid uuid;
begin
  if not has_role(auth.uid(), 'maker') then raise exception 'Food makers only'; end if;
  if p_to = 'pending' then raise exception 'Invalid'; end if;
  update order_items oi set prep = p_to
  from orders o
  where o.id = oi.order_id and oi.maker_id = auth.uid() and o.delivery_date = p_date and o.slot_id is not distinct from p_slot
    and o.status in ('confirmed', 'cooking', 'ready')
    and (case when p_to = 'cooking' then oi.prep = 'pending' else oi.prep in ('pending', 'cooking') end);
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Nothing to update: orders unlock at the cutoff time'; end if;
  for oid in select distinct o.id from orders o join order_items oi on oi.order_id = o.id
             where oi.maker_id = auth.uid() and o.delivery_date = p_date and o.slot_id is not distinct from p_slot loop
    perform _order_from_items(oid);
  end loop;
  return n;
end $$;

-- per-dish control (kept for flexibility)
drop function if exists maker_set_prep(uuid, prep_status);
create or replace function maker_set_prep(p_order_item uuid, p_prep prep_status) returns void
language plpgsql security definer set search_path = public as $$
declare oi order_items; o orders;
begin
  select * into oi from order_items where id = p_order_item and maker_id = auth.uid();
  if not found then raise exception 'Not your item'; end if;
  select * into o from orders where id = oi.order_id for update;
  if o.status not in ('confirmed', 'cooking', 'ready') then raise exception 'This order unlocks at the cutoff time'; end if;
  if p_prep = 'pending' then raise exception 'Invalid'; end if;
  update order_items set prep = p_prep where id = p_order_item;
  perform _order_from_items(o.id);
end $$;

create or replace function maker_set_packed(p_order uuid, p_packed boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update order_items set packed = p_packed where order_id = p_order and maker_id = auth.uid();
  if not found then raise exception 'Not your order'; end if;
end $$;

-- ---------- 9. delivery run ----------
drop function if exists delivery_mark_picked_up(uuid);
drop function if exists delivery_mark_delivered(uuid, numeric);

-- step 1: what to collect from each maker's house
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
                    and o2.status::text in ('confirmed', 'cooking', 'ready', 'picked_up', 'out_for_delivery') group by oi2.name) t),
         count(distinct o.id), bool_and(oi.prep = 'ready'), bool_and(oi.collected)
  from order_items oi join orders o on o.id = oi.order_id join profiles p on p.id = oi.maker_id
  where o.delivery_boy_id = auth.uid() and o.delivery_date = coalesce(p_date, today_ist())
    and o.status::text in ('confirmed', 'cooking', 'ready', 'picked_up', 'out_for_delivery')
  group by p.id
  order by bool_and(oi.collected), p.pickup_address nulls last, p.name;
end $$;

-- tick "Collected" at a maker's house: their ready dishes are collected; an order is Picked up once every maker's part is collected
create or replace function delivery_collect(p_date date, p_maker uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int; oid uuid;
begin
  update order_items oi set collected = true from orders o
  where o.id = oi.order_id and o.delivery_boy_id = auth.uid() and o.delivery_date = p_date and oi.maker_id = p_maker
    and oi.prep = 'ready' and not oi.collected and o.status in ('cooking', 'ready');
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Nothing ready to collect here yet'; end if;
  for oid in select o.id from orders o where o.delivery_boy_id = auth.uid() and o.delivery_date = p_date and o.status = 'ready'
             and not exists (select 1 from order_items where order_id = o.id and not collected) loop
    update orders set status = 'picked_up' where id = oid;
  end loop;
  return n;
end $$;

-- step 2 starts: everything collected goes "out for delivery"
create or replace function delivery_start_run(p_date date) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update orders set status = 'out_for_delivery' where delivery_boy_id = auth.uid() and delivery_date = p_date and status::text = 'picked_up';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Collect the food from the makers first'; end if;
  return n;
end $$;

create or replace function delivery_mark_delivered(p_order uuid, p_paid_via text, p_amount numeric default null) returns void
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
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
  if coalesce(trim(p_reason), '') = '' then raise exception 'Choose a reason'; end if;
  update orders set status = 'not_delivered', not_delivered_reason = trim(p_reason)
  where id = p_order and delivery_boy_id = auth.uid() and status::text in ('picked_up', 'out_for_delivery');
  if not found then raise exception 'This order is not out for delivery'; end if;
end $$;

-- ---------- 10. daily report ----------
create or replace function daily_report(p_date date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := coalesce(p_date, today_ist());
begin
  if not has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'date', d,
    'by_status', (select coalesce(jsonb_object_agg(s, c), '{}') from (select status::text s, count(*) c from orders where delivery_date = d group by 1) x),
    'sales', (select coalesce(sum(total), 0) from orders where delivery_date = d and status::text in ('delivered')),
    'booked', (select coalesce(sum(total), 0) from orders where delivery_date = d and status::text not in ('cancelled', 'rejected', 'refunded')),
    'cash', (select coalesce(sum(cash_collected), 0) from orders where delivery_date = d and status::text = 'delivered'),
    'upi', (select coalesce(sum(upi_collected), 0) from orders where delivery_date = d and status::text = 'delivered')
           + (select coalesce(sum(total), 0) from orders where delivery_date = d and status::text = 'delivered' and paid_via = 'already_paid'),
    'unpaid', (select coalesce(sum(total), 0) from orders where delivery_date = d and status::text = 'delivered' and payment_status = 'unpaid'),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'qty', q, 'value', v) order by q desc), '[]') from (
               select oi.name, sum(oi.qty) q, sum(oi.qty * oi.price) v from order_items oi join orders o on o.id = oi.order_id
               where o.delivery_date = d and o.status::text not in ('cancelled', 'rejected') group by oi.name) x),
    'makers', (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'pieces', q, 'value', v) order by v desc), '[]') from (
               select coalesce(p.name, oi.maker_name) n, sum(oi.qty) q, sum(oi.qty * oi.price) v from order_items oi join orders o on o.id = oi.order_id
               left join profiles p on p.id = oi.maker_id
               where o.delivery_date = d and o.status::text not in ('cancelled', 'rejected') group by 1) x),
    'slots', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(slot_name, '—'), 'orders', c) order by st), '[]') from (
               select slot_name, min(slot_start) st, count(*) c from orders where delivery_date = d and status::text not in ('cancelled', 'rejected') group by 1) x),
    'not_delivered', (select count(*) from orders where delivery_date = d and status::text = 'not_delivered')
  );
end $$;

-- ---------- 11. order trigger: timeline, notifications (guests have no account), activity ----------
create or replace function orders_after_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare label text := replace(new.status::text, '_', ' ');
begin
  new.updated_at := now();
  if new.status is distinct from old.status then
    insert into order_events (order_id, status, note, actor_id)
    values (new.id, new.status, coalesce(new.reject_reason, new.cancel_reason, new.not_delivered_reason, new.refund_reason), auth.uid());
    perform log_activity(
      case new.status::text when 'confirmed' then 'order_confirmed' when 'rejected' then 'order_rejected' when 'cancelled' then 'order_cancelled'
                            when 'not_delivered' then 'order_not_delivered' when 'refunded' then 'order_refunded' else 'order_status_changed' end,
      'order', new.id::text,
      jsonb_build_object('order_no', new.order_no, 'from', old.status, 'to', new.status,
                         'reason', coalesce(new.reject_reason, new.cancel_reason, new.not_delivered_reason, new.refund_reason)));
    if new.customer_id is not null then
      perform notify(new.customer_id, 'order_' || new.status::text, 'Order #' || new.order_no || ' is ' || label,
        coalesce(new.reject_reason, new.cancel_reason, new.not_delivered_reason, new.refund_reason), '/orders/' || new.id);
    end if;
    if new.status::text = 'ready' then
      perform notify_admins('order_ready', 'Order #' || new.order_no || ' is ready', null, '/admin/orders/' || new.id);
      if new.delivery_boy_id is not null then
        perform notify(new.delivery_boy_id, 'order_ready', 'Order #' || new.order_no || ' ready for pickup', null, '/delivery'); end if;
    elsif new.status::text = 'cancelled' then
      perform notify_admins('order_cancelled', 'Order #' || new.order_no || ' cancelled', new.cancel_reason, '/admin/orders/' || new.id);
      if new.delivery_boy_id is not null then
        perform notify(new.delivery_boy_id, 'order_cancelled', 'Order #' || new.order_no || ' cancelled', null, '/delivery'); end if;
    elsif new.status::text = 'not_delivered' then
      perform notify_admins('order_not_delivered', 'Order #' || new.order_no || ' not delivered', new.not_delivered_reason, '/admin/orders/' || new.id);
    end if;
  end if;
  if new.delivery_boy_id is distinct from old.delivery_boy_id and new.delivery_boy_id is not null then
    perform log_activity('order_assigned', 'order', new.id::text, jsonb_build_object('order_no', new.order_no, 'delivery_boy', new.delivery_boy_id));
    perform notify(new.delivery_boy_id, 'order_assigned', 'Order #' || new.order_no || ' assigned to you', new.area_name, '/delivery');
  end if;
  if new.cash_settled and not old.cash_settled then
    perform log_activity('cash_settled', 'order', new.id::text,
      jsonb_build_object('order_no', new.order_no, 'amount', new.cash_collected, 'delivery_boy', new.delivery_boy_id));
  end if;
  return new;
end $$;

-- ---------- 12. who can read what ----------
alter table slots enable row level security;
alter table cutoff_runs enable row level security;
drop policy if exists slots_read on slots;       create policy slots_read  on slots for select to anon, authenticated using (true);
drop policy if exists slots_admin on slots;      create policy slots_admin on slots for all to authenticated using (has_role(auth.uid(), 'admin')) with check (has_role(auth.uid(), 'admin'));

-- the menu is public (guests can browse and order without logging in)
drop policy if exists food_read_anon on food_items;      create policy food_read_anon     on food_items     for select to anon using (approval = 'approved' and available);
drop policy if exists cats_read_anon on categories;      create policy cats_read_anon     on categories     for select to anon using (true);
drop policy if exists areas_read_anon on delivery_areas; create policy areas_read_anon    on delivery_areas for select to anon using (active);
drop policy if exists settings_read_anon on shop_settings; create policy settings_read_anon on shop_settings for select to anon using (true);

grant select on food_items, categories, delivery_areas, shop_settings, slots to anon;
grant select on slots to authenticated;
grant insert, update, delete on slots to authenticated;           -- RLS: admin only
revoke all on cutoff_runs from public, anon, authenticated;
grant update (language) on profiles to authenticated;

-- functions: nothing is callable unless listed here
revoke all on function today_ist(), now_ist_time(), item_ordered(uuid, date), menu_remaining(date),
  _create_order(uuid, text, text, text, text, text, uuid, double precision, double precision, jsonb, text, date, uuid, text, text, boolean),
  place_order(jsonb, uuid, text, date, uuid, text), place_guest_order(jsonb, text, text, text, text, text, uuid, double precision, double precision, text, date, uuid, text),
  admin_create_order(text, text, text, text, text, uuid, jsonb, text, date, uuid, text, text), track_order(uuid), cancel_guest_order(uuid, text),
  cancel_order(uuid, text), admin_reject_order(uuid, text), assign_delivery(uuid, uuid), admin_assign_run(date, uuid, uuid),
  admin_mark_paid(uuid, text), admin_refund(uuid, text), admin_retry_delivery(uuid), admin_set_pickup(uuid, text, double precision, double precision),
  run_due_cutoffs(), maker_day(date), _order_from_items(uuid), maker_set_batch(date, uuid, prep_status), maker_set_prep(uuid, prep_status),
  maker_set_packed(uuid, boolean), delivery_pickups(date), delivery_collect(date, uuid), delivery_start_run(date),
  delivery_mark_delivered(uuid, text, numeric), delivery_not_delivered(uuid, text), daily_report(date)
from public, anon, authenticated;

grant execute on function today_ist(), now_ist_time(), menu_remaining(date), track_order(uuid), cancel_guest_order(uuid, text),
  place_guest_order(jsonb, text, text, text, text, text, uuid, double precision, double precision, text, date, uuid, text)
to anon, authenticated;
grant execute on function place_order(jsonb, uuid, text, date, uuid, text),
  admin_create_order(text, text, text, text, text, uuid, jsonb, text, date, uuid, text, text),
  cancel_order(uuid, text), admin_reject_order(uuid, text), assign_delivery(uuid, uuid), admin_assign_run(date, uuid, uuid),
  admin_mark_paid(uuid, text), admin_refund(uuid, text), admin_retry_delivery(uuid), admin_set_pickup(uuid, text, double precision, double precision),
  run_due_cutoffs(), maker_day(date), maker_set_batch(date, uuid, prep_status), maker_set_prep(uuid, prep_status), maker_set_packed(uuid, boolean),
  delivery_pickups(date), delivery_collect(date, uuid), delivery_start_run(date), delivery_mark_delivered(uuid, text, numeric),
  delivery_not_delivered(uuid, text), daily_report(date)
to authenticated;

-- live updates for the new screens
do $$ begin
  alter publication supabase_realtime add table slots;
exception when others then null; end $$;
