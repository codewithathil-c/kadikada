# kadiveetta 🍠

Mobile-first ordering and delivery app for home-made evening snacks.
React + TypeScript + Tailwind + Supabase (Postgres, Auth, Storage, Realtime). Hosted on Vercel.

## Setup (once)

1. **Database** – Supabase dashboard → SQL Editor → paste all of `supabase/migrations/001_kadiveetta.sql` → Run.
   (Creates tables, RLS, the `has_role()` function, the `place_order` and other RPCs, triggers, the `food-photos`
   storage bucket and realtime. Run it on a fresh project; it is not re-runnable.)
   Then run `002_auth_fixes.sql`, `003_grants.sql`, `004_push.sql`, `005_popular.sql` and `006_preorder.sql` from the same folder, in that order (all safe to re-run).
   `003_grants.sql` is required on new Supabase projects, otherwise you get "permission denied for table profiles".
2. **Auth** – Authentication → Providers: Email is on by default. Enable **Google** (needs a Google OAuth client).
   Authentication → URL Configuration: set *Site URL* to your Vercel URL and add it (and `http://localhost:5173`) to *Redirect URLs*.
   For quick testing you can turn off "Confirm email". The Google button appears automatically once Google is enabled there.
   Password-reset emails need the same Site URL / Redirect URLs.
3. **Vercel** – Project → Settings → Environment Variables:
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Supabase → Project Settings → API). Redeploy.

## Install on phones + phone alerts (push notifications)

The app is an installable PWA (name, icon and splash screen come from `public/manifest.webmanifest` and `public/*.png`).
Phone alerts use Web Push: every in-app notification (the bell) is also pushed to that person's phones, even when the app is closed.
Same events as the bell: new order, order ready, order cancelled, item to approve (admin); new order with my items, item approved/rejected (maker);
order assigned, ready for pickup (delivery); every status change (customer).

One-time setup (about 10 minutes):

1. **Make the keys.** Open any website, press F12, open the **Console** tab, paste the contents of `scripts/generate-vapid-keys.js`
   and press Enter. It prints a public and a private key. Keep the private key secret.
2. **Vercel** -> Settings -> Environment Variables: add `VITE_VAPID_PUBLIC_KEY` = the public key. Redeploy.
3. **Supabase -> SQL Editor:** run `supabase/migrations/004_push.sql`.
4. **Supabase -> Edge Functions -> Deploy a new function -> "Via Editor":** name it `send-push`, paste the contents of
   `supabase/functions/send-push/index.ts`, and **turn "Verify JWT" off**. Deploy.
5. **Edge Functions -> Secrets:** add
   `VAPID_PUBLIC_KEY` (same public key), `VAPID_PRIVATE_KEY` (the private key), `VAPID_SUBJECT` (`mailto:you@example.com`) and
   `PUSH_SECRET` (any long random text you invent).
6. **Connect the database to the function.** In the SQL Editor run this (use your project's ref from its URL, and the same `PUSH_SECRET`):
   ```sql
   insert into app_config (key, value) values
     ('push_url',    'https://YOUR_PROJECT_REF.supabase.co/functions/v1/send-push'),
     ('push_secret', 'THE_SAME_PUSH_SECRET')
   on conflict (key) do update set value = excluded.value;
   ```
7. **Try it.** Open the app on your phone, tap the bell, **Turn on alerts**, then **Send a test alert** and close the app.
   iPhone needs iOS 16.4+ and the app installed first (Share -> Add to Home Screen) before alerts can be turned on.

If a test alert never arrives: Supabase -> Edge Functions -> `send-push` -> **Logs** shows why. Until step 6 is done everything else keeps working; only phone alerts are off.

## Demo data (to see every screen filled in)

Run `supabase/demo/seed_demo.sql` in the SQL editor (after migrations 001-006). If you seeded before 006, run `supabase/demo/remove_demo.sql` first, then `seed_demo.sql` again. It adds 3 makers, 3 delivery boys, 7 customers
(one blocked), 18 dishes (approved, pending, rejected, sold out, switched off), 10 days of order history, today's orders in every status,
earnings, cash waiting to be settled, notifications and an activity log. It shows a table of the demo logins when it finishes.

| Role | Logins (password `Demo@1234`) |
|---|---|
| Food makers | `lakshmi@`, `bindu@`, `mary@` |
| Delivery | `arun@`, `sreejith@` (on duty), `anil@` (off duty) |
| Customers | `priya@`, `rahul@`, `fathima@`, `joseph@`, `meera@`, `suresh@`, `vishnu@` (blocked) |

All emails end in `demo.kadiveetta.test`. Use your own admin account to see the admin panel (a "Demo Admin" exists only as the actor in the activity log and cannot log in).

* Demo logins stop working automatically after 14 days. The password is public, so remove the data before you open the shop to real customers.
* Real customers can see and order the demo dishes while demo data exists.
* No push alerts are sent for demo rows, and none of your own data or settings are changed.
* To remove everything: run `supabase/demo/remove_demo.sql`. (Delivery areas and categories it added are kept; delete them in Settings if unwanted.)

## How ordering works (pre-order)

- Customers order **for a delivery time** (Admin -> Settings -> Delivery times). Each time has a **cutoff** (default 1 PM): after it, today's orders for that time close and customers can pre-order for tomorrow.
- **No account needed**: guests order with name, phone and address and get a private tracking link (`/track/...`). Logged-in customers see all their orders.
- Payment: cash on delivery, UPI on delivery (the delivery boy shows a QR), or pay now by UPI (QR at checkout; admin taps *Mark paid*). Set your UPI ID in Settings.
- At the cutoff every Placed order becomes **Confirmed** and each maker gets an alert with their **cooking list**. This runs every 5 minutes if `pg_cron` is enabled (Supabase -> Database -> Extensions -> pg_cron, then re-run `006_preorder.sql`), and also whenever the admin or a maker opens the app.
- Maker: *Cooking list* -> **Started cooking** -> **Ready for pickup**, then tick the packing list. A dish's quantity is now the **most they can make per day**.
- Admin: Dashboard -> **Assign delivery run** gives a delivery time's orders to one delivery boy. He collects from each maker's house (set pickup addresses on the Makers page), taps **Start deliveries**, then **Delivered** (cash / UPI / already paid) or **Not delivered** (with a reason).
- Admin extras: *New order* (phone / WhatsApp orders, also after the cutoff), *Report* (daily money, dishes and makers), Settings for WhatsApp number, FSSAI number, banner and how many days ahead people can order.
- Language: English / മലയാളം switch on the Profile page (makers start in Malayalam). Add Malayalam dish names in the dish form.

## Make your account the admin

Sign up in the app first (so your user exists), then run in the SQL editor with your email:

```sql
update user_roles
set role = 'admin'
where user_id = (select id from auth.users where email = 'YOUR_EMAIL@example.com');
```

Reload the app; you land in the admin panel. From there use **Users** to make others
Food maker / Delivery, and **Settings** to add delivery areas (customers cannot order until at least one exists).

## Develop

```bash
npm install
cp .env.example .env   # fill in the two values
npm run dev
```

All interface text is in `src/lib/strings.ts` (ready for a Malayalam copy).
