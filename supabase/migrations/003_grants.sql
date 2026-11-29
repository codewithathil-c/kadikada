-- Run after 001 (and 002). Safe to run more than once.
-- Newer Supabase projects do NOT automatically let the API roles read your tables, which causes
-- "permission denied for table profiles". These grants are the minimum the app needs; row-level
-- security (RLS) still decides WHICH rows each user may see or change.

grant usage on schema public to anon, authenticated;

-- logged-in users only; anonymous visitors get nothing
revoke all on all tables in schema public from anon;

grant select                                   on profiles       to authenticated;
grant update (name, phone, on_duty)            on profiles       to authenticated;   -- never "blocked"
grant select                                   on user_roles     to authenticated;   -- roles change only via admin_set_role()
grant select, update                           on shop_settings  to authenticated;
grant select, insert, update, delete           on categories     to authenticated;
grant select, insert, update, delete           on delivery_areas to authenticated;
grant select, insert, update, delete           on addresses      to authenticated;
grant select, insert, update, delete           on food_items     to authenticated;
grant select                                   on orders         to authenticated;   -- orders change only via the RPC functions
grant select                                   on order_items    to authenticated;
grant select                                   on order_events   to authenticated;
grant select                                   on notifications  to authenticated;
grant update (read)                            on notifications  to authenticated;
grant select                                   on activity_log   to authenticated;
grant select                                   on maker_queue    to authenticated;

-- the app's RPC functions (callable by logged-in users; each one checks the caller's role itself)
grant execute on function
  has_role(uuid, app_role), is_staff_writer(),
  place_order(jsonb, uuid, text), admin_accept_order(uuid, timestamptz), admin_reject_order(uuid, text),
  cancel_order(uuid, text), assign_delivery(uuid, uuid), maker_set_prep(uuid, prep_status),
  delivery_mark_picked_up(uuid), delivery_mark_delivered(uuid, numeric), admin_settle_cash(uuid, date),
  admin_set_role(uuid, app_role), admin_set_blocked(uuid, boolean), order_delivery_contact(uuid),
  earnings_daily(int), delivery_daily(int), ensure_profile()
to authenticated;
