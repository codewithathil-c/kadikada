import { useState } from "react";
import { useParams } from "react-router-dom";
import { MapPinned, Phone } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDateTime, fmtTime, inr, mapsHref, showPhone, telHref } from "@/lib/format";
import { Badge, Empty, ErrorBox, Field, Input, Loading, PageHead, Select, Sheet, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/StatusBadge";
import { OrderTimeline } from "@/components/OrderTimeline";
import { ReasonSheet } from "@/components/ReasonSheet";
import { T } from "@/lib/strings";
import type { Order, OrderEvent, OrderItem } from "@/lib/types";

interface Boy { id: string; name: string; active: number }
type OI = OrderItem & { maker?: { name: string } | null };
type Detail = Omit<Order, "order_items"> & { order_items: OI[]; boy: { name: string; phone: string } | null };

export default function AdminOrderDetail() {
  const { id } = useParams();
  const { run, busy } = useAction();
  const [sheet, setSheet] = useState<"accept" | "reject" | "cancel" | "assign" | null>(null);
  const [mins, setMins] = useState("45");
  const [boy, setBoy] = useState("");

  const { data, loading, error, reload } = useData(async () => {
    const o = unwrap(await supabase.from("orders").select("*, order_items(*, maker:profiles!maker_id(name)), boy:profiles!delivery_boy_id(name, phone)").eq("id", id!).maybeSingle()) as Detail | null;
    if (!o) return null;
    const events = unwrap(await supabase.from("order_events").select("*").eq("order_id", id!).order("id")) as OrderEvent[];
    const roles = unwrap(await supabase.from("user_roles").select("user_id").eq("role", "delivery")) as { user_id: string }[];
    const ids = roles.map((r) => r.user_id);
    const profs = ids.length ? (unwrap(await supabase.from("profiles").select("id,name,on_duty,blocked").in("id", ids)) as { id: string; name: string; on_duty: boolean; blocked: boolean }[]) : [];
    const act = ids.length ? (unwrap(await supabase.from("orders").select("delivery_boy_id").in("status", ["accepted", "preparing", "ready", "picked_up"]).in("delivery_boy_id", ids)) as { delivery_boy_id: string }[]) : [];
    const boys: Boy[] = profs.filter((p) => (p.on_duty || p.id === o.delivery_boy_id) && !p.blocked).map((p) => ({ id: p.id, name: p.name, active: act.filter((a) => a.delivery_boy_id === p.id).length }));
    return { o, events, boys };
  }, [id], ["orders", "order_items", "order_events", "profiles"]);

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data) return <Empty emoji="🔍" title={T.orders.notFound} />;
  const { o, events, boys } = data;
  const rpc = (fn: string, args: object, ok?: string) => run(async () => { const { error } = await supabase.rpc(fn, args); if (error) throw error; await reload(); }, ok);
  const canAssign = ["accepted", "preparing", "ready", "picked_up"].includes(o.status);
  const canCancel = !["delivered", "rejected", "cancelled"].includes(o.status);
  const est = new Date(Date.now() + Number(mins) * 60000);

  return (
    <div className="space-y-4">
      <PageHead title={T.orders.number(o.order_no)}><StatusBadge s={o.status} /></PageHead>

      <div className="flex flex-wrap gap-2">
        {o.status === "placed" && <><Button onClick={() => setSheet("accept")}>{T.admin.accept}</Button><Button variant="outline" className="border-red-300 text-red-700" onClick={() => setSheet("reject")}>{T.admin.reject}</Button></>}
        {canAssign && <Button variant="outline" onClick={() => { setBoy(o.delivery_boy_id ?? ""); setSheet("assign"); }}>{o.delivery_boy_id ? T.admin.reassign : T.admin.assign}</Button>}
        {canCancel && o.status !== "placed" && <Button variant="outline" className="border-red-300 text-red-700" onClick={() => setSheet("cancel")}>{T.admin.cancelOrder}</Button>}
      </div>

      {o.reject_reason && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-900"><b>{T.orders.rejectedWhy}:</b> {o.reject_reason}</div>}
      {o.cancel_reason && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-900"><b>{T.orders.cancelledWhy}:</b> {o.cancel_reason}</div>}

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-2 p-4 text-sm">
          <h2 className="font-bold">{T.admin.customer}</h2>
          <p className="font-semibold">{o.customer_name}</p>
          <p>{[o.house, o.street, o.landmark, o.area_name].filter(Boolean).join(", ")}</p>
          {o.note && <p className="text-black/70">{T.common.note}: {o.note}</p>}
          <div className="grid gap-2 pt-1 sm:grid-cols-2">
            <a href={telHref(o.customer_phone)}><Button variant="outline" className="w-full" size="sm"><Phone size={14} />{showPhone(o.customer_phone)}</Button></a>
            <a href={mapsHref(o)} target="_blank" rel="noreferrer"><Button variant="outline" className="w-full" size="sm"><MapPinned size={14} />{T.common.openMaps}</Button></a>
          </div>
          <p className="text-xs text-black/60">{T.orders.placedAt} {fmtDateTime(o.created_at)}{o.est_delivery && ` · ${T.orders.estimated} ${fmtTime(o.est_delivery)}`}</p>
        </Card>
        <Card className="space-y-2 p-4 text-sm">
          <h2 className="font-bold">{T.orders.deliveryBoy}</h2>
          {o.boy ? <><p className="font-semibold">{o.boy.name}</p><a className="text-brand underline" href={telHref(o.boy.phone)}>{showPhone(o.boy.phone)}</a></> : <p className="text-black/60">{T.admin.notAssigned}</p>}
          {o.cash_collected != null && <p>{T.delivery.cashCollected}: <b>{inr(o.cash_collected)}</b> {o.cash_settled ? <Badge tone="green">{T.delivery.settled}</Badge> : <Badge tone="yellow">{T.admin.notSettled}</Badge>}</p>}
        </Card>
      </div>

      <Card className="space-y-2 p-4">
        <h2 className="font-bold">{T.common.itemsTitle}</h2>
        {o.order_items?.map((i) => {
          const m = i.maker;
          return (
            <div key={i.id} className="flex items-center justify-between gap-2 text-sm">
              <span>{i.name} × {i.qty} <span className="text-xs text-black/60">· {m?.name}</span></span>
              <span className="flex items-center gap-2"><Badge tone={i.prep === "ready" ? "green" : i.prep === "preparing" ? "orange" : "gray"}>{T.prep[i.prep]}</Badge>{inr(i.price * i.qty)}</span>
            </div>
          );
        })}
        <div className="flex justify-between border-t border-black/10 pt-2 text-sm"><span>{T.common.delivery}</span><span>{inr(o.delivery_charge)}</span></div>
        <div className="flex justify-between font-bold"><span>{T.common.total} ({T.cart.cod})</span><span>{inr(o.total)}</span></div>
      </Card>

      <Card className="p-4"><h2 className="mb-3 font-bold">{T.orders.timeline}</h2><OrderTimeline events={events} /></Card>

      <Sheet open={sheet === "accept"} onClose={() => setSheet(null)} title={T.admin.accept}>
        <div className="space-y-3">
          <Field label={T.admin.estimatedIn} hint={`${T.orders.estimated}: ${fmtTime(est.toISOString())}`}>
            <Select value={mins} onChange={(e) => setMins(e.target.value)}>{[20, 30, 45, 60, 75, 90, 120].map((m) => <option key={m} value={m}>{m} {T.common.minutes}</option>)}</Select>
          </Field>
          <Button className="h-12 w-full text-base" disabled={busy} onClick={async () => { if (await rpc("admin_accept_order", { p_order: o.id, p_est: est.toISOString() }, T.admin.accepted)) setSheet(null); }}>{T.admin.accept}</Button>
        </div>
      </Sheet>
      <Sheet open={sheet === "assign"} onClose={() => setSheet(null)} title={T.admin.assign}>
        <div className="space-y-3">
          {boys.length === 0 ? <p className="text-sm text-black/60">{T.admin.noBoysOnDuty}</p> : (
            <Field label={T.admin.deliveryBoy}>
              <Select value={boy} onChange={(e) => setBoy(e.target.value)}>
                <option value="">{T.admin.chooseBoy}</option>
                {boys.map((b) => <option key={b.id} value={b.id}>{b.name} — {b.active} {T.admin.activeOrders}</option>)}
              </Select>
            </Field>
          )}
          <Button className="h-12 w-full text-base" disabled={busy || !boy} onClick={async () => { if (await rpc("assign_delivery", { p_order: o.id, p_boy: boy }, T.admin.assigned)) setSheet(null); }}>{T.common.confirm}</Button>
        </div>
      </Sheet>
      <ReasonSheet open={sheet === "reject"} onClose={() => setSheet(null)} title={T.admin.reject} required
        onSubmit={async (r) => { const { error } = await supabase.rpc("admin_reject_order", { p_order: o.id, p_reason: r }); if (error) throw error; await reload(); }} />
      <ReasonSheet open={sheet === "cancel"} onClose={() => setSheet(null)} title={T.admin.cancelOrder}
        onSubmit={async (r) => { const { error } = await supabase.rpc("cancel_order", { p_order: o.id, p_reason: r || null }); if (error) throw error; await reload(); }} />
    </div>
  );
}
