-- =====================================================================================
-- Clear all menu items, orders, logs, and customer accounts,
-- while KEEPING existing admin, food maker ('maker'), and delivery boy ('delivery') users.
-- Run in Supabase Dashboard -> SQL Editor.
-- =====================================================================================

do $$
declare
  keep_ids uuid[];
begin
  select coalesce(array_agg(user_id), array[]::uuid[])
  into keep_ids
  from user_roles
  where role in ('admin', 'maker', 'delivery');

  -- 1. Clear all transactional & menu data
  delete from notifications;
  delete from activity_log;
  delete from order_events;
  delete from order_items;
  delete from orders;
  delete from food_items;
  delete from addresses;

  if to_regclass('public.email_otps') is not null then
    execute 'delete from email_otps';
  end if;

  if to_regclass('public.favorites') is not null then
    execute 'delete from favorites';
  end if;

  if to_regclass('public.push_subscriptions') is not null then
    execute 'delete from push_subscriptions where not (user_id = any($1))' using keep_ids;
  end if;

  -- 2. Remove all users except admin, maker, and delivery
  delete from user_roles where not (user_id = any(keep_ids));
  delete from profiles   where not (id = any(keep_ids));
  delete from auth.identities where not (user_id = any(keep_ids));
  delete from auth.users      where not (id = any(keep_ids));
end $$;
