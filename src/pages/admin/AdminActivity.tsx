import { useEffect, useState } from "react";
import { supabase, unwrap } from "@/lib/supabase";
import { fmtDay, fmtTime, istDate } from "@/lib/format";
import { Badge, Empty, ErrorBox, Field, Input, Loading, PageHead, Select } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { T } from "@/lib/strings";

interface Log { id: number; actor_id: string | null; actor_name: string | null; actor_role: string | null; action: string; entity: string | null; details: Record<string, unknown> | null; created_at: string }
const PAGE = 50;

const iconFor = (a: string): [string, string] =>
  a.startsWith("order_placed") ? ["🧾", "bg-amber-100"] : a === "order_accepted" || a === "order_confirmed" ? ["✅", "bg-blue-100"] : a === "order_rejected" || a === "order_cancelled" ? ["✖️", "bg-red-100"]
  : a === "order_assigned" ? ["🛵", "bg-indigo-100"] : a.startsWith("order_") ? ["📦", "bg-orange-100"] : a === "cash_settled" ? ["💵", "bg-green-100"]
  : a.startsWith("item_prep") ? ["👩‍🍳", "bg-orange-100"] : a.startsWith("item_") ? ["🥘", "bg-yellow-100"] : a === "role_changed" ? ["👤", "bg-purple-100"]
  : a.startsWith("user_") ? ["🚫", "bg-red-100"] : a === "duty_changed" ? ["🟢", "bg-green-100"] : a.startsWith("settings") ? ["⚙️", "bg-slate-200"]
  : a.startsWith("delivery_area") ? ["📍", "bg-sky-100"] : a.startsWith("category") ? ["🏷️", "bg-pink-100"] : ["•", "bg-slate-100"];
const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));

function describe(l: Log): string {
  const d = l.details ?? {};
  const parts: string[] = [];
  if (d.order_no) parts.push(`#${d.order_no}`);
  if (d.name) parts.push(String(d.name));
  if (d.from !== undefined && d.to !== undefined) parts.push(`${d.from} → ${d.to}`);
  if (d.old_name && d.old_name !== d.name) parts.push(`(was ${d.old_name})`);
  if (d.old_price !== undefined && d.old_price !== d.price) parts.push(`₹${d.old_price} → ₹${d.price}`);
  else if (d.price !== undefined && l.action === "item_added") parts.push(`₹${d.price}`);
  if (d.available !== undefined) parts.push(d.available ? "available" : "not available");
  if (d.reason || d.note) parts.push(`“${d.reason ?? d.note}”`);
  if (d.amount !== undefined) parts.push(`₹${d.amount}`);
  if (d.total !== undefined && l.action === "order_placed") parts.push(`₹${d.total}`);
  if (l.entity && ["settings", "delivery_area", "category"].includes(l.entity)) {
    const nw = (d.new ?? d.old) as Record<string, unknown> | null;
    if (nw?.name) parts.push(String(nw.name));
    if (l.entity === "settings" && d.old && d.new) {
      const o = d.old as Record<string, unknown>, n = d.new as Record<string, unknown>;
      parts.push(Object.keys(n).filter((k) => n[k] !== o[k]).map((k) => `${k}: ${o[k]} → ${n[k]}`).join(", "));
    }
  }
  return parts.join(" · ");
}

export default function AdminActivity() {
  const [user, setUser] = useState(""); const [action, setAction] = useState(""); const [from, setFrom] = useState(""); const [to, setTo] = useState(istDate());
  const [rows, setRows] = useState<Log[]>([]); const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<{ id: string; name: string | null }[]>([]);

  useEffect(() => { supabase.from("profiles").select("id,name").order("name").then(({ data }) => setUsers((data as typeof users) ?? [])); }, []);

  const load = async (offset: number) => {
    setLoading(true);
    try {
      let q = supabase.from("activity_log").select("*").order("created_at", { ascending: false }).range(offset, offset + PAGE - 1);
      if (user) q = q.eq("actor_id", user);
      if (action) q = q.eq("action", action);
      if (from) q = q.gte("created_at", new Date(from + "T00:00:00+05:30").toISOString());
      if (to) q = q.lte("created_at", new Date(to + "T23:59:59+05:30").toISOString());
      const data = unwrap(await q) as Log[];
      setRows((r) => (offset ? [...r, ...data] : data)); setMore(data.length === PAGE); setError(null);
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  };
  useEffect(() => { load(0); }, [user, action, from, to]);

  return (
    <div className="space-y-3">
      <PageHead title={T.admin.activity} />
      <Card className="grid grid-cols-2 gap-3 p-3 md:grid-cols-4">
        <Field label={T.admin.byUser}><Select value={user} onChange={(e) => setUser(e.target.value)}><option value="">{T.common.all}</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name ?? u.id.slice(0, 6)}</option>)}</Select></Field>
        <Field label={T.admin.byAction}><Select value={action} onChange={(e) => setAction(e.target.value)}><option value="">{T.common.all}</option>{Object.entries(T.actions).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label={T.admin.from}><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label={T.admin.to}><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </Card>
      {error && <ErrorBox message={error} />}
      {rows.length === 0 && !loading ? <Empty emoji="📜" title={T.admin.noActivity} /> : (
        <div className="space-y-5">
          {[...new Set(rows.map((l) => dayKey(l.created_at)))].map((d) => (
            <section key={d}>
              <h2 className="mb-2 px-1 text-xs font-extrabold uppercase tracking-wide text-muted">{d === istDate() ? T.common.today : fmtDay(d)}</h2>
              <Card className="divide-y divide-black/[0.06]">
                {rows.filter((l) => dayKey(l.created_at) === d).map((l) => {
                  const [ic, bg] = iconFor(l.action);
                  return (
                    <div key={l.id} className="flex gap-3 p-3.5 text-sm">
                      <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base ${bg}`}>{ic}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2"><p className="font-bold">{(T.actions as Record<string, string>)[l.action] ?? l.action}</p><span className="shrink-0 text-xs text-muted">{fmtTime(l.created_at)}</span></div>
                        <p className="break-words text-ink/80">{describe(l) || "—"}</p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">{l.actor_name ?? T.admin.system}{l.actor_role && <Badge>{(T.role as Record<string, string>)[l.actor_role] ?? l.actor_role}</Badge>}</p>
                      </div>
                    </div>
                  );
                })}
              </Card>
            </section>
          ))}
        </div>
      )}
      {loading && <Loading />}
      {more && !loading && <Button variant="outline" className="w-full" onClick={() => load(rows.length)}>{T.common.loadMore}</Button>}
    </div>
  );
}
