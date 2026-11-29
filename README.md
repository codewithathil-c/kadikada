# kadiveetta 🍠

Mobile-first ordering and delivery app for home-made evening snacks.
React + TypeScript + Tailwind + Supabase (Postgres, Auth, Storage, Realtime). Hosted on Vercel.

## Setup (once)

1. **Database** – Supabase dashboard → SQL Editor → paste all of `supabase/migrations/001_kadiveetta.sql` → Run.
   (Creates tables, RLS, the `has_role()` function, the `place_order` and other RPCs, triggers, the `food-photos`
   storage bucket and realtime. Run it on a fresh project; it is not re-runnable.)
   Then run `002_auth_fixes.sql` and `003_grants.sql` from the same folder, in that order (both are safe to re-run).
   `003_grants.sql` is required on new Supabase projects, otherwise you get "permission denied for table profiles".
2. **Auth** – Authentication → Providers: Email is on by default. Enable **Google** (needs a Google OAuth client).
   Authentication → URL Configuration: set *Site URL* to your Vercel URL and add it (and `http://localhost:5173`) to *Redirect URLs*.
   For quick testing you can turn off "Confirm email". The Google button appears automatically once Google is enabled there.
   Password-reset emails need the same Site URL / Redirect URLs.
3. **Vercel** – Project → Settings → Environment Variables:
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Supabase → Project Settings → API). Redeploy.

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
