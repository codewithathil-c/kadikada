import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Bike, Banknote, MapPinned, Phone, UserRound } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDateTime, fmtTime, inr, mapsHref, showPhone, telHref, timeAgo } from "@/lib/format";
import { Alert, Avatar, Badge, Empty, ErrorBox, Field, Select, SectionCard, Sheet, Skeleton, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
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

  if (loading) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><div className="grid gap-4 lg:grid-cols-[1fr_340px]"><Skeleton className="h-80" /><Skeleton className="h-56" /></div></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data) return <Empty emoji="🔍" title={T.orders.notFound} />;
  const { o, events, boys } = data;
  const rpc = (fn: string, args: object, ok?: string) => run(async () => { const { error } = await supabase.rpc(fn, args); if (error) throw error; await reload(); }, ok);
  const canAssign = ["accepted", "preparing", "ready", "picked_up"].includes(o.status);
  const canCancel = !["delivered", "rejected", "cancelled"].includes(o.status);
  const est = new Date(Date.now() + Number(mins) * 60000);
  const next = o.status === "placed" ? "Accept this order to send it to the kitchen, or reject it with a reason."
    : canAssign && !o.delivery_boy_id ? "Assign a delivery boy so the order is collected as soon as it is ready."
    : o.status === "delivered" ? "This order is complete." : o.status === "rejected" || o.status === "cancelled" ? "This order is closed." : "Everything is on track. You can reassign or cancel if needed.";

  return (
    <div className="space-y-4">
      <Link to="/admin/orders" className="hidden text-sm font-semibold text-brand hover:underline md:inline-block">← {T.admin.orders}</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">{T.orders.number(o.order_no)}</h1><StatusBadge s={o.status} />
        <span className="text-sm text-muted" title={fmtDateTime(o.created_at)}>{timeAgo(o.created_at)}</span>
      </div>
      {o.reject_reason && <Alert tone="error"><b>{T.orders.rejectedWhy}:</b> {o.reject_reason}</Alert>}
      {o.cancel_reason && <Alert tone="error"><b>{T.orders.cancelledWhy}:</b> {o.cancel_reason}</Alert>}

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_340px]">
        <div className="order-2 space-y-4 lg:order-1">
          <SectionCard title={T.admin.customer} icon={UserRound}>
            <div className="flex items-start gap-3">
              <Avatar name={o.customer_name} />
              <div className="min-w-0 flex-1 text-sm"><p className="text-base font-bold">{o.customer_name}</p><p className="text-muted">{[o.house, o.street, o.landmark, o.area_name].filter(Boolean).join(", ")}</p>
                {o.note && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-950">“{o.note}”</p>}</div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <a href={telHref(o.customer_phone)}><Button variant="outline" className="w-full"><Phone size={16} />{showPhone(o.customer_phone)}</Button></a>
              <a href={mapsHref(o)} target="_blank" rel="noreferrer"><Button variant="outline" className="w-full"><MapPinned size={16} />{T.common.openMaps}</Button></a>
            </div>
          </SectionCard>

          <SectionCard title={T.common.itemsTitle}>
            <div className="divide-y divide-black/[0.06]">
              {o.order_items?.map((i) => (
                <div key={i.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0"><p className="font-semibold"><span className="font-extrabold">{i.qty}×</span> {i.name}</p><p className="text-xs text-muted">{T.admin.by(i.maker?.name ?? "—")}</p></div>
                  <div className="flex shrink-0 items-center gap-3"><Badge tone={i.prep === "ready" ? "green" : i.prep === "preparing" ? "orange" : "gray"}>{T.prep[i.prep]}</Badge><span className="w-16 text-right font-bold">{inr(i.price * i.qty)}</span></div>
                </div>
              ))}
            </div>
            <div className="mt-2 space-y-1.5 border-t border-dashed border-black/15 pt-3 text-sm">
              <div className="flex justify-between text-muted"><span>{T.cart.itemTotal}</span><span>{inr(o.subtotal)}</span></div>
              <div className="flex justify-between text-muted"><span>{T.cart.deliveryFee}</span><span>{inr(o.delivery_charge)}</span></div>
              <div className="flex justify-between text-base font-extrabold"><span>{T.common.total} · {T.cart.cod}</span><span>{inr(o.total)}</span></div>
            </div>
          </SectionCard>

          <SectionCard title={T.orders.timeline}><OrderTimeline events={events} /></SectionCard>
        </div>

        <aside className="order-1 space-y-4 lg:order-2 lg:sticky lg:top-20">
          <SectionCard title={T.admin.nextStep}>
            <p className="mb-3 text-sm text-muted">{next}</p>
            <div className="space-y-2">
              {o.status === "placed" && <>
                <Button size="lg" className="w-full" onClick={() => setSheet("accept")}>{T.admin.accept}</Button>
                <Button variant="outline" className="w-full border-red-300 text-red-800 hover:bg-red-50" onClick={() => setSheet("reject")}>{T.admin.reject}</Button>
              </>}
              {canAssign && <Button size={o.delivery_boy_id ? "default" : "lg"} variant={o.delivery_boy_id ? "outline" : "default"} className="w-full" onClick={() => { setBoy(o.delivery_boy_id ?? ""); setSheet("assign"); }}><Bike size={18} />{o.delivery_boy_id ? T.admin.reassign : T.admin.assign}</Button>}
              {canCancel && o.status !== "placed" && <Button variant="ghost" className="w-full text-red-800 hover:bg-red-50" onClick={() => setSheet("cancel")}>{T.admin.cancelOrder}</Button>}
            </div>
            {o.est_delivery && canCancel && <p className="mt-3 text-sm"><span className="text-muted">{T.orders.estimated}:</span> <b>{fmtTime(o.est_delivery)}</b></p>}
          </SectionCard>

          <SectionCard title={T.orders.deliveryBoy} icon={Bike}>
            {o.boy ? (
              <div className="flex items-center gap-3"><Avatar name={o.boy.name} /><div className="min-w-0 flex-1"><p className="font-bold">{o.boy.name}</p><p className="text-sm text-muted">{showPhone(o.boy.phone)}</p></div>
                <a href={telHref(o.boy.phone)} aria-label={T.common.call}><Button variant="success" size="icon"><Phone size={18} /></Button></a></div>
            ) : <p className="text-sm text-muted">{T.admin.notAssigned}</p>}
            {o.cash_collected != null && (
              <div className="mt-3 flex items-center justify-between rounded-xl bg-black/[0.04] px-3 py-2 text-sm"><span className="flex items-center gap-1.5"><Banknote size={16} />{T.delivery.cashCollected}</span>
                <span className="flex items-center gap-2"><b>{inr(o.cash_collected)}</b>{o.cash_settled ? <Badge tone="green">{T.delivery.settled}</Badge> : <Badge tone="yellow">{T.admin.notSettled}</Badge>}</span></div>
            )}
          </SectionCard>
        </aside>
      </div>

      <Sheet open={sheet === "accept"} onClose={() => setSheet(null)} title={T.admin.accept}>
        <div className="space-y-4">
          <Field label={T.admin.estimatedIn} hint={`${T.orders.estimated}: ${fmtTime(est.toISOString())}`}>
            <Select value={mins} onChange={(e) => setMins(e.target.value)}>{[20, 30, 45, 60, 75, 90, 120].map((m) => <option key={m} value={m}>{m} {T.common.minutes}</option>)}</Select>
          </Field>
          <Button size="lg" className="w-full" disabled={busy} onClick={async () => { if (await rpc("admin_accept_order", { p_order: o.id, p_est: est.toISOString() }, T.admin.accepted)) setSheet(null); }}>{T.admin.accept}</Button>
        </div>
      </Sheet>
      <Sheet open={sheet === "assign"} onClose={() => setSheet(null)} title={T.admin.assign}>
        <div className="space-y-4">
          {boys.length === 0 ? <Alert tone="error">{T.admin.noBoysOnDuty}</Alert> : (
            <div className="space-y-2" role="radiogroup" aria-label={T.admin.deliveryBoy}>
              {boys.map((b) => (
                <button key={b.id} role="radio" aria-checked={boy === b.id} onClick={() => setBoy(b.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition ${boy === b.id ? "border-brand bg-brand-50" : "border-black/[0.07] bg-white"}`}>
                  <Avatar name={b.name} /><span className="min-w-0 flex-1"><span className="block font-bold">{b.name}</span><span className="block text-xs text-muted">{b.active} {T.admin.activeOrders}</span></span>
                  <span className={`h-5 w-5 rounded-full border-2 ${boy === b.id ? "border-brand bg-brand ring-4 ring-brand/15" : "border-black/25"}`} />
                </button>
              ))}
            </div>
          )}
          <Button size="lg" className="w-full" disabled={busy || !boy} onClick={async () => { if (await rpc("assign_delivery", { p_order: o.id, p_boy: boy }, T.admin.assigned)) setSheet(null); }}>{T.common.confirm}</Button>
        </div>
      </Sheet>
      <ReasonSheet open={sheet === "reject"} onClose={() => setSheet(null)} title={T.admin.reject} required
        onSubmit={async (r) => { const { error } = await supabase.rpc("admin_reject_order", { p_order: o.id, p_reason: r }); if (error) throw error; await reload(); }} />
      <ReasonSheet open={sheet === "cancel"} onClose={() => setSheet(null)} title={T.admin.cancelOrder}
        onSubmit={async (r) => { const { error } = await supabase.rpc("cancel_order", { p_order: o.id, p_reason: r || null }); if (error) throw error; await reload(); }} />
    </div>
  );
}
