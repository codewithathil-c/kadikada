-- Run after 001-004. Safe to run more than once.
-- "Popular picks" on the customer home: how many (non-cancelled) orders each dish was in during the last N days.
-- Returns only dish ids and counts, never who ordered.
create or replace function popular_items(p_days int default 30)
returns table (item_id uuid, orders bigint)
language sql stable security definer set search_path = public as $$
  select oi.item_id, count(distinct oi.order_id)::bigint
  from order_items oi join orders o on o.id = oi.order_id
  where oi.item_id is not null
    and o.status not in ('rejected', 'cancelled')
    and o.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 365))
  group by oi.item_id
  order by 2 desc
  limit 12
$$;
revoke all on function popular_items(int) from public, anon, authenticated;
grant execute on function popular_items(int) to authenticated;
