-- =====================================================================================
-- 008 · Delivery boy per-order status tracking & payment status updates
-- Run after 007_admin_first_flow.sql. Safe to run more than once.
-- =====================================================================================

-- Mark a single assigned order as picked up (and mark its items collected)
create or replace function delivery_mark_picked_up(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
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

-- Mark a single assigned order as out for delivery
create or replace function delivery_start_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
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

-- Update payment details on a delivered order (before cash is settled with admin)
create or replace function delivery_update_payment(p_order uuid, p_paid_via text, p_amount numeric default null) returns void
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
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

grant execute on function delivery_mark_picked_up(uuid) to authenticated;
grant execute on function delivery_start_order(uuid) to authenticated;
grant execute on function delivery_update_payment(uuid, text, numeric) to authenticated;
