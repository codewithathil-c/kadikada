-- Run in Supabase SQL editor
create type app_role as enum ('customer','admin');
create type order_status as enum ('placed','preparing','out_for_delivery','delivered');

create table profiles (id uuid primary key references auth.users on delete cascade, name text, role app_role not null default 'customer');
create table menu_items (id serial primary key, name text not null, description text, price_inr int not null, photo_url text, available bool default true);
create table orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  items jsonb not null, total_inr int not null,
  status order_status not null default 'placed',
  payment_method text not null check (payment_method in ('razorpay','cod')),
  paid bool default false,
  lat double precision, lng double precision, address text,
  created_at timestamptz default now()
);

alter table profiles enable row level security;
alter table menu_items enable row level security;
alter table orders enable row level security;

create function is_admin() returns bool language sql security definer as
$$ select exists (select 1 from profiles where id = auth.uid() and role = 'admin') $$;

create policy "own profile" on profiles for select using (id = auth.uid() or is_admin());
create policy "menu readable" on menu_items for select using (true);
create policy "admin manages menu" on menu_items for all using (is_admin());
create policy "own orders read" on orders for select using (user_id = auth.uid() or is_admin());
create policy "own orders insert" on orders for insert with check (user_id = auth.uid());
create policy "admin updates orders" on orders for update using (is_admin());

alter publication supabase_realtime add table orders;
-- Storage: create public bucket "food-photos"; admin-only write policy.
