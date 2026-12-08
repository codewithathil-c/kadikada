-- =====================================================================================
-- 009 · Security hardening: strict role & caller checks on RPCs
-- Run after 008_delivery_tracking_and_payment.sql. Safe to run more than once.
-- =====================================================================================

-- 1. Prevent non-admins from probing another user's role via has_role(other_uid, ...)
create or replace function has_role(_user uuid, _role app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is not null
     and _user is distinct from auth.uid()
     and not exists (select 1 from user_roles where user_id = auth.uid() and role = 'admin')
    then false
    else exists (select 1 from user_roles where user_id = _user and role = _role)
  end
$$;

-- 2. Restrict run_due_cutoffs() to admin/maker when called from an authenticated session
create or replace function run_due_cutoffs() returns int
language plpgsql security definer set search_path = public as $$
declare sl slots; n int; total int := 0; d date := today_ist();
begin
  if auth.uid() is not null and not (has_role(auth.uid(), 'admin') or has_role(auth.uid(), 'maker')) then
    raise exception 'Staff only';
  end if;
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

-- 3. Explicit role check on maker_day()
create or replace function maker_day(p_date date default null)
returns table (item_id uuid, order_id uuid, order_no bigint, first_name text, area text, slot_id uuid, slot_name text, slot_start time,
               order_status order_status, name text, name_ml text, qty int, unit item_unit, prep prep_status, packed boolean, locked boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (has_role(auth.uid(), 'maker') or has_role(auth.uid(), 'admin')) then
    raise exception 'Food makers only';
  end if;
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

-- 4. Explicit role check on delivery_collect() and delivery_start_run()
create or replace function delivery_collect(p_date date, p_maker uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int; oid uuid;
begin
  if not (has_role(auth.uid(), 'delivery') or has_role(auth.uid(), 'admin')) then
    raise exception 'Delivery staff only';
  end if;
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

create or replace function delivery_start_run(p_date date) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not (has_role(auth.uid(), 'delivery') or has_role(auth.uid(), 'admin')) then
    raise exception 'Delivery staff only';
  end if;
  update orders set status = 'out_for_delivery' where delivery_boy_id = auth.uid() and delivery_date = p_date and status::text = 'picked_up';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Collect the food from the makers first'; end if;
  return n;
end $$;

-- 5. Ensure cutoff_runs also has RLS enabled (in addition to REVOKE ALL)
alter table if exists cutoff_runs enable row level security;
