export default function Setup() {
  return (
    <div className="mx-auto max-w-lg space-y-4 p-6">
      <h1 className="text-2xl font-bold text-brand">🍠 kadiveetta — setup needed</h1>
      <p>This app needs your Supabase project. In Vercel → Project → Settings → Environment Variables add:</p>
      <pre className="overflow-x-auto rounded-lg bg-black/5 p-3 text-sm">{`VITE_SUPABASE_URL=https://xxxx.supabase.co\nVITE_SUPABASE_ANON_KEY=your-anon-public-key`}</pre>
      <p>Then redeploy. Database setup: run <code>supabase/migrations/001_kadiveetta.sql</code> in the Supabase SQL editor.</p>
    </div>
  );
}
