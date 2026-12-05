import { useState } from "react";
import { Banknote, Check, CheckCircle2, MapPin, Navigation, Phone, QrCode, Smartphone, Truck, WifiOff, XCircle } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useShop } from "@/lib/shop";
import { inr, mapsHref, showPhone, telHref } from "@/lib/format";
import { slotWindow, ymdIST } from "@/lib/schedule";
import { Empty, ErrorBox, Input, Sheet, Skeleton, Stat, Switch, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { UpiPay } from "@/components/UpiPay";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Order, PaidVia } from "@/lib/types";

interface Pickup { maker_id: string; maker_name: string | null; maker_phone: string | null; pickup_address: string | null; pickup_lat: number | null; pickup_lng: number | null;
  items: { name: string; qty: number }[] | null; packs: number; all_ready: boolean; collected: boolean }
interface Run { pickups: Pickup[]; orders: Order[]; offline?: boolean }
const CACHE = "kadiveetta.run";
const OUT = ["picked_up", "out_for_delivery"];

/** The delivery boy's day: 1) collect from each kitchen, 2) deliver and record how the customer paid. Works from the last saved copy when offline. */
export default function DeliveryRun() {
  const { session, profile, refresh } = useAuth();
  const { settings } = useShop();
  const date = ymdIST();
  const { run, busy } = useAction();
  const [paying, setPaying] = useState<Order | null>(null);
  const [failing, setFailing] = useState<Order | null>(null);

  const { data, loading, error, reload } = useData<Run>(async () => {
    try {
      const [p, o] = await Promise.all([
        supabase.rpc("delivery_pickups", { p_date: date }),
        supabase.from("orders").select("*, order_items(*)").eq("delivery_boy_id", session!.user.id).eq("delivery_date", date)
          .in("status", ["confirmed", "cooking", "ready", "picked_up", "out_for_delivery", "delivered", "not_delivered"]).order("slot_start").order("area_name").order("order_no"),
      ]);
      const r = { pickups: unwrap(p) as Pickup[], orders: unwrap(o) as Order[] };
      try { localStorage.setItem(CACHE, JSON.stringify({ date, ...r })); } catch { /* full */ }
      return r;
    } catch (e) {
      try { const c = JSON.parse(localStorage.getItem(CACHE) || "null"); if (c?.date === date) return { pickups: c.pickups, orders: c.orders, offline: true }; } catch { /* ignore */ }
      throw e;
    }
  }, [session?.user.id, date], ["orders", "order_items"]);

  const act = (fn: () => PromiseLike<{ error: unknown }>) => run(async () => { const r = await fn(); if (r.error) throw r.error; await reload(); });
  const duty = (
    <Card className="flex items-center justify-between gap-3 p-3.5">
      <div><p className="font-bold">{profile?.on_duty ? T.delivery.onDuty : T.delivery.offDuty}</p><p className="text-xs text-muted">{profile?.on_duty ? T.delivery.onHint : T.delivery.dutyHint}</p></div>
      <Switch tone="leaf" checked={!!profile?.on_duty} onChange={(v) => run(async () => { const { error } = await supabase.from("profiles").update({ on_duty: v }).eq("id", session!.user.id); if (error) throw error; await refresh(); })} />
    </Card>
  );

  if (loading) return <div className="space-y-3"><Skeleton className="h-16" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div>;
  if (error || !data) return <ErrorBox message={error ?? ""} retry={reload} />;
  const { pickups, orders } = data;
  if (!orders.length) return <div className="space-y-4"><h1 className="text-2xl font-extrabold">{T.run.title}</h1>{duty}<Empty emoji="🛵" title={T.run.noRunTitle} hint={T.run.noRunHint} /></div>;

  const toDeliver = orders.filter((o) => OUT.includes(o.status));
  const finished = orders.filter((o) => o.status === "delivered" || o.status === "not_delivered");
  const notYet = orders.filter((o) => ["placed", "confirmed", "cooking", "ready"].includes(o.status));
  const canStart = orders.some((o) => o.status === "picked_up");
  const cash = orders.reduce((s, o) => s + (o.status === "delivered" && !o.cash_settled ? Number(o.cash_collected ?? 0) : 0), 0);
  const upi = orders.reduce((s, o) => s + (o.status === "delivered" ? Number(o.upi_collected ?? 0) : 0), 0);

  return (
    <div className="space-y-5 md:mx-auto md:max-w-2xl">
      <div className="flex items-end justify-between"><h1 className="text-2xl font-extrabold tracking-tight">{T.run.title}</h1><span className="text-sm font-semibold text-muted">{T.run.doneCount(finished.length, orders.length)}</span></div>
      {data.offline && <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900"><WifiOff size={16} />{T.run.offline}</div>}
      {duty}
      <div className="grid grid-cols-2 gap-3"><Stat icon={Banknote} label={T.run.cashInHand} value={inr(cash)} tone="green" /><Stat icon={Smartphone} label={T.run.upiTotal} value={inr(upi)} /></div>

      <section className="space-y-3">
        <h2 className="text-base font-extrabold">{T.run.step1}</h2>
        {pickups.map((p) => (
          <Card key={p.maker_id} className={cn("space-y-2.5 p-4", p.collected && "opacity-70")}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><p className="font-extrabold">{p.maker_name}</p><p className="text-sm text-muted">{p.pickup_address ?? "—"}</p></div>
              <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand">{T.run.packs(p.packs)}</span>
            </div>
            <p className="text-sm">{(p.items ?? []).map((i) => `${i.qty}× ${i.name}`).join(", ")}</p>
            <div className="flex gap-2">
              {p.maker_phone && <a href={telHref(p.maker_phone)}><Button size="sm" variant="outline"><Phone size={15} />{T.run.call}</Button></a>}
              {p.pickup_lat != null && p.pickup_lng != null && <a href={`https://www.google.com/maps/dir/?api=1&destination=${p.pickup_lat},${p.pickup_lng}`} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><Navigation size={15} />{T.run.map}</Button></a>}
              <div className="flex-1" />
              {p.collected ? <span className="flex items-center gap-1 text-sm font-bold text-leaf"><CheckCircle2 size={18} />{T.run.collected}</span>
                : <Button size="sm" variant="success" disabled={busy || !p.all_ready} onClick={() => act(() => supabase.rpc("delivery_collect", { p_date: date, p_maker: p.maker_id }))}>
                    {p.all_ready ? <><Check size={16} />{T.run.collect}</> : T.run.notReady}</Button>}
            </div>
          </Card>
        ))}
        {canStart && <Button size="lg" className="h-14 w-full text-base" disabled={busy} onClick={() => act(() => supabase.rpc("delivery_start_run", { p_date: date }))}><Truck size={20} />{T.run.start}</Button>}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-extrabold">{T.run.step2}</h2>
        {[...toDeliver, ...notYet].map((o) => {
          const due = o.payment_status !== "paid";
          return (
            <Card key={o.id} className={cn("space-y-3 p-4", !OUT.includes(o.status) && "opacity-60")}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><p className="font-extrabold">#{o.order_no} · {o.customer_name}</p>
                  <p className="text-sm text-muted">{[o.house, o.street, o.landmark, o.area_name].filter(Boolean).join(", ")}</p>
                  <p className="text-xs text-muted">{o.slot_name} · {slotWindow(o)}</p></div>
                <div className="shrink-0 text-right"><p className="text-lg font-extrabold">{inr(o.total)}</p>
                  <p className={cn("text-xs font-bold", due ? "text-amber-800" : "text-leaf")}>{due ? `${T.run.toCollect} · ${T.pay.method[o.payment]}` : T.run.paid}</p></div>
              </div>
              <p className="rounded-xl bg-black/[0.04] p-2.5 text-sm">{o.order_items?.map((i) => `${i.qty}× ${i.name}`).join(", ")}{o.note && <span className="block text-muted">“{o.note}”</span>}</p>
              <div className="flex flex-wrap gap-2">
                <a href={telHref(o.customer_phone)}><Button size="sm" variant="outline"><Phone size={15} />{showPhone(o.customer_phone)}</Button></a>
                <a href={mapsHref(o)} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><MapPin size={15} />{T.run.map}</Button></a>
              </div>
              {OUT.includes(o.status) && (
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" className="border-red-300 text-red-800" disabled={busy} onClick={() => setFailing(o)}><XCircle size={17} />{T.run.notDelivered}</Button>
                  <Button variant="success" disabled={busy} onClick={() => setPaying(o)}><CheckCircle2 size={17} />{T.run.delivered}</Button>
                </div>
              )}
            </Card>
          );
        })}
        {!toDeliver.length && !notYet.length && <Empty emoji="🎉" title={T.run.allDone} />}
      </section>

      {finished.length > 0 && (
        <details className="group rounded-2xl border border-black/[0.06] bg-white shadow-card">
          <summary className="flex cursor-pointer list-none items-center justify-between p-4 font-extrabold [&::-webkit-details-marker]:hidden">{T.run.finished}<span className="text-sm text-muted">{finished.length}</span></summary>
          <ul className="divide-y divide-black/[0.06] px-4 pb-3 text-sm">
            {finished.map((o) => <li key={o.id} className="flex justify-between gap-3 py-2"><span>#{o.order_no} · {o.customer_name}</span>
              <span className={o.status === "delivered" ? "font-bold text-leaf" : "font-bold text-red-700"}>{o.status === "delivered" ? `${inr(o.total)} · ${o.paid_via ? T.pay.paidVia[o.paid_via] : ""}` : T.status.not_delivered}</span></li>)}
          </ul>
        </details>
      )}

      {paying && <PaySheet o={paying} upiId={settings?.upi_id ?? null} upiName={settings?.upi_name ?? null} busy={busy} onClose={() => setPaying(null)}
        onDone={(via, amount) => act(() => supabase.rpc("delivery_mark_delivered", { p_order: paying.id, p_paid_via: via, p_amount: amount })).then((ok) => ok && setPaying(null))} />}
      <Sheet open={!!failing} onClose={() => setFailing(null)} title={T.run.notDelivered}>
        <div className="grid gap-2">{T.run.reasons.map((r) => <Button key={r} variant="outline" size="lg" disabled={busy}
          onClick={() => failing && act(() => supabase.rpc("delivery_not_delivered", { p_order: failing.id, p_reason: r })).then((ok) => ok && setFailing(null))}>{r}</Button>)}</div>
      </Sheet>
    </div>
  );
}

function PaySheet({ o, upiId, upiName, busy, onClose, onDone }: { o: Order; upiId: string | null; upiName: string | null; busy: boolean; onClose: () => void; onDone: (via: PaidVia, amount: number | null) => void }) {
  const paid = o.payment_status === "paid";
  const [via, setVia] = useState<PaidVia>(paid ? "already_paid" : o.payment === "cod" ? "cash" : "upi");
  const [amount, setAmount] = useState(String(o.total));
  const opts: [PaidVia, string, typeof Banknote][] = [["cash", T.run.cash, Banknote], ["upi", T.run.upi, QrCode], ["already_paid", T.run.alreadyPaid, CheckCircle2]];
  return (
    <Sheet open onClose={onClose} title={`#${o.order_no} · ${inr(o.total)}`}>
      <div className="space-y-4">
        <p className="font-bold">{T.run.howPaid}</p>
        <div className="grid grid-cols-3 gap-2" role="radiogroup">
          {opts.map(([k, label, Icon]) => <button key={k} role="radio" aria-checked={via === k} onClick={() => setVia(k)}
            className={cn("flex flex-col items-center gap-1 rounded-2xl border-2 p-3 text-sm font-bold", via === k ? "border-brand bg-brand-50 text-brand" : "border-black/[0.08]")}><Icon size={22} />{label}</button>)}
        </div>
        {via === "upi" && upiId && <UpiPay compact upiId={upiId} name={upiName} amount={Number(amount) || Number(o.total)} note={`kadiveetta order ${o.order_no}`} />}
        {via !== "already_paid" && <label className="block"><span className="mb-1 block text-sm font-semibold">{T.run.amount}</span><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} /></label>}
        <Button variant="success" size="lg" className="h-14 w-full text-base" disabled={busy || (via !== "already_paid" && amount === "")} onClick={() => onDone(via, via === "already_paid" ? null : Number(amount))}>
          <CheckCircle2 size={20} />{T.run.delivered}</Button>
      </div>
    </Sheet>
  );
}
