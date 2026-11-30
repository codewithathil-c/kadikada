-- Already ran seed_demo.sql before the real photos existed? Run this once to give the demo dishes their photos.
-- (Or run remove_demo.sql and seed_demo.sql again.) Safe to run more than once. Only touches demo dishes.
do $$
begin
  alter table food_items disable trigger user;   -- photo changes here must not send dishes back to "pending approval"
  update food_items f set photo_url = '/demo-photos/' || m.slug || '.jpg'
    from (values ('Boiled Tapioca (Kappa)','kappa'),('Kappa & Fish Curry','kappa_fish'),('Boiled Peanuts','peanuts'),('Boiled Eggs','eggs'),('Boiled Sweet Corn','corn'),
      ('Pazham Pori','pazham_pori'),('Uzhunnu Vada','uzhunnu_vada'),('Parippu Vada','parippu_vada'),('Sukhiyan','sukhiyan'),('Banana Chips','banana_chips'),
      ('Onion Pakoda','onion_pakoda'),('Unniyappam','unniyappam'),('Kozhukatta','kozhukatta'),('Chicken Cutlet','chicken_cutlet'),('Egg Puff','egg_puff'),('Sulaimani Tea','sulaimani')) m(name, slug)
   where f.name = m.name and f.maker_id in (select id from auth.users where email like '%@demo.kadiveetta.test');
  alter table food_items enable trigger user;
end $$;
