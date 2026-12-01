-- =====================================================================================
-- kadiveetta DEMO DATA  (run in the Supabase SQL editor, after migrations 001-004)
--
-- Creates fake makers, delivery boys and customers (with logins), dishes, 14 days of order
-- history, today's live orders in every status, earnings, cash to settle, notifications and
-- an activity log, so every screen has something to show.
--
-- SAFETY
--  * Demo accounts all share one password (set below). It is public in this repo, so demo
--    logins STOP WORKING after `demo.valid_days` (default 14) even if you forget to remove them.
--  * The "Demo Admin" account cannot log in at all; it only exists so the activity log has an actor.
--  * While demo data exists, real customers can see/order the demo dishes. Remove it before launch:
--    run supabase/demo/remove_demo.sql.
--  * Your own account, settings, areas and real data are never changed. Push alerts are NOT sent for demo rows.
--  * Everything runs in one transaction: if anything fails, nothing is changed.
-- =====================================================================================

create extension if not exists pgcrypto with schema extensions;

select set_config('demo.password',   'Demo@1234', false);   -- <- change the shared demo password here if you like
select set_config('demo.valid_days', '14',        false);

-- ---------- helpers (dropped again at the end) ----------
create or replace function public._demo_uid(p_handle text) returns uuid language sql stable as
$$ select id from auth.users where email = p_handle || '@demo.kadiveetta.test' $$;

create or replace function public._demo_item(p_name text) returns uuid language sql stable as
$$ select f.id from food_items f join auth.users u on u.id = f.maker_id
   where u.email like '%@demo.kadiveetta.test' and f.name = p_name limit 1 $$;

create or replace function public._demo_photo(p_emoji text, p_c1 text, p_c2 text) returns text language sql immutable as
$$ select 'data:image/svg+xml;base64,' || replace(encode(convert_to(
   '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="'
   || p_c1 || '"/><stop offset="1" stop-color="' || p_c2 || '"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/>'
   || '<text x="200" y="195" font-size="130" text-anchor="middle">' || p_emoji || '</text></svg>', 'UTF8'), 'base64'), E'\n', '') $$;

create or replace function public._demo_log(p_actor uuid, p_action text, p_entity text, p_entity_id text, p_details jsonb, p_ts timestamptz)
returns void language sql as
$$ insert into activity_log (actor_id, actor_name, actor_role, action, entity, entity_id, details, created_at)
   select p_actor, p.name, coalesce(r.role::text, 'system'), p_action, p_entity, p_entity_id, p_details, p_ts
   from (select 1) x left join profiles p on p.id = p_actor left join user_roles r on r.user_id = p_actor $$;

create or replace function public._demo_notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text, p_ts timestamptz)
returns void language sql as
$$ insert into notifications (user_id, kind, title, body, link, read, created_at)
   select p_user, p_kind, p_title, p_body, p_link, p_ts < now() - interval '3 hours', p_ts where p_user is not null $$;

-- one complete order with its timeline, prep states, activity log rows and (optionally) notifications
create or replace function public._demo_mk_order(
  p_cust text, p_status order_status, p_created timestamptz, p_lines jsonb,
  p_boy text default null, p_reason text default null, p_note text default null,
  p_settled boolean default false, p_notify boolean default false, p_admin_cancel boolean default false,
  p_payment text default 'cod', p_source text default 'web', p_date date default null
) returns uuid language plpgsql as $f$
declare
  v_now timestamptz := now();
  v_c uuid := public._demo_uid(p_cust);
  v_boy uuid := public._demo_uid(p_boy);
  v_admin uuid := public._demo_uid('admin');
  v_cp profiles; v_ad addresses; v_area delivery_areas; fi food_items; v_slot slots;
  v_oid uuid := gen_random_uuid(); v_no bigint;
  v_sub numeric := 0; v_total numeric; l jsonb; idx int := 0;
  v_first_maker uuid; v_last_maker uuid;
  v_st order_status[] := array['placed']::order_status[]; v_off int[] := array[0]; v_act uuid[] := array[v_c];
  j int := floor(random() * 4)::int;
  v_s text := p_status::text;
  v_after_ready boolean := p_status::text in ('ready', 'picked_up', 'out_for_delivery', 'delivered', 'not_delivered');
  v_collected boolean := p_status::text in ('picked_up', 'out_for_delivery', 'delivered', 'not_delivered');
  v_has_boy boolean;
  v_deliv timestamptz; v_settled_at timestamptz; v_last timestamptz; v_conf timestamptz; v_paid boolean; v_via text;
  v_admins uuid[]; a uuid; i int; v_ts timestamptz; oi order_items; r record; v_acc_ts timestamptz;
begin
  v_has_boy := v_boy is not null and v_s in ('confirmed', 'cooking', 'ready', 'picked_up', 'out_for_delivery', 'delivered', 'not_delivered');
  select * into v_cp from profiles where id = v_c;
  select * into v_ad from addresses where user_id = v_c order by created_at limit 1;
  select * into v_area from delivery_areas where id = v_ad.area_id;
  select * into v_slot from slots where kind <> 'hotel' order by sort limit 1;

  for l in select * from jsonb_array_elements(p_lines) loop
    select * into fi from food_items where id = public._demo_item(l->>'name');
    if fi.id is null then raise exception 'demo dish not found: %', l->>'name'; end if;
    idx := idx + 1; v_sub := v_sub + fi.price * (l->>'qty')::int;
    if idx = 1 then v_first_maker := fi.maker_id; end if; v_last_maker := fi.maker_id;
  end loop;
  v_total := v_sub + v_area.charge;

  -- timeline (placed → confirmed at cutoff → cooking → ready → picked up → out for delivery → delivered)
  if v_s = 'cancelled' then
    if p_admin_cancel then
      v_st := v_st || array['confirmed', 'cancelled']::order_status[]; v_off := v_off || array[3 + j, 14 + j]; v_act := v_act || array[null, v_admin]::uuid[];
    else
      v_st := v_st || 'cancelled'::order_status; v_off := v_off || (6 + j); v_act := v_act || v_c;
    end if;
  else
    if v_s <> 'placed' then v_st := v_st || 'confirmed'::order_status; v_off := v_off || (3 + j); v_act := v_act || null::uuid; end if;
    if v_s in ('cooking', 'ready', 'picked_up', 'out_for_delivery', 'delivered', 'not_delivered') then v_st := v_st || 'cooking'::order_status; v_off := v_off || (9 + j); v_act := v_act || v_first_maker; end if;
    if v_after_ready then v_st := v_st || 'ready'::order_status; v_off := v_off || (28 + j); v_act := v_act || v_last_maker; end if;
    if v_collected then v_st := v_st || 'picked_up'::order_status; v_off := v_off || (38 + j); v_act := v_act || v_boy; end if;
    if v_s in ('out_for_delivery', 'delivered', 'not_delivered') then v_st := v_st || 'out_for_delivery'::order_status; v_off := v_off || (42 + j); v_act := v_act || v_boy; end if;
    if v_s = 'delivered' then v_st := v_st || 'delivered'::order_status; v_off := v_off || (55 + j); v_act := v_act || v_boy; end if;
    if v_s = 'not_delivered' then v_st := v_st || 'not_delivered'::order_status; v_off := v_off || (55 + j); v_act := v_act || v_boy; end if;
  end if;
  v_last := least(p_created + v_off[array_length(v_off, 1)] * interval '1 minute', v_now);
  if v_s = 'delivered' then v_deliv := v_last; end if;
  if array_length(v_off, 1) > 1 and v_st[2] = 'confirmed' then v_conf := least(p_created + v_off[2] * interval '1 minute', v_now); end if;
  v_settled_at := case when p_settled and v_deliv is not null and p_payment = 'cod' then least(v_deliv + interval '15 hours', v_now) end;
  v_paid := v_s = 'delivered' or (p_payment = 'upi_now' and v_s not in ('placed', 'cancelled'));
  v_via := case when not v_paid then null when p_payment = 'cod' then 'cash' when p_payment = 'upi_later' then 'upi' else 'already_paid' end;

  insert into orders (id, customer_id, status, customer_name, customer_phone, house, street, landmark, area_id, area_name, lat, lng, note,
                      subtotal, delivery_charge, total, payment, payment_status, paid_via, cash_collected, upi_collected,
                      cancel_reason, not_delivered_reason, delivery_boy_id, cash_settled, settled_at, delivered_at,
                      delivery_date, slot_id, slot_name, slot_start, slot_end, source, confirmed_at, created_at, updated_at)
  values (v_oid, v_c, p_status, v_cp.name, v_cp.phone, v_ad.house, v_ad.street, v_ad.landmark, v_area.id, v_area.name, v_ad.lat, v_ad.lng, p_note,
          v_sub, v_area.charge, v_total, p_payment, case when v_paid then 'paid' else 'unpaid' end, v_via,
          case when v_s = 'delivered' and p_payment = 'cod' then v_total end, case when v_s = 'delivered' and p_payment = 'upi_later' then v_total end,
          case when v_s = 'cancelled' then p_reason end, case when v_s = 'not_delivered' then p_reason end,
          case when v_has_boy then v_boy end, v_settled_at is not null, v_settled_at, v_deliv,
          coalesce(p_date, (p_created at time zone 'Asia/Kolkata')::date), v_slot.id, v_slot.name, v_slot.start_time, v_slot.end_time, p_source, v_conf,
          p_created, v_last)
  returning order_no into v_no;

  idx := 0;
  for l in select * from jsonb_array_elements(p_lines) loop
    select * into fi from food_items where id = public._demo_item(l->>'name'); idx := idx + 1;
    insert into order_items (order_id, item_id, maker_id, maker_name, name, price, qty, unit, prep, packed, collected)
    values (v_oid, fi.id, fi.maker_id, (select split_part(name, ' ', 1) from profiles where id = fi.maker_id), fi.name, fi.price, (l->>'qty')::int, fi.unit,
            case when v_after_ready then 'ready'
                 when v_s = 'cooking' then (case idx when 1 then 'ready' when 2 then 'cooking' else 'pending' end)
                 else 'pending' end::prep_status,
            v_after_ready, v_collected);
  end loop;

  select coalesce(array_agg(ur.user_id), '{}') into v_admins from user_roles ur
   where ur.role = 'admin' and ur.user_id <> v_admin and ur.user_id not in (select id from auth.users where email like '%@demo.kadiveetta.test');

  for i in 1 .. array_length(v_st, 1) loop
    v_ts := least(p_created + v_off[i] * interval '1 minute', v_now);
    insert into order_events (order_id, status, note, actor_id, created_at)
    values (v_oid, v_st[i], case when v_st[i]::text in ('cancelled', 'not_delivered') then p_reason end, v_act[i], v_ts);

    if v_st[i] = 'placed' then
      perform public._demo_log(v_c, 'order_placed', 'order', v_oid::text, jsonb_build_object('order_no', v_no, 'total', v_total), v_ts);
      if p_notify then foreach a in array v_admins loop perform public._demo_notify(a, 'new_order', 'New order #' || v_no, '₹' || v_total || ' · ' || v_area.name, '/admin/orders/' || v_oid, v_ts); end loop; end if;
    else
      perform public._demo_log(v_act[i],
        case v_st[i]::text when 'confirmed' then 'order_confirmed' when 'cancelled' then 'order_cancelled' when 'not_delivered' then 'order_not_delivered' else 'order_status_changed' end,
        'order', v_oid::text,
        jsonb_build_object('order_no', v_no, 'from', v_st[i-1], 'to', v_st[i], 'reason', case when v_st[i]::text in ('cancelled', 'not_delivered') then p_reason end), v_ts);
      if p_notify then
        perform public._demo_notify(v_c, 'order_' || v_st[i], 'Order #' || v_no || ' is ' || replace(v_st[i]::text, '_', ' '),
                                    case when v_st[i]::text in ('cancelled', 'not_delivered') then p_reason end, '/orders/' || v_oid, v_ts);
      end if;
    end if;

    if v_st[i] = 'confirmed' then
      v_acc_ts := v_ts;
    elsif v_st[i] = 'cooking' then
      for oi in select * from order_items where order_id = v_oid and prep in ('cooking', 'ready') loop
        perform public._demo_log(oi.maker_id, 'item_prep_cooking', 'order_item', oi.id::text, jsonb_build_object('name', oi.name, 'order_id', v_oid), v_ts);
      end loop;
    elsif v_st[i] = 'ready' then
      for oi in select * from order_items where order_id = v_oid and prep = 'ready' loop
        perform public._demo_log(oi.maker_id, 'item_prep_ready', 'order_item', oi.id::text, jsonb_build_object('name', oi.name, 'order_id', v_oid), v_ts);
      end loop;
      if p_notify then
        foreach a in array v_admins loop perform public._demo_notify(a, 'order_ready', 'Order #' || v_no || ' is ready', null, '/admin/orders/' || v_oid, v_ts); end loop;
        if v_has_boy then perform public._demo_notify(v_boy, 'order_ready', 'Order #' || v_no || ' ready for pickup', null, '/delivery', v_ts); end if;
      end if;
    elsif v_st[i] = 'cancelled' and p_notify then
      foreach a in array v_admins loop perform public._demo_notify(a, 'order_cancelled', 'Order #' || v_no || ' cancelled', p_reason, '/admin/orders/' || v_oid, v_ts); end loop;
    elsif v_st[i]::text = 'not_delivered' and p_notify then
      foreach a in array v_admins loop perform public._demo_notify(a, 'order_not_delivered', 'Order #' || v_no || ' not delivered', p_reason, '/admin/orders/' || v_oid, v_ts); end loop;
    end if;
  end loop;

  if v_has_boy and v_acc_ts is not null then
    v_ts := least(v_acc_ts + interval '2 minutes', v_now);
    perform public._demo_log(v_admin, 'order_assigned', 'order', v_oid::text, jsonb_build_object('order_no', v_no, 'delivery_boy', v_boy), v_ts);
    if p_notify then perform public._demo_notify(v_boy, 'order_assigned', 'Order #' || v_no || ' assigned to you', v_area.name, '/delivery', v_ts); end if;
  end if;
  if v_settled_at is not null then
    perform public._demo_log(v_admin, 'cash_settled', 'order', v_oid::text, jsonb_build_object('order_no', v_no, 'amount', v_total, 'delivery_boy', v_boy), v_settled_at);
  end if;
  return v_oid;
end $f$;

-- ===================================== the seed itself =====================================
do $seed$
declare
  v_pw text := current_setting('demo.password');
  v_days int := current_setting('demo.valid_days')::int;
  v_admin uuid; v_id uuid; u record; it record; ad record; i int := 0;
  v_now timestamptz := now();
  v_day0 timestamptz := (date_trunc('day', now() at time zone 'Asia/Kolkata')) at time zone 'Asia/Kolkata';
  v_win interval := now() - ((date_trunc('day', now() at time zone 'Asia/Kolkata')) at time zone 'Asia/Kolkata');
  d int; n int; k int; v_status order_status; v_created timestamptz; v_lines jsonb; v_cust text; v_boy text; v_reason text;
  names text[] := array['Boiled Tapioca (Kappa)','Kappa & Fish Curry','Boiled Peanuts','Boiled Eggs','Boiled Sweet Corn','Pazham Pori','Uzhunnu Vada',
                        'Parippu Vada','Banana Chips','Unniyappam','Kozhukatta','Chicken Cutlet','Egg Puff','Sulaimani Tea'];
  custs text[] := array['priya','rahul','fathima','joseph','meera','suresh'];
  v_real_admins uuid[]; a uuid;
begin
  if to_regclass('public.orders') is null or to_regclass('public.notifications') is null or to_regclass('public.slots') is null then
    raise exception 'Run the migrations (001-006) first.'; end if;
  if exists (select 1 from auth.users where email like '%@demo.kadiveetta.test') then
    raise exception 'Demo data already exists. Run supabase/demo/remove_demo.sql first, then run this again.'; end if;

  -- pause audit/notification/push triggers: history is written by hand with real timestamps
  alter table profiles disable trigger user;   alter table user_roles disable trigger user;
  alter table food_items disable trigger user; alter table orders disable trigger user;
  alter table order_items disable trigger user; alter table notifications disable trigger user;
  alter table delivery_areas disable trigger user; alter table categories disable trigger user;

  perform setseed(0.314);

  -- ---------- users ----------
  for u in select * from (values
      ('admin',   'Demo Admin',      'admin',    '6000000001', false, false),
      ('lakshmi', 'Lakshmi Amma',    'maker',    '6000000011', true,  false),
      ('bindu',   'Bindu Chechi',    'maker',    '6000000012', true,  false),
      ('mary',    'Mary Ammachi',    'maker',    '6000000013', true,  false),
      ('arun',    'Arun Kumar',      'delivery', '6000000031', true,  false),
      ('sreejith','Sreejith P',      'delivery', '6000000032', true,  false),
      ('anil',    'Anil Mathew',     'delivery', '6000000033', true,  false),
      ('priya',   'Priya Nair',      'customer', '6000000021', true,  false),
      ('rahul',   'Rahul Varma',     'customer', '6000000022', true,  false),
      ('fathima', 'Fathima Beevi',   'customer', '6000000023', true,  false),
      ('joseph',  'Joseph Thomas',   'customer', '6000000024', true,  false),
      ('meera',   'Meera Krishnan',  'customer', '6000000025', true,  false),
      ('suresh',  'Suresh Kumar',    'customer', '6000000026', true,  false),
      ('vishnu',  'Vishnu P',        'customer', '6000000027', true,  true)
    ) t(handle, name, role, phone, can_login, blocked)
  loop
    i := i + 1; v_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                            created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change, banned_until)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', u.handle || '@demo.kadiveetta.test',
            extensions.crypt(case when u.can_login then v_pw else gen_random_uuid()::text end, extensions.gen_salt('bf')),
            now(), '{"provider":"email","providers":["email"]}',
            jsonb_build_object('full_name', u.name, 'demo', true, 'email_verified', true),
            now() - interval '30 days', now(), '', '', '', '',
            case when u.can_login then now() + make_interval(days => v_days) else timestamptz '2999-12-31' end);
    if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'identities' and column_name = 'provider_id') then
      insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', u.handle || '@demo.kadiveetta.test', 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now());
    else
      insert into auth.identities (id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', u.handle || '@demo.kadiveetta.test'), 'email', now(), now(), now());
    end if;
    -- the signup trigger normally creates profile + customer role; make sure they exist either way
    insert into profiles (id, email, name) values (v_id, u.handle || '@demo.kadiveetta.test', u.name) on conflict (id) do nothing;
    insert into user_roles (user_id, role) values (v_id, 'customer') on conflict (user_id) do nothing;
    update profiles set name = u.name, phone = u.phone, blocked = u.blocked, on_duty = (u.handle in ('arun','sreejith')),
                        created_at = now() - (30 - i * 2) * interval '1 day' where id = v_id;
    update user_roles set role = u.role::app_role where user_id = v_id;
  end loop;
  v_admin := public._demo_uid('admin');

  -- ---------- delivery areas + categories (existing ones are kept as they are) ----------
  insert into delivery_areas (name, charge, active) values
    ('Town', 20, true), ('Market Road', 30, true), ('Lake View Colony', 40, true), ('Temple Junction', 25, true), ('Beach Road', 60, false)
  on conflict (name) do nothing;
  insert into categories (name, sort) values ('Boiled snacks', 1), ('Fried snacks', 2), ('Sweets', 3), ('Drinks', 4), ('Other', 5)
  on conflict (name) do nothing;

  -- ---------- saved addresses (Kochi-area map pins) ----------
  for ad in select * from (values
      ('priya',  'Home', 'Sree Nilayam',   'Lake Road',     'Near Siva Temple',       'Town',             9.9312, 76.2673),
      ('priya',  'Work', 'Metro Tower, 3rd floor', 'MG Road', 'Opp. Metro station',  'Market Road',      9.9740, 76.2846),
      ('rahul',  'Home', 'Rose Villa',     'Market Road',   'Opposite bus stand',     'Market Road',      9.9398, 76.2602),
      ('fathima','Home', 'Beevi Manzil',   'Mosque Lane',   'Behind Juma Masjid',     'Lake View Colony', 9.9456, 76.2745),
      ('joseph', 'Home', 'St. Mary''s House', 'Church Road', 'Behind St. Mary''s Church', 'Town',        9.9275, 76.2701),
      ('meera',  'Home', 'Krishna Kripa',  'Temple Junction', 'Next to the bakery',   'Temple Junction',  9.9361, 76.2555),
      ('suresh', 'Home', 'Kumar Bhavan',   'Canal Road',    null,                     'Market Road',      null::float8, null::float8),
      ('vishnu', 'Home', 'Vishnu Nivas',   'Park Avenue',   'Near the playground',    'Town',             9.9333, 76.2690)
    ) t(handle, label, house, street, landmark, area, lat, lng)
  loop
    insert into addresses (user_id, label, house, street, landmark, area_id, lat, lng, created_at)
    values (public._demo_uid(ad.handle), ad.label, ad.house, ad.street, ad.landmark, (select id from delivery_areas where name = ad.area), ad.lat, ad.lng, now() - interval '20 days');
  end loop;

  -- ---------- dishes (emoji "photos" are generated pictures, so no files are needed) ----------
  for it in select * from (values
      ('lakshmi','Boiled snacks','Boiled Tapioca (Kappa)','Soft boiled kappa with spicy chammanthi',        50,'plate', 'veg',    25, true, 'approved', null, '🍠','#fde68a','#f59e0b'),
      ('lakshmi','Boiled snacks','Kappa & Fish Curry',    'Kappa with Kerala-style meen curry',            120,'plate', 'non_veg', 4, true, 'approved', null, '🐟','#bfdbfe','#3b82f6'),
      ('lakshmi','Boiled snacks','Boiled Peanuts',        'Hot salted peanuts, straight from the pot',      20,'packet','veg',    40, true, 'approved', null, '🥜','#fed7aa','#c2410c'),
      ('lakshmi','Boiled snacks','Boiled Eggs',           'Farm eggs with pepper and salt',                 10,'piece', 'egg',    60, true, 'approved', null, '🥚','#fef3c7','#f59e0b'),
      ('lakshmi','Boiled snacks','Boiled Sweet Corn',     'Sweet corn with butter and masala',              25,'plate', 'veg',     5, true, 'approved', null, '🌽','#fef08a','#ca8a04'),
      ('bindu',  'Fried snacks', 'Pazham Pori',           'Crispy banana fritters, hot from the pan',       15,'piece', 'veg',    50, true, 'approved', null, '🍌','#fde68a','#d97706'),
      ('bindu',  'Fried snacks', 'Uzhunnu Vada',          'Crunchy urad dal vada',                          12,'piece', 'veg',    40, true, 'approved', null, '🍩','#fed7aa','#ea580c'),
      ('bindu',  'Fried snacks', 'Parippu Vada',          'Dal vada with curry leaves and green chilli',    10,'piece', 'veg',     0, true, 'approved', null, '🧆','#fecaca','#dc2626'),
      ('bindu',  'Sweets',       'Sukhiyan',              'Moong dal and jaggery balls',                    15,'piece', 'veg',    30, false,'approved', null, '🟤','#e7e5e4','#78716c'),
      ('bindu',  'Fried snacks', 'Banana Chips',          'Fresh nendran chips fried in coconut oil',       40,'packet','veg',    18, true, 'approved', null, '🍌','#fef9c3','#eab308'),
      ('bindu',  'Fried snacks', 'Onion Pakoda',          'Crisp onion fritters',                           30,'packet','veg',    20, true, 'pending',  null, '🧅','#e9d5ff','#9333ea'),
      ('mary',   'Sweets',       'Unniyappam',            'Sweet rice and jaggery bites',                    8,'piece', 'veg',    60, true, 'approved', null, '🥮','#fed7aa','#b45309'),
      ('mary',   'Sweets',       'Kozhukatta',            'Steamed rice dumplings with coconut filling',    10,'piece', 'veg',    40, true, 'approved', null, '🥟','#e0f2fe','#38bdf8'),
      ('mary',   'Fried snacks', 'Chicken Cutlet',        'Spiced chicken and potato cutlet',               25,'piece', 'non_veg',30, true, 'approved', null, '🍗','#fed7aa','#ea580c'),
      ('mary',   'Fried snacks', 'Egg Puff',              'Flaky pastry with masala egg',                   20,'piece', 'egg',    20, true, 'approved', null, '🥐','#fde68a','#d97706'),
      ('mary',   'Drinks',       'Sulaimani Tea',         'Lemony spiced black tea, served by the glass',   12,'piece', 'veg',    45, true, 'approved', null, '🍵','#d9f99d','#65a30d'),
      ('mary',   'Fried snacks', 'Beef Roll',             'Beef masala roll, crumb-fried',                  30,'piece', 'non_veg',20, true, 'pending',  null, '🌯','#fecaca','#b91c1c'),
      ('mary',   'Fried snacks', 'Spicy Chips Mix',       'Mixed spicy chips',                              35,'packet','veg',    25, true, 'rejected', 'Please add a clear photo and list the ingredients, then submit it again.', '🥨','#e7e5e4','#a8a29e')
    ) t(maker, cat, name, descr, price, unit, tag, qty, available, approval, note, emoji, c1, c2)
  loop
    insert into food_items (maker_id, category_id, name, description, photo_url, price, unit, tag, qty, available, approval, admin_note, created_at, updated_at)
    values (public._demo_uid(it.maker), (select id from categories where name = it.cat), it.name, it.descr, public._demo_photo(it.emoji, it.c1, it.c2),
            it.price, it.unit::item_unit, it.tag::food_tag, it.qty, it.available, it.approval::approval_status, it.note,
            now() - interval '16 days', now() - interval '16 days');
  end loop;


  -- real photographs (files in public/demo-photos, credits at /photo-credits.html); dishes without one keep their generated picture
  update food_items f set photo_url = '/demo-photos/' || m.slug || '.jpg'
    from (values ('Boiled Tapioca (Kappa)','kappa'),('Kappa & Fish Curry','kappa_fish'),('Boiled Peanuts','peanuts'),('Boiled Eggs','eggs'),('Boiled Sweet Corn','corn'),
      ('Pazham Pori','pazham_pori'),('Uzhunnu Vada','uzhunnu_vada'),('Parippu Vada','parippu_vada'),('Sukhiyan','sukhiyan'),('Banana Chips','banana_chips'),
      ('Onion Pakoda','onion_pakoda'),('Unniyappam','unniyappam'),('Kozhukatta','kozhukatta'),('Chicken Cutlet','chicken_cutlet'),('Egg Puff','egg_puff'),('Sulaimani Tea','sulaimani')) m(name, slug)
   where f.name = m.name and f.maker_id in (select id from auth.users where email like '%@demo.kadiveetta.test');


  update food_items f set name_ml = m.ml
    from (values ('Boiled Tapioca (Kappa)','കപ്പ പുഴുങ്ങിയത്'),('Kappa & Fish Curry','കപ്പയും മീൻകറിയും'),('Boiled Peanuts','പുഴുങ്ങിയ നിലക്കടല'),
                 ('Boiled Eggs','പുഴുങ്ങിയ മുട്ട'),('Boiled Sweet Corn','പുഴുങ്ങിയ ചോളം'),('Pazham Pori','പഴംപൊരി'),('Uzhunnu Vada','ഉഴുന്നുവട'),
                 ('Parippu Vada','പരിപ്പുവട'),('Sukhiyan','സുഖിയൻ'),('Banana Chips','കായ വറുത്തത്'),('Onion Pakoda','ഉള്ളി പക്കോട'),
                 ('Unniyappam','ഉണ്ണിയപ്പം'),('Kozhukatta','കൊഴുക്കട്ട'),('Chicken Cutlet','ചിക്കൻ കട്‌ലറ്റ്'),('Egg Puff','മുട്ട പഫ്സ്'),
                 ('Sulaimani Tea','സുലൈമാനി'),('Beef Roll','ബീഫ് റോൾ'),('Spicy Chips Mix','എരിവുള്ള ചിപ്സ് മിക്സ്')) m(name, ml)
   where f.name = m.name and f.maker_id in (select id from auth.users where email like '%@demo.kadiveetta.test');
  update profiles p set pickup_address = m.addr, pickup_lat = m.lat, pickup_lng = m.lng
    from (values ('lakshmi', 'Lakshmi Nivas, Temple Road (near the well)', 9.9345, 76.2611),
                 ('bindu',   'Bindu Bhavan, Canal Road', 9.9402, 76.2655),
                 ('mary',    'Mary Villa, Church Lane', 9.9288, 76.2720)) m(h, addr, lat, lng)
   where p.id = public._demo_uid(m.h);

  -- ---------- 10 days of order history ----------
  for d in reverse 10 .. 1 loop
    n := 3 + ((d * 5) % 4);
    for k in 1 .. n loop
      v_created := ((date_trunc('day', now() at time zone 'Asia/Kolkata') - d * interval '1 day') + time '16:05'
                    + (k - 1) * interval '29 minutes' + floor(random() * 12) * interval '1 minute') at time zone 'Asia/Kolkata';
      v_cust := custs[1 + floor(random() * 6)::int];
      select jsonb_agg(jsonb_build_object('name', nm, 'qty', 1 + floor(random() * 3)::int)) into v_lines
        from (select nm from unnest(names) nm order by random() limit 1 + floor(random() * 3)::int) s;
      v_boy := case when random() < 0.62 then 'arun' else 'sreejith' end;
      if k = n and d % 3 = 0 then v_status := 'cancelled'; v_reason := 'Ordered by mistake';
      elsif k = 2 and d % 4 = 1 then v_status := 'cancelled'; v_reason := 'Sorry, sold out for today';
      else v_status := 'delivered'; v_reason := null; end if;
      perform public._demo_mk_order(v_cust, v_status, v_created, v_lines,
                                    case when v_status = 'delivered' then v_boy end, v_reason, null, d >= 3, false, v_reason = 'Sorry, sold out for today',
                                    (array['cod', 'cod', 'upi_later', 'upi_now'])[1 + floor(random() * 4)::int], case when random() < 0.15 then 'phone' else 'web' end);
    end loop;
  end loop;

  -- ---------- today: one order in every status (older first, so order numbers climb) ----------
  perform public._demo_mk_order('priya',  'delivered',        v_day0 + v_win * 0.05, '[{"name":"Boiled Tapioca (Kappa)","qty":2},{"name":"Boiled Eggs","qty":3}]', 'arun',     null, null, false, true, false, 'cod');
  perform public._demo_mk_order('rahul',  'delivered',        v_day0 + v_win * 0.10, '[{"name":"Pazham Pori","qty":6},{"name":"Uzhunnu Vada","qty":4}]',          'arun',     null, null, false, true, false, 'upi_later');
  perform public._demo_mk_order('fathima','out_for_delivery', v_day0 + v_win * 0.15, '[{"name":"Unniyappam","qty":10},{"name":"Sulaimani Tea","qty":2}]',         'arun',     null, 'Please call when you reach the gate', false, true, false, 'upi_now');
  perform public._demo_mk_order('joseph', 'not_delivered',    v_day0 + v_win * 0.20, '[{"name":"Kappa & Fish Curry","qty":2}]',                                      'arun',     'Customer not reachable', null, false, true, false, 'cod');
  perform public._demo_mk_order('meera',  'cancelled',        v_day0 + v_win * 0.25, '[{"name":"Banana Chips","qty":1}]',                                            null,       'Ordered by mistake', null, false, true);
  perform public._demo_mk_order('suresh', 'picked_up',        v_day0 + v_win * 0.30, '[{"name":"Chicken Cutlet","qty":4},{"name":"Egg Puff","qty":2}]',            'arun',     null, null, false, true, false, 'cod', 'phone');
  perform public._demo_mk_order('priya',  'ready',            v_day0 + v_win * 0.35, '[{"name":"Boiled Peanuts","qty":3},{"name":"Unniyappam","qty":6}]',          'sreejith', null, null, false, true, false, 'upi_later');
  perform public._demo_mk_order('rahul',  'cooking',          v_day0 + v_win * 0.40, '[{"name":"Pazham Pori","qty":4},{"name":"Boiled Eggs","qty":4},{"name":"Kozhukatta","qty":5}]', 'arun', null, 'Less oil please', false, true, false, 'cod');
  perform public._demo_mk_order('fathima','confirmed',        v_day0 + v_win * 0.45, '[{"name":"Boiled Sweet Corn","qty":2},{"name":"Parippu Vada","qty":6}]',     null,       null, null, false, true, false, 'cod');
  -- tomorrow's pre-orders (still open until tomorrow's cutoff)
  perform public._demo_mk_order('joseph', 'placed',           v_now - interval '40 minutes', '[{"name":"Boiled Tapioca (Kappa)","qty":3},{"name":"Banana Chips","qty":2}]', null, null, null, false, true, false, 'cod', 'web', ((now() at time zone 'Asia/Kolkata')::date + 1));
  perform public._demo_mk_order('meera',  'placed',           v_now - interval '15 minutes', '[{"name":"Sulaimani Tea","qty":4},{"name":"Egg Puff","qty":3}]',          null, null, 'Please send extra chutney', false, true, false, 'upi_now', 'web', ((now() at time zone 'Asia/Kolkata')::date + 1));
  -- each maker's cooking list for today, as the cutoff would have sent it
  for u in select oi.maker_id, string_agg(x.nm || ' × ' || x.q, ', ' order by x.nm) txt
           from (select oi2.maker_id, oi2.name nm, sum(oi2.qty) q from order_items oi2 join orders o on o.id = oi2.order_id
                 where o.delivery_date = (now() at time zone 'Asia/Kolkata')::date and o.status::text not in ('cancelled', 'placed') group by 1, 2) x
           join (select distinct maker_id from order_items) oi on oi.maker_id = x.maker_id group by oi.maker_id loop
    perform public._demo_notify(u.maker_id, 'cooking_list', 'Cooking list: Homes 4:30 PM', u.txt, '/maker', v_day0 + v_win * 0.5);
  end loop;

  -- ---------- dish history, user changes, settings: curated activity log + item notifications ----------
  select coalesce(array_agg(ur.user_id), '{}') into v_real_admins from user_roles ur
   where ur.role = 'admin' and ur.user_id <> v_admin and ur.user_id not in (select id from auth.users where email like '%@demo.kadiveetta.test');

  for it in select f.id, f.name, f.price, f.maker_id, f.approval, f.admin_note, f.available from food_items f
             where f.maker_id in (select id from auth.users where email like '%@demo.kadiveetta.test') loop
    perform public._demo_log(it.maker_id, 'item_added', 'food_item', it.id::text, jsonb_build_object('name', it.name, 'price', it.price), now() - interval '16 days' + (random() * interval '4 hours'));
    if it.approval = 'approved' then
      perform public._demo_log(v_admin, 'item_approved', 'food_item', it.id::text, jsonb_build_object('name', it.name, 'note', null), now() - interval '15 days' + (random() * interval '5 hours'));
      perform public._demo_notify(it.maker_id, 'item_approved', 'Item approved', it.name, '/maker/items', now() - interval '15 days');
    elsif it.approval = 'rejected' then
      perform public._demo_log(v_admin, 'item_rejected', 'food_item', it.id::text, jsonb_build_object('name', it.name, 'note', it.admin_note), now() - interval '3 days');
      perform public._demo_notify(it.maker_id, 'item_rejected', 'Item rejected', it.name || ' — ' || it.admin_note, '/maker/items', now() - interval '3 days');
    else
      foreach a in array v_real_admins loop
        perform public._demo_notify(a, 'item_pending', 'New item waiting for approval', it.name, '/admin/items', now() - interval '40 minutes');
      end loop;
    end if;
    if not it.available then perform public._demo_log(it.maker_id, 'item_availability_changed', 'food_item', it.id::text, jsonb_build_object('name', it.name, 'available', false), now() - interval '1 day'); end if;
  end loop;
  perform public._demo_log(public._demo_uid('bindu'), 'item_quantity_changed', 'food_item', public._demo_item('Banana Chips')::text, '{"name":"Banana Chips","from":10,"to":18}', now() - interval '2 hours');
  perform public._demo_log(public._demo_uid('lakshmi'), 'item_quantity_changed', 'food_item', public._demo_item('Boiled Tapioca (Kappa)')::text, '{"name":"Boiled Tapioca (Kappa)","from":20,"to":25}', now() - interval '5 hours');

  for u in select handle, role, id from (select split_part(email, '@', 1) handle, ur.role::text, au.id from auth.users au join user_roles ur on ur.user_id = au.id
                                          where au.email like '%@demo.kadiveetta.test' and ur.role in ('maker','delivery')) q loop
    perform public._demo_log(v_admin, 'role_changed', 'user', u.id::text, jsonb_build_object('from', 'customer', 'to', u.role), now() - interval '28 days' + (random() * interval '2 hours'));
  end loop;
  perform public._demo_log(v_admin, 'user_blocked', 'user', public._demo_uid('vishnu')::text, '{"name":"Vishnu P"}', now() - interval '2 days');
  perform public._demo_log(v_admin, 'settings_update', 'settings', '1', '{"old":{"open_time":"15:00:00"},"new":{"open_time":"15:30:00"}}', now() - interval '6 days');
  perform public._demo_log(v_admin, 'delivery_area_insert', 'delivery_area', '', '{"new":{"name":"Lake View Colony","charge":40}}', now() - interval '27 days');
  perform public._demo_log(v_admin, 'category_insert', 'category', '', '{"new":{"name":"Sweets"}}', now() - interval '27 days');
  perform public._demo_log(public._demo_uid('arun'), 'duty_changed', 'user', public._demo_uid('arun')::text, '{"on_duty":true}', date_trunc('day', now()) + interval '30 minutes');
  perform public._demo_log(public._demo_uid('sreejith'), 'duty_changed', 'user', public._demo_uid('sreejith')::text, '{"on_duty":true}', date_trunc('day', now()) + interval '45 minutes');

  -- every demo user's two newest notifications show as unread, so each bell has a badge
  update notifications n set read = false
    from (select id, row_number() over (partition by user_id order by created_at desc, id desc) rn from notifications
           where user_id in (select id from auth.users where email like '%@demo.kadiveetta.test')) q
   where q.id = n.id and q.rn <= 2;

  alter table profiles enable trigger user;   alter table user_roles enable trigger user;
  alter table food_items enable trigger user; alter table orders enable trigger user;
  alter table order_items enable trigger user; alter table notifications enable trigger user;
  alter table delivery_areas enable trigger user; alter table categories enable trigger user;
end
$seed$;

drop function if exists public._demo_mk_order(text, order_status, timestamptz, jsonb, text, text, text, boolean, boolean, boolean);
drop function if exists public._demo_mk_order(text, order_status, timestamptz, jsonb, text, text, text, boolean, boolean, boolean, text, text, date);
drop function if exists public._demo_log(uuid, text, text, text, jsonb, timestamptz);
drop function if exists public._demo_notify(uuid, text, text, text, text, timestamptz);
drop function if exists public._demo_photo(text, text, text);
drop function if exists public._demo_item(text);
drop function if exists public._demo_uid(text);

-- the demo logins (shown as the result of this script)
select u.email as login, ur.role as role, p.name, current_setting('demo.password') as password,
       case when u.banned_until > now() + interval '1 year' then 'cannot log in (activity-log actor only)'
            else 'works until ' || to_char(u.banned_until at time zone 'Asia/Kolkata', 'DD Mon YYYY') end as valid
from auth.users u join profiles p on p.id = u.id join user_roles ur on ur.user_id = u.id
where u.email like '%@demo.kadiveetta.test'
order by case ur.role when 'admin' then 0 when 'maker' then 1 when 'delivery' then 2 else 3 end, p.name;
