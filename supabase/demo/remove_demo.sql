-- =====================================================================================
-- Removes ALL demo data created by seed_demo.sql (users, dishes, orders, notifications, activity log).
-- Your own accounts and settings are not touched. Delivery areas and categories added by the demo are
-- kept (they may be in use): delete them in Settings if you do not want them.
-- Orders that contain demo dishes are removed too, even if a real account placed them.
-- Safe to run when there is no demo data.
-- =====================================================================================
do $rm$
declare ids uuid[]; oids uuid[]; iids uuid[]; n int;
begin
  select array_agg(id) into ids from auth.users where email like '%@demo.kadiveetta.test';
  if ids is null then raise notice 'No demo data found.'; return; end if;

  select coalesce(array_agg(distinct o.id), '{}') into oids from orders o
   where o.customer_id = any(ids) or o.delivery_boy_id = any(ids)
      or exists (select 1 from order_items oi where oi.order_id = o.id and oi.maker_id = any(ids));
  select coalesce(array_agg(id), '{}') into iids from food_items where maker_id = any(ids);

  alter table food_items disable trigger user;   -- no "item deleted" log noise

  delete from notifications where user_id = any(ids);
  delete from notifications nf where exists (select 1 from unnest(oids) o where nf.link like '%' || o::text || '%');
  delete from notifications where kind = 'item_pending' and body in (select name from food_items where id = any(iids));
  delete from activity_log where actor_id = any(ids) or entity_id = any(select x::text from unnest(oids) x)
        or entity_id = any(select x::text from unnest(iids) x) or entity_id = any(select x::text from unnest(ids) x)
        or entity_id in (select id::text from order_items where order_id = any(oids));
  delete from orders where id = any(oids);            -- also removes their items and timeline
  delete from food_items where maker_id = any(ids);
  delete from auth.users where id = any(ids);         -- also removes profiles, roles, addresses, push registrations

  alter table food_items enable trigger user;
  raise notice 'Removed % demo users, % orders and % dishes.', cardinality(ids), cardinality(oids), cardinality(iids);
end
$rm$;
drop function if exists public._demo_mk_order(text, order_status, timestamptz, jsonb, text, text, text, boolean, boolean, boolean);
drop function if exists public._demo_mk_order(text, order_status, timestamptz, jsonb, text, text, text, boolean, boolean, boolean, text, text, date);
drop function if exists public._demo_log(uuid, text, text, text, jsonb, timestamptz);
drop function if exists public._demo_notify(uuid, text, text, text, text, timestamptz);
drop function if exists public._demo_photo(text, text, text);
drop function if exists public._demo_item(text);
drop function if exists public._demo_uid(text);
