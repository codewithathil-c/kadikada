-- =====================================================================================
-- 011 · Server-side input validation & storage upload restrictions
-- Run after 010_rate_limits.sql. Safe to run more than once.
-- =====================================================================================

-- 1. Restrict food-photos bucket: max 5 MB, images only
update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'food-photos';

-- 2. Server-side validation trigger on profiles (blocks invalid phone / oversized name on direct updates)
create or replace function profiles_validate() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.name is not null and (length(trim(new.name)) = 0 or length(new.name) > 80) then
    raise exception 'Name must be between 1 and 80 characters';
  end if;
  if new.phone is not null and new.phone <> '' and new.phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'Please enter a valid 10-digit mobile number';
  end if;
  return new;
end $$;

drop trigger if exists profiles_validate_biu on profiles;
create trigger profiles_validate_biu
  before insert or update on profiles
  for each row execute function profiles_validate();

-- 3. Server-side validation trigger on addresses
create or replace function addresses_validate() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(trim(new.house), '') = '' or length(new.house) > 200 then
    raise exception 'Please enter a valid house / flat name (max 200 chars)';
  end if;
  if length(coalesce(new.street, '')) > 200 or length(coalesce(new.landmark, '')) > 200 then
    raise exception 'Street and landmark must be 200 characters or fewer';
  end if;
  return new;
end $$;

drop trigger if exists addresses_validate_biu on addresses;
create trigger addresses_validate_biu
  before insert or update on addresses
  for each row execute function addresses_validate();

-- 4. Server-side validation trigger on food_items
create or replace function food_items_validate() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(trim(new.name), '') = '' or length(new.name) > 100 then
    raise exception 'Item name must be between 1 and 100 characters';
  end if;
  if length(coalesce(new.description, '')) > 500 then
    raise exception 'Description must be 500 characters or fewer';
  end if;
  if new.price < 0 or new.price > 100000 then
    raise exception 'Price must be between 0 and 100000';
  end if;
  if new.qty < 0 or new.qty > 10000 then
    raise exception 'Quantity must be between 0 and 10000';
  end if;
  return new;
end $$;

drop trigger if exists food_items_validate_biu on food_items;
create trigger food_items_validate_biu
  before insert or update on food_items
  for each row execute function food_items_validate();
