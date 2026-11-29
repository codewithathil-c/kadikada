// Supabase Edge Function: send-push
// Called by the database (pg_net trigger on `notifications`) every time an in-app notification is created.
// Looks up that user's registered phones and sends each a Web Push message.
//
// Secrets (Edge Functions -> Secrets):  VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, PUSH_SECRET
// (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.)
// Deploy with "Verify JWT" OFF: callers are authenticated by the x-push-secret header instead.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** compare without leaking length/position through timing */
function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "POST only" });

  const secret = Deno.env.get("PUSH_SECRET");
  if (!secret) return json(500, { error: "PUSH_SECRET is not set on the function" });
  if (!safeEqual(req.headers.get("x-push-secret") ?? "", secret)) return json(401, { error: "unauthorized" });

  const pub = Deno.env.get("VAPID_PUBLIC_KEY"), priv = Deno.env.get("VAPID_PRIVATE_KEY");
  if (!pub || !priv) return json(500, { error: "VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY are not set on the function" });

  let n: { id?: number; user_id?: string; kind?: string; title?: string; body?: string | null; link?: string | null };
  try { const b = await req.json(); n = b.record ?? b; } catch { return json(400, { error: "invalid JSON" }); }
  if (!n?.user_id || !n?.title) return json(400, { error: "record needs user_id and title" });

  try {
    webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@example.com", pub, priv);
  } catch (e) { return json(500, { error: "bad VAPID keys: " + (e as Error).message }); }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: subs, error } = await db.from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("user_id", n.user_id);
  if (error) return json(500, { error: error.message });
  if (!subs?.length) return json(200, { sent: 0, removed: 0, failed: 0, note: "user has no devices with alerts on" });

  const payload = JSON.stringify({
    title: n.title,
    body: n.body ?? "",
    url: n.link ?? "/",
    tag: n.link ?? n.kind ?? undefined,   // a newer alert for the same order replaces the older one
    id: n.id,
  });

  const results = await Promise.allSettled(subs.map((s) =>
    webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3 * 3600, urgency: "high" })));

  // 404/410 = the phone uninstalled the app or revoked permission: forget it
  const gone: number[] = [];
  let sent = 0, failed = 0;
  results.forEach((r, i) => {
    if (r.status === "fulfilled") sent++;
    else {
      const err = r.reason as { statusCode?: number; message?: string; body?: string };
      const code = err?.statusCode;
      if (code === 404 || code === 410) gone.push(subs[i].id);
      else { failed++; console.error(`push to device ${subs[i].id} failed (status ${code ?? "none"}): ${err?.message ?? err} ${err?.body ?? ""}`); }   // visible in Edge Function logs
    }
  });
  if (gone.length) await db.from("push_subscriptions").delete().in("id", gone);

  return json(200, { sent, removed: gone.length, failed });
});
