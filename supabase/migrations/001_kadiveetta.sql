-- =====================================================================
-- kadiveetta: full database schema (run once in Supabase SQL editor)
-- Roles live in user_roles (never on profiles). RLS on every table.
-- All order logic runs in SECURITY DEFINER RPCs; the browser never sets prices.
-- =====================================================================

create type app_role        as enum ('admin','maker','customer','delivery');
create type order_status    as enum ('placed','accepted','preparing','ready','picked_up','delivered','rejected','cancelled');
create type approval_status as enum ('pending','approved','rejected');
create type food_tag        as enum ('veg','egg','non_veg');
create type item_unit       as enum ('plate','piece','packet');
create type prep_status     as enum ('pending','preparing','ready');

-- ---------- core tables ----------
create table profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text,
  name       text,
  phone      text check (phone is null or phone ~ '^[6-9][0-9]{9}$'),   -- 10 digits, +91 implied
  blocked    boolean not null default false,
  on_duty    boolean not null default false,
  created_at timestamptz not null default now()
);

create table user_roles (
  user_id uuid primary key references profiles(id) on delete cascade,
  role    app_role not null default 'customer'
);

create table shop_settings (
  id                    int primary key default 1 check (id = 1),
  is_open               boolean not null default true,
  closed_message        text not null default 'Closed today',
  open_time             time not null default '15:00',
  close_time            time not null default '19:30',
  min_order             numeric(10,2) not null default 0,
  require_item_approval boolean not null default true
);
insert into shop_settings default values;

create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort int not null default 0
);
insert into categories (name, sort) values ('Boiled snacks',1),('Fried snacks',2),('Other',3);

create table delivery_areas (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  charge numeric(10,2) not null default 0 check (charge >= 0),
  active boolean not null default true
);

create table addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  label text,
  house text not null,
  street text,
  landmark text,
  area_id uuid not null references delivery_areas(id),
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now()
);

create table food_items (
  id uuid primary key default gen_random_uuid(),
  maker_id uuid not null references profiles(id),
  category_id uuid references categories(id) on delete set null,
  name text not null,
  description text,
  photo_url text,
  price numeric(10,2) not null check (price >= 0),
  unit item_unit not null default 'plate',
  tag food_tag not null default 'veg',
  qty int not null default 0 check (qty >= 0),
  available boolean not null default true,
  approval approval_status not null default 'pending',
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create sequence order_no_seq start 1001;

create table orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint not null unique default nextval('order_no_seq'),
  customer_id uuid not null references profiles(id),
  status order_status not null default 'placed',
  customer_name text not null,
  customer_phone text not null,
  house text not null,
  street text,
  landmark text,
  area_id uuid references delivery_areas(id),
  area_name text not null,
  lat double precision,
  lng double precision,
  note text,
  subtotal numeric(10,2) not null,
  delivery_charge numeric(10,2) not null,
  total numeric(10,2) not null,
  payment text not null default 'cod',
  est_delivery timestamptz,
  reject_reason text,
  cancel_reason text,
  delivery_boy_id uuid references profiles(id),
  cash_collected numeric(10,2),
  cash_settled boolean not null default false,
  settled_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on orders (customer_id);
create index on orders (delivery_boy_id);
create index on orders (status);
create index on orders (created_at desc);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  item_id uuid references food_items(id) on delete set null,
  maker_id uuid not null references profiles(id),
  name text not null,
  price numeric(10,2) not null,
  qty int not null check (qty > 0),
  unit item_unit not null,
  prep prep_status not null default 'pending'
);
create index on order_items (order_id);
create index on order_items (maker_id);

create table order_events (
  id bigserial primary key,
  order_id uuid not null references orders(id) on delete cascade,
  status order_status not null,
  note text,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index on order_events (order_id);

create table notifications (
  id bigserial primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on notifications (user_id, created_at desc);

create table activity_log (
  id bigserial primary key,
  actor_id uuid,
  actor_name text,
  actor_role text,
  action text not null,
  entity text,
  entity_id text,
  details jsonb,
  created_at timestamptz not null default now()
);
create index on activity_log (created_at desc);
create index on activity_log (actor_id);
create index on activity_log (action);

-- ---------- role helpers ----------
create function has_role(_user uuid, _role app_role) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from user_roles where user_id = _user and role = _role) $$;

create function is_staff_writer() returns boolean
language sql stable security definer set search_path = public as
$$ select has_role(auth.uid(),'maker') or has_role(auth.uid(),'admin') $$;

-- ---------- new user -> profile + customer role ----------
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'));
  insert into user_roles (user_id, role) values (new.id, 'customer');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ---------- notification + activity helpers ----------
create function notify(_user uuid, _kind text, _title text, _body text, _link text) returns void
language sql security definer set search_path = public as
$$ insert into notifications (user_id, kind, title, body, link) values (_user,_kind,_title,_body,_link) $$;

create function notify_admins(_kind text, _title text, _body text, _link text) returns void
language sql security definer set search_path = public as
$$ insert into notifications (user_id, kind, title, body, link)
   select user_id, _kind, _title, _body, _link from user_roles where role = 'admin' $$;

create function log_activity(_action text, _entity text, _entity_id text, _details jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare _name text; _role text;
begin
  select p.name, r.role::text into _name, _role
  from profiles p left join user_roles r on r.user_id = p.id where p.id = auth.uid();
  insert into activity_log (actor_id, actor_name, actor_role, action, entity, entity_id, details)
  values (auth.uid(), _name, coalesce(_role,'system'), _action, _entity, _entity_id, _details);
end $$;

-- ---------- food item guard (approval rules) ----------
create function food_items_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare _admin boolean; _need boolean;
begin
  if current_setting('app.bypass_guard', true) = '1' then return new; end if;
  _admin := has_role(auth.uid(),'admin');
  select require_item_approval into _need from shop_settings where id = 1;
  new.updated_at := now();
  if tg_op = 'INSERT' then
    if _admin then
      new.approval := 'approved';
    else
      new.maker_id := auth.uid();
      new.admin_note := null;
      new.approval := case when _need then 'pending' else 'approved' end;
    end if;
  elsif not _admin then
    new.maker_id := old.maker_id;
    new.admin_note := old.admin_note;
    new.approval := old.approval;
    if new.name is distinct from old.name or new.price is distinct from old.price
       or new.photo_url is distinct from old.photo_url then
      new.approval := case when _need then 'pending' else 'approved' end;
      new.admin_note := null;
    end if;
  end if;
  return new;
end $$;
create trigger food_items_guard_t before insert or update on food_items
  for each row execute function food_items_guard();

create function food_items_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare _bypass boolean := coalesce(current_setting('app.bypass_guard', true),'') = '1';
begin
  if tg_op = 'INSERT' then
    perform log_activity('item_added','food_item',new.id::text, jsonb_build_object('name',new.name,'price',new.price));
    if new.approval = 'pending' then
      perform notify_admins('item_pending','New item waiting for approval', new.name, '/admin/items');
    end if;
  elsif tg_op = 'UPDATE' then
    if new.approval is distinct from old.approval then
      perform log_activity('item_'||new.approval::text,'food_item',new.id::text,
        jsonb_build_object('name',new.name,'note',new.admin_note));
      if new.approval in ('approved','rejected') then
        perform notify(new.maker_id, 'item_'||new.approval::text,
          'Item '||new.approval::text, new.name || coalesce(' — '||new.admin_note,''), '/maker/items');
      elsif new.approval = 'pending' then
        perform notify_admins('item_pending','Item changed, waiting for approval', new.name, '/admin/items');
      end if;
    end if;
    if new.name is distinct from old.name or new.price is distinct from old.price
       or new.photo_url is distinct from old.photo_url or new.description is distinct from old.description
       or new.category_id is distinct from old.category_id or new.unit is distinct from old.unit
       or new.tag is distinct from old.tag then
      perform log_activity('item_edited','food_item',new.id::text,
        jsonb_build_object('name',new.name,'old_name',old.name,'price',new.price,'old_price',old.price));
    end if;
    if not _bypass and new.qty is distinct from old.qty then
      perform log_activity('item_quantity_changed','food_item',new.id::text,
        jsonb_build_object('name',new.name,'from',old.qty,'to',new.qty));
    end if;
    if new.available is distinct from old.available then
      perform log_activity('item_availability_changed','food_item',new.id::text,
        jsonb_build_object('name',new.name,'available',new.available));
    end if;
  elsif tg_op = 'DELETE' then
    perform log_activity('item_deleted','food_item',old.id::text, jsonb_build_object('name',old.name));
    return old;
  end if;
  return new;
end $$;
create trigger food_items_audit_t after insert or update or delete on food_items
  for each row execute function food_items_audit();

-- ---------- generic audit for settings / areas / categories ----------
create function log_row_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform log_activity(tg_argv[0] || '_' || lower(tg_op), tg_argv[0],
    coalesce((case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'id',''),
    jsonb_build_object('old', case when tg_op='INSERT' then null else to_jsonb(old) end,
                       'new', case when tg_op='DELETE' then null else to_jsonb(new) end));
  return coalesce(new, old);
end $$;
create trigger audit_settings  after update on shop_settings   for each row execute function log_row_change('settings');
create trigger audit_areas     after insert or update or delete on delivery_areas for each row execute function log_row_change('delivery_area');
create trigger audit_cats      after insert or update or delete on categories     for each row execute function log_row_change('category');

create function audit_role_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role then
    perform log_activity('role_changed','user',new.user_id::text, jsonb_build_object('from',old.role,'to',new.role));
  end if;
  return new;
end $$;
create trigger audit_roles after update on user_roles for each row execute function audit_role_change();

create function audit_profile_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.blocked is distinct from old.blocked then
    perform log_activity(case when new.blocked then 'user_blocked' else 'user_unblocked' end,'user',new.id::text,
      jsonb_build_object('name',new.name));
  end if;
  if new.on_duty is distinct from old.on_duty then
    perform log_activity('duty_changed','user',new.id::text, jsonb_build_object('on_duty',new.on_duty));
  end if;
  return new;
end $$;
create trigger audit_profiles after update on profiles for each row execute function audit_profile_change();

-- ---------- order triggers: timeline, notifications, audit ----------
create function orders_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into order_events (order_id, status, actor_id) values (new.id, new.status, new.customer_id);
  perform log_activity('order_placed','order',new.id::text,
    jsonb_build_object('order_no',new.order_no,'total',new.total));
  perform notify_admins('new_order','New order #'||new.order_no, '₹'||new.total||' · '||new.area_name, '/admin/orders/'||new.id);
  return new;
end $$;
create trigger orders_ai after insert on orders for each row execute function orders_after_insert();

create function orders_after_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare _m uuid;
begin
  new.updated_at := now();
  if new.status is distinct from old.status then
    insert into order_events (order_id, status, note, actor_id)
    values (new.id, new.status, coalesce(new.reject_reason, new.cancel_reason), auth.uid());
    perform log_activity(
      case new.status when 'accepted' then 'order_accepted' when 'rejected' then 'order_rejected'
                      when 'cancelled' then 'order_cancelled' else 'order_status_changed' end,
      'order', new.id::text,
      jsonb_build_object('order_no',new.order_no,'from',old.status,'to',new.status,
                         'reason',coalesce(new.reject_reason,new.cancel_reason)));
    perform notify(new.customer_id,'order_'||new.status::text,
      'Order #'||new.order_no||' is '||replace(new.status::text,'_',' '),
      coalesce(new.reject_reason, new.cancel_reason), '/orders/'||new.id);
    if new.status = 'accepted' then
      for _m in select distinct maker_id from order_items where order_id = new.id loop
        perform notify(_m,'new_order','New order #'||new.order_no||' with your items', null, '/maker/queue');
      end loop;
    elsif new.status = 'ready' then
      perform notify_admins('order_ready','Order #'||new.order_no||' is ready', null, '/admin/orders/'||new.id);
      if new.delivery_boy_id is not null then
        perform notify(new.delivery_boy_id,'order_ready','Order #'||new.order_no||' ready for pickup', null, '/delivery');
      end if;
    elsif new.status = 'cancelled' then
      perform notify_admins('order_cancelled','Order #'||new.order_no||' cancelled', new.cancel_reason, '/admin/orders/'||new.id);
      if new.delivery_boy_id is not null then
        perform notify(new.delivery_boy_id,'order_cancelled','Order #'||new.order_no||' cancelled', null, '/delivery');
      end if;
    end if;
  end if;
  if new.delivery_boy_id is distinct from old.delivery_boy_id and new.delivery_boy_id is not null then
    perform log_activity('order_assigned','order',new.id::text,
      jsonb_build_object('order_no',new.order_no,'delivery_boy',new.delivery_boy_id));
    perform notify(new.delivery_boy_id,'order_assigned','Order #'||new.order_no||' assigned to you', new.area_name, '/delivery');
    if new.status = 'ready' then
      perform notify(new.delivery_boy_id,'order_ready','Order #'||new.order_no||' ready for pickup', null, '/delivery');
    end if;
  end if;
  if new.cash_settled and not old.cash_settled then
    perform log_activity('cash_settled','order',new.id::text,
      jsonb_build_object('order_no',new.order_no,'amount',new.cash_collected,'delivery_boy',new.delivery_boy_id));
  end if;
  return new;
end $$;
-- BEFORE so that updated_at can be set; the side effects only use NEW/OLD
create trigger orders_bu before update on orders for each row execute function orders_after_update();

create function order_items_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.prep is distinct from old.prep then
    perform log_activity('item_prep_'||new.prep::text,'order_item',new.id::text,
      jsonb_build_object('name',new.name,'order_id',new.order_id));
  end if;
  return new;
end $$;
create trigger order_items_au after update on order_items for each row execute function order_items_audit();

-- =====================================================================
-- RPC functions (the only way orders are created or moved)
-- =====================================================================

create function _restock(_order uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('app.bypass_guard','1',true);
  update food_items f set qty = f.qty + s.q
  from (select item_id, sum(qty)::int q from order_items where order_id = _order and item_id is not null group by item_id) s
  where f.id = s.item_id;
  perform set_config('app.bypass_guard','0',true);
end $$;
revoke all on function _restock(uuid) from public, anon, authenticated;

create function place_order(p_items jsonb, p_address_id uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  prof profiles; s shop_settings; addr addresses; area delivery_areas; fi food_items;
  r record; sub numeric := 0; oid uuid := gen_random_uuid(); ono bigint; now_t time; total numeric;
begin
  if uid is null then raise exception 'Please log in first'; end if;
  select * into prof from profiles where id = uid;
  if prof.blocked then raise exception 'Your account is blocked. Please contact the shop.'; end if;
  if prof.phone is null or coalesce(trim(prof.name),'') = '' then
    raise exception 'Please add your name and phone number first'; end if;

  select * into s from shop_settings where id = 1;
  if not s.is_open then raise exception '%', s.closed_message; end if;
  now_t := (now() at time zone 'Asia/Kolkata')::time;
  if now_t < s.open_time or now_t > s.close_time then
    raise exception 'Ordering is open from % to %', to_char(s.open_time,'FMHH12:MI AM'), to_char(s.close_time,'FMHH12:MI AM');
  end if;

  select * into addr from addresses where id = p_address_id and user_id = uid;
  if not found then raise exception 'Please choose a delivery address'; end if;
  select * into area from delivery_areas where id = addr.area_id and active;
  if not found then raise exception 'Sorry, we do not deliver to this area'; end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your cart is empty'; end if;

  -- validate + lock rows (sorted by id to avoid deadlocks)
  for r in
    select (e->>'item_id')::uuid item_id, sum((e->>'qty')::int)::int qty
    from jsonb_array_elements(p_items) e group by 1 order by 1
  loop
    if r.qty < 1 or r.qty > 50 then raise exception 'Invalid quantity'; end if;
    select * into fi from food_items where id = r.item_id for update;
    if not found or fi.approval <> 'approved' or not fi.available then
      raise exception 'Sorry, an item in your cart is no longer available'; end if;
    if fi.qty < r.qty then
      raise exception '"%" has only % left today', fi.name, fi.qty; end if;
    sub := sub + fi.price * r.qty;
  end loop;

  if sub < s.min_order then raise exception 'Minimum order is ₹%', s.min_order; end if;
  total := sub + area.charge;

  insert into orders (id, customer_id, customer_name, customer_phone, house, street, landmark, area_id, area_name,
                      lat, lng, note, subtotal, delivery_charge, total)
  values (oid, uid, prof.name, prof.phone, addr.house, addr.street, addr.landmark, area.id, area.name,
          addr.lat, addr.lng, nullif(trim(p_note),''), sub, area.charge, total)
  returning order_no into ono;

  perform set_config('app.bypass_guard','1',true);
  for r in
    select (e->>'item_id')::uuid item_id, sum((e->>'qty')::int)::int qty
    from jsonb_array_elements(p_items) e group by 1 order by 1
  loop
    select * into fi from food_items where id = r.item_id;
    insert into order_items (order_id, item_id, maker_id, name, price, qty, unit)
    values (oid, fi.id, fi.maker_id, fi.name, fi.price, r.qty, fi.unit);
    update food_items set qty = qty - r.qty where id = fi.id;
  end loop;
  perform set_config('app.bypass_guard','0',true);

  return jsonb_build_object('id', oid, 'order_no', ono, 'total', total);
end $$;

create function admin_accept_order(p_order uuid, p_est timestamptz) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role(auth.uid(),'admin') then raise exception 'Admins only'; end if;
  if p_est is null then raise exception 'Please set the estimated delivery time'; end if;
  update orders set status='accepted', est_delivery=p_est where id=p_order and status='placed';
  if not found then raise exception 'Order is not waiting for acceptance'; end if;
end $$;

create function admin_reject_order(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role(auth.uid(),'admin') then raise exception 'Admins only'; end if;
  if coalesce(trim(p_reason),'') = '' then raise exception 'Please give a reason'; end if;
  update orders set status='rejected', reject_reason=trim(p_reason) where id=p_order and status='placed';
  if not found then raise exception 'Order is not waiting for acceptance'; end if;
  perform _restock(p_order);
end $$;

create function cancel_order(p_order uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare o orders; _admin boolean := has_role(auth.uid(),'admin');
begin
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if _admin then
    if o.status in ('delivered','cancelled','rejected') then raise exception 'This order can no longer be cancelled'; end if;
  else
    if o.customer_id <> auth.uid() then raise exception 'Not your order'; end if;
    if o.status <> 'placed' then raise exception 'Order is already being processed and cannot be cancelled'; end if;
  end if;
  update orders set status='cancelled',
    cancel_reason = coalesce(nullif(trim(p_reason),''), case when _admin then 'Cancelled by shop' else 'Cancelled by customer' end)
  where id = p_order;
  perform _restock(p_order);
end $$;

create function assign_delivery(p_order uuid, p_boy uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role(auth.uid(),'admin') then raise exception 'Admins only'; end if;
  if not has_role(p_boy,'delivery') then raise exception 'That user is not a delivery boy'; end if;
  update orders set delivery_boy_id = p_boy
  where id = p_order and status in ('accepted','preparing','ready','picked_up');
  if not found then raise exception 'Order must be accepted and not yet delivered'; end if;
end $$;

create function maker_set_prep(p_order_item uuid, p_prep prep_status) returns void
language plpgsql security definer set search_path = public as $$
declare oi order_items; o orders;
begin
  select * into oi from order_items where id = p_order_item and maker_id = auth.uid();
  if not found then raise exception 'Not your item'; end if;
  select * into o from orders where id = oi.order_id for update;
  if o.status not in ('accepted','preparing','ready') then raise exception 'Order is not in preparation'; end if;
  if p_prep = 'preparing' and oi.prep <> 'pending' then raise exception 'Already started'; end if;
  if p_prep = 'ready' and oi.prep <> 'preparing' then raise exception 'Mark Preparing first'; end if;
  if p_prep = 'pending' then raise exception 'Invalid'; end if;
  update order_items set prep = p_prep where id = p_order_item;
  if o.status = 'accepted' then update orders set status = 'preparing' where id = o.id; end if;
  if not exists (select 1 from order_items where order_id = o.id and prep <> 'ready') then
    update orders set status = 'ready' where id = o.id and status in ('accepted','preparing');
  end if;
end $$;

create function delivery_mark_picked_up(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update orders set status='picked_up' where id=p_order and delivery_boy_id=auth.uid() and status='ready';
  if not found then raise exception 'Order is not ready for pickup yet'; end if;
end $$;

create function delivery_mark_delivered(p_order uuid, p_cash numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_cash is null or p_cash < 0 then raise exception 'Enter the cash collected'; end if;
  update orders set status='delivered', cash_collected=p_cash, delivered_at=now()
  where id=p_order and delivery_boy_id=auth.uid() and status='picked_up';
  if not found then raise exception 'Order must be picked up first'; end if;
end $$;

create function admin_settle_cash(p_boy uuid, p_day date) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not has_role(auth.uid(),'admin') then raise exception 'Admins only'; end if;
  update orders set cash_settled = true, settled_at = now()
  where delivery_boy_id = p_boy and status = 'delivered' and not cash_settled
    and (delivered_at at time zone 'Asia/Kolkata')::date = p_day;
  get diagnostics n = row_count;
  return n;
end $$;

create function admin_set_role(p_user uuid, p_role app_role) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role(auth.uid(),'admin') then raise exception 'Admins only'; end if;
  if p_user = auth.uid() and p_role <> 'admin' then raise exception 'You cannot remove your own admin role'; end if;
  update user_roles set role = p_role where user_id = p_user;
  if p_role <> 'delivery' then update profiles set on_duty = false where id = p_user; end if;
end $$;

create function admin_set_blocked(p_user uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role(auth.uid(),'admin') then raise exception 'Admins only'; end if;
  if p_user = auth.uid() then raise exception 'You cannot block yourself'; end if;
  update profiles set blocked = p_blocked where id = p_user;
end $$;

-- customer sees delivery boy's name + phone once assigned
create function order_delivery_contact(p_order uuid) returns table (name text, phone text)
language sql stable security definer set search_path = public as $$
  select p.name, p.phone from orders o join profiles p on p.id = o.delivery_boy_id
  where o.id = p_order and (o.customer_id = auth.uid() or has_role(auth.uid(),'admin'))
$$;

create function earnings_daily(p_days int default 62)
returns table (day date, maker_id uuid, maker_name text, items bigint, amount numeric)
language sql stable security definer set search_path = public as $$
  select (o.delivered_at at time zone 'Asia/Kolkata')::date, oi.maker_id, p.name, sum(oi.qty)::bigint, sum(oi.price*oi.qty)
  from order_items oi
  join orders o on o.id = oi.order_id
  join profiles p on p.id = oi.maker_id
  where o.status = 'delivered'
    and o.delivered_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') - make_interval(days => p_days-1)) at time zone 'Asia/Kolkata'
    and (has_role(auth.uid(),'admin') or oi.maker_id = auth.uid())
  group by 1,2,3 order by 1 desc
$$;

create function delivery_daily(p_days int default 31)
returns table (day date, boy_id uuid, boy_name text, deliveries bigint, cash numeric, unsettled numeric)
language sql stable security definer set search_path = public as $$
  select (o.delivered_at at time zone 'Asia/Kolkata')::date, o.delivery_boy_id, p.name, count(*)::bigint,
         coalesce(sum(o.cash_collected),0), coalesce(sum(o.cash_collected) filter (where not o.cash_settled),0)
  from orders o join profiles p on p.id = o.delivery_boy_id
  where o.status = 'delivered'
    and o.delivered_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') - make_interval(days => p_days-1)) at time zone 'Asia/Kolkata'
    and (has_role(auth.uid(),'admin') or o.delivery_boy_id = auth.uid())
  group by 1,2,3 order by 1 desc
$$;

-- makers see ONLY order number, time, items and quantity (never address / phone)
create view maker_queue as
  select oi.id, oi.order_id, o.order_no, o.created_at as order_created, o.status as order_status,
         oi.name, oi.qty, oi.unit, oi.prep
  from order_items oi join orders o on o.id = oi.order_id
  where oi.maker_id = auth.uid() and o.status in ('accepted','preparing','ready');

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table profiles       enable row level security;
alter table user_roles     enable row level security;
alter table shop_settings  enable row level security;
alter table categories     enable row level security;
alter table delivery_areas enable row level security;
alter table addresses      enable row level security;
alter table food_items     enable row level security;
alter table orders         enable row level security;
alter table order_items    enable row level security;
alter table order_events   enable row level security;
alter table notifications  enable row level security;
alter table activity_log   enable row level security;

create policy profiles_read   on profiles for select to authenticated using (id = auth.uid() or has_role(auth.uid(),'admin'));
create policy profiles_update on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke update on profiles from authenticated, anon;
grant  update (name, phone, on_duty) on profiles to authenticated;   -- blocked is admin-RPC only

create policy roles_read on user_roles for select to authenticated using (user_id = auth.uid() or has_role(auth.uid(),'admin'));

create policy settings_read  on shop_settings for select to authenticated using (true);
create policy settings_admin on shop_settings for update to authenticated using (has_role(auth.uid(),'admin')) with check (has_role(auth.uid(),'admin'));

create policy cats_read  on categories for select to authenticated using (true);
create policy cats_admin on categories for all    to authenticated using (has_role(auth.uid(),'admin')) with check (has_role(auth.uid(),'admin'));

create policy areas_read  on delivery_areas for select to authenticated using (true);
create policy areas_admin on delivery_areas for all    to authenticated using (has_role(auth.uid(),'admin')) with check (has_role(auth.uid(),'admin'));

create policy addr_own   on addresses for all    to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy addr_admin on addresses for select to authenticated using (has_role(auth.uid(),'admin'));

create policy food_read on food_items for select to authenticated
  using ((approval = 'approved' and available) or maker_id = auth.uid() or has_role(auth.uid(),'admin'));
create policy food_maker_ins on food_items for insert to authenticated
  with check (has_role(auth.uid(),'admin') or (maker_id = auth.uid() and has_role(auth.uid(),'maker')));
create policy food_maker_upd on food_items for update to authenticated
  using (has_role(auth.uid(),'admin') or (maker_id = auth.uid() and has_role(auth.uid(),'maker')))
  with check (has_role(auth.uid(),'admin') or (maker_id = auth.uid() and has_role(auth.uid(),'maker')));
create policy food_admin_del on food_items for delete to authenticated using (has_role(auth.uid(),'admin'));

create policy orders_read on orders for select to authenticated
  using (customer_id = auth.uid() or delivery_boy_id = auth.uid() or has_role(auth.uid(),'admin'));
-- no insert/update/delete policies: orders change only through the RPC functions

create policy oitems_read on order_items for select to authenticated
  using (maker_id = auth.uid()
         or exists (select 1 from orders o where o.id = order_id
                    and (o.customer_id = auth.uid() or o.delivery_boy_id = auth.uid() or has_role(auth.uid(),'admin'))));

create policy oevents_read on order_events for select to authenticated
  using (exists (select 1 from orders o where o.id = order_id
                 and (o.customer_id = auth.uid() or o.delivery_boy_id = auth.uid() or has_role(auth.uid(),'admin'))));

create policy notif_own on notifications for select to authenticated using (user_id = auth.uid());
create policy notif_upd on notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on notifications from authenticated, anon;
grant  update (read) on notifications to authenticated;

create policy log_admin on activity_log for select to authenticated using (has_role(auth.uid(),'admin'));

revoke all on maker_queue from anon;
grant select on maker_queue to authenticated;

-- lock down functions: nothing is callable by default; grant only the intended API
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function
  has_role(uuid, app_role), is_staff_writer(),
  place_order(jsonb, uuid, text), admin_accept_order(uuid, timestamptz), admin_reject_order(uuid, text),
  cancel_order(uuid, text), assign_delivery(uuid, uuid), maker_set_prep(uuid, prep_status),
  delivery_mark_picked_up(uuid), delivery_mark_delivered(uuid, numeric), admin_settle_cash(uuid, date),
  admin_set_role(uuid, app_role), admin_set_blocked(uuid, boolean), order_delivery_contact(uuid),
  earnings_daily(int), delivery_daily(int)
to authenticated;

-- ---------- storage: food photos ----------
insert into storage.buckets (id, name, public) values ('food-photos','food-photos', true) on conflict (id) do nothing;
create policy photos_read   on storage.objects for select using (bucket_id = 'food-photos');
create policy photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'food-photos' and is_staff_writer() and (storage.foldername(name))[1] = auth.uid()::text);
create policy photos_update on storage.objects for update to authenticated
  using (bucket_id = 'food-photos' and is_staff_writer() and (storage.foldername(name))[1] = auth.uid()::text);
create policy photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'food-photos' and is_staff_writer() and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- realtime ----------
alter publication supabase_realtime add table orders, order_items, notifications, food_items, shop_settings, order_events;
