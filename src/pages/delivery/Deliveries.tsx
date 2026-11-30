import { useState } from "react";
import { Bike, MapPinned, Phone } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { fmtTime, inr, mapsHref, showPhone, telHref, timeAgo } from "@/lib/format";
import { Empty, ErrorBox, Field, Input, PageHead, Sheet, Skeleton, Switch, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/StatusBadge";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Order } from "@/lib/types";

const rank: Record<string, number> = { picked_up: 0, ready: 1, preparing: 2, accepted: 3 };

export default function Deliveries() {
  useTick(30000);
  const { session, profile, refresh } = useAuth();
  const { run, busy } = useAction();
  const [delivering, setDelivering] = useState<Order | null>(null);
  const [cash, setCash] = useState("");
  const { data, loading, error, reload } = useData(async () =>
    unwrap(await supabase.from("orders").select("*, order_items(*)").eq("delivery_boy_id", session!.user.id)
      .in("status", ["accepted", "preparing", "ready", "picked_up"]).order("created_at")) as Order[],
    [session?.user.id], ["orders", "order_items"]);
  const rpc = (fn: string, args: object) => run(async () => { const { error } = await supabase.rpc(fn, args); if (error) throw error; await reload(); });
  const on = !!profile?.on_duty;
  const list = [...(data ?? [])].sort((a, b) => rank[a.status] - rank[b.status]);

  return (
    <div className="space-y-4">
      <PageHead title={T.delivery.title} />
      <div className={cn("flex items-center justify-between gap-3 rounded-2xl border p-4 transition", on ? "border-green-300 bg-leaf-50" : "border-black/[0.08] bg-white")}>
        <div className="flex items-center gap-3"><span className={cn("flex h-11 w-11 items-center justify-center rounded-full", on ? "bg-leaf text-white" : "bg-black/10 text-black/60")}><Bike size={22} /></span>
          <div><p className="font-extrabold">{on ? T.delivery.onDuty : T.delivery.offDuty}</p><p className="text-xs text-muted">{on ? T.delivery.onHint : T.delivery.dutyHint}</p></div></div>
        <Switch tone="leaf" checked={on} onChange={(v) => run(async () => { const { error } = await supabase.from("profiles").update({ on_duty: v }).eq("id", session!.user.id); if (error) throw error; await refresh(); })} />
      </div>

      {loading ? <div className="space-y-3"><Skeleton className="h-64" /><Skeleton className="h-48" /></div> : error ? <ErrorBox message={error} retry={reload} /> : !list.length ? (
        <Empty emoji="🛵" title={T.delivery.emptyTitle} hint={T.delivery.emptyHint} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((o) => (
            <div key={o.id} className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white shadow-card">
              <div className="flex items-center justify-between border-b border-black/[0.06] bg-black/[0.02] px-4 py-3"><div className="flex items-baseline gap-2"><span className="text-lg font-extrabold">{T.orders.number(o.order_no)}</span><span className="text-xs text-muted">{timeAgo(o.created_at)}</span></div><StatusBadge s={o.status} /></div>
              <div className="space-y-3 p-4">
                <div><p className="text-base font-extrabold">{o.customer_name}</p><p className="text-sm text-muted">{[o.house, o.street, o.landmark, o.area_name].filter(Boolean).join(", ")}</p>
                  {o.note && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">“{o.note}”</p>}</div>
                <div className="grid grid-cols-2 gap-2">
                  <a href={telHref(o.customer_phone)} aria-label={`${T.common.call} ${showPhone(o.customer_phone)}`}><Button variant="outline" className="w-full"><Phone size={16} />{T.common.call}</Button></a>
                  <a href={mapsHref(o)} target="_blank" rel="noreferrer"><Button variant="outline" className="w-full"><MapPinned size={16} />{T.delivery.map}</Button></a>
                </div>
                <ul className="rounded-xl bg-black/[0.04] p-3 text-sm">{o.order_items?.map((i) => <li key={i.id}><b>{i.qty}×</b> {i.name}</li>)}</ul>
                <div className="flex items-center justify-between rounded-xl bg-brand-50 px-4 py-3"><span className="text-sm font-semibold">{T.delivery.collect}</span><span className="text-2xl font-extrabold text-brand">{inr(o.total)}</span></div>
                {o.status === "picked_up" ? (
                  <Button variant="success" size="lg" className="h-14 w-full text-base" onClick={() => { setDelivering(o); setCash(String(o.total)); }}>{T.delivery.delivered}</Button>
                ) : (
                  <Button size="lg" className="h-14 w-full text-base" disabled={o.status !== "ready" || busy} onClick={() => rpc("delivery_mark_picked_up", { p_order: o.id })}>
                    {o.status === "ready" ? T.delivery.pickedUp : T.delivery.waiting}
                  </Button>
                )}
                {o.est_delivery && <p className="text-center text-xs text-muted">{T.orders.estimated}: {fmtTime(o.est_delivery)}</p>}
              </div>
            </div>
          ))}
        </div>
      )}

      <Sheet open={!!delivering} onClose={() => setDelivering(null)} title={T.delivery.delivered}>
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-xl bg-brand-50 px-4 py-3"><span className="text-sm font-semibold">{delivering && T.orders.number(delivering.order_no)} · {T.delivery.collect}</span><b className="text-xl text-brand">{delivering && inr(delivering.total)}</b></div>
          <Field label={T.delivery.cashCollected}><Input type="number" inputMode="decimal" min={0} value={cash} onChange={(e) => setCash(e.target.value)} className="text-xl font-bold" /></Field>
          <Button variant="success" size="lg" className="w-full" disabled={busy || cash === ""} onClick={async () => { if (delivering) { await rpc("delivery_mark_delivered", { p_order: delivering.id, p_cash: Number(cash) }); setDelivering(null); } }}>{T.common.confirm}</Button>
        </div>
      </Sheet>
    </div>
  );
}
