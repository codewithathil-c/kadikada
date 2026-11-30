import { useState } from "react";
import { MapPinned, Phone } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { fmtTime, inr, mapsHref, showPhone, telHref } from "@/lib/format";
import { Empty, ErrorBox, Field, Input, Loading, PageHead, Sheet, Switch, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/StatusBadge";
import { T } from "@/lib/strings";
import type { Order } from "@/lib/types";

export default function Deliveries() {
  const { session, profile, refresh } = useAuth();
  const { run, busy } = useAction();
  const [delivering, setDelivering] = useState<Order | null>(null);
  const [cash, setCash] = useState("");
  const { data, loading, error, reload } = useData(async () =>
    unwrap(await supabase.from("orders").select("*, order_items(*)").eq("delivery_boy_id", session!.user.id)
      .in("status", ["accepted", "preparing", "ready", "picked_up"]).order("created_at")) as Order[],
    [session?.user.id], ["orders", "order_items"]);

  const rpc = (fn: string, args: object) => run(async () => { const { error } = await supabase.rpc(fn, args); if (error) throw error; await reload(); });

  return (
    <div className="space-y-4">
      <PageHead title={T.delivery.title} />
      <Card className="flex items-center justify-between p-4">
        <div><p className="font-semibold">{profile?.on_duty ? T.delivery.onDuty : T.delivery.offDuty}</p><p className="text-xs text-black/60">{T.delivery.dutyHint}</p></div>
        <Switch checked={!!profile?.on_duty} onChange={(v) => run(async () => { const { error } = await supabase.from("profiles").update({ on_duty: v }).eq("id", session!.user.id); if (error) throw error; await refresh(); })} />
      </Card>

      {loading ? <Loading /> : error ? <ErrorBox message={error} retry={reload} /> : !data?.length ? (
        <Empty emoji="🛵" title={T.delivery.emptyTitle} hint={T.delivery.emptyHint} />
      ) : data.map((o) => (
        <Card key={o.id} className="space-y-3 p-4">
          <div className="flex items-center justify-between"><span className="text-lg font-bold">{T.orders.number(o.order_no)}</span><StatusBadge s={o.status} /></div>
          <div className="text-sm">
            <p className="font-semibold">{o.customer_name}</p>
            <p>{[o.house, o.street, o.landmark, o.area_name].filter(Boolean).join(", ")}</p>
            {o.note && <p className="mt-1 text-black/70">{T.common.note}: {o.note}</p>}
            {o.est_delivery && <p className="mt-1 text-xs text-black/60">{T.orders.estimated}: {fmtTime(o.est_delivery)}</p>}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <a href={telHref(o.customer_phone)}><Button variant="outline" className="w-full"><Phone size={16} />{showPhone(o.customer_phone)}</Button></a>
            <a href={mapsHref(o)} target="_blank" rel="noreferrer"><Button variant="outline" className="w-full"><MapPinned size={16} />{T.common.openMaps}</Button></a>
          </div>
          <ul className="rounded-lg bg-black/5 p-3 text-sm">{o.order_items?.map((i) => <li key={i.id}>{i.name} × {i.qty}</li>)}</ul>
          <div className="flex items-center justify-between"><span className="text-sm text-black/60">{T.delivery.collect}</span><span className="text-2xl font-extrabold text-brand">{inr(o.total)}</span></div>
          {o.status === "picked_up" ? (
            <Button className="h-12 w-full bg-green-700 text-base hover:bg-green-700/90" onClick={() => { setDelivering(o); setCash(String(o.total)); }}>{T.delivery.delivered}</Button>
          ) : (
            <Button className="h-12 w-full text-base" disabled={o.status !== "ready" || busy} onClick={() => rpc("delivery_mark_picked_up", { p_order: o.id })}>
              {o.status === "ready" ? T.delivery.pickedUp : T.delivery.waiting}
            </Button>
          )}
        </Card>
      ))}

      <Sheet open={!!delivering} onClose={() => setDelivering(null)} title={T.delivery.delivered}>
        <div className="space-y-3">
          <p className="text-sm text-black/60">{delivering && `${T.orders.number(delivering.order_no)} · ${T.delivery.collect} ${inr(delivering.total)}`}</p>
          <Field label={T.delivery.cashCollected}><Input type="number" inputMode="decimal" min={0} value={cash} onChange={(e) => setCash(e.target.value)} /></Field>
          <Button className="h-12 w-full text-base" disabled={busy || cash === ""} onClick={async () => { if (delivering) { await rpc("delivery_mark_delivered", { p_order: delivering.id, p_cash: Number(cash) }); setDelivering(null); } }}>{T.common.confirm}</Button>
        </div>
      </Sheet>
    </div>
  );
}
