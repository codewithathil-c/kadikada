import { useState } from "react";
import { Banknote, CalendarClock, Check, CheckCircle2, MapPin, Navigation, Phone, QrCode, ReceiptText, Route, Smartphone, Truck, Wallet, WifiOff, XCircle } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useShop } from "@/lib/shop";
import { fmtDateTime, inr, mapsHref, showPhone, telHref } from "@/lib/format";
import { dayName, slotWindow, ymdIST } from "@/lib/schedule";
import { Badge, Empty, ErrorBox, Input, Sheet, Skeleton, Stat, Switch, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { UpiPay } from "@/components/UpiPay";
import { StatusBadge } from "@/components/StatusBadge";
import { OrderProgress } from "@/components/OrderProgress";
import { OrderTimeline } from "@/components/OrderTimeline";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Order, OrderEvent, OrderStatus, PaidVia } from "@/lib/types";

interface Pickup { maker_id: string; maker_name: string | null; maker_phone: string | null; pickup_address: string | null; pickup_lat: number | null; pickup_lng: number | null;
  items: { name: string; qty: number }[] | null; packs: number; all_ready: boolean; collected: boolean }
interface Run { pickups: Pickup[]; orders: Order[]; date: string; offline?: boolean }
const CACHE = "kadiveetta.run";
const ACTIVE = ["placed", "confirmed", "cooking", "ready", "picked_up", "out_for_delivery"];
const READY_PHASE = ["placed", "confirmed", "cooking", "ready"];
const OUT = ["picked_up", "out_for_delivery"];
const FINISHED = ["delivered", "not_delivered"];

const isMissingFn = (e: unknown) => {
  const msg = String((e as { message?: string })?.message ?? e ?? "").toLowerCase();
  return msg.includes("could not find the function") || msg.includes("pgrst202");
};

function pickDefaultDate(orders: Order[], today: string): string {
  if (orders.some((o) => o.delivery_date === today)) return today;
  const active = orders.find((o) => ACTIVE.includes(o.status));
  if (active) return active.delivery_date;
  if (orders.length) return orders[orders.length - 1].delivery_date;
  return today;
}

/** The delivery boy's day: collect from kitchens, track each order's progress, update delivery & payment status. Works from the last saved copy when offline. */
export default function DeliveryRun() {
  const { session, profile, refresh } = useAuth();
  const { settings } = useShop();
  const today = ymdIST();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const { run, busy } = useAction();
  const [paying, setPaying] = useState<{ order: Order; mode: "deliver" | "edit" } | null>(null);
  const [failing, setFailing] = useState<Order | null>(null);
  const [tracking, setTracking] = useState<Order | null>(null);

  const { data, loading, error, reload } = useData<Run>(async () => {
    try {
      const allOrders = unwrap(
        await supabase
          .from("orders")
          .select("*, order_items(*)")
          .eq("delivery_boy_id", session!.user.id)
          .gte("delivery_date", ymdIST(-7))
          .in("status", [...ACTIVE, ...FINISHED])
          .order("delivery_date")
          .order("slot_start")
          .order("area_name")
          .order("order_no"),
      ) as Order[];

      const activeDate = selectedDate && (selectedDate === today || allOrders.some((o) => o.delivery_date === selectedDate))
        ? selectedDate
        : pickDefaultDate(allOrders, today);

      const p = await supabase.rpc("delivery_pickups", { p_date: activeDate });
      const pickups = (p.error ? [] : unwrap(p)) as Pickup[];
      const r = { pickups, orders: allOrders, date: activeDate };
      try { localStorage.setItem(CACHE, JSON.stringify(r)); } catch { /* full */ }
      return r;
    } catch (e) {
      try {
        const c = JSON.parse(localStorage.getItem(CACHE) || "null");
        if (c?.orders) return { pickups: c.pickups ?? [], orders: c.orders, date: c.date ?? today, offline: true };
      } catch { /* ignore */ }
      throw e;
    }
  }, [session?.user.id, selectedDate, today], ["orders", "order_items"]);

  const act = (fn: () => PromiseLike<{ error: unknown }>, okMsg?: string) =>
    run(async () => { const r = await fn(); if (r.error) throw r.error; await reload(); }, okMsg);

  const markPickedUp = (o: Order) => run(async () => {
    const res = await supabase.rpc("delivery_mark_picked_up", { p_order: o.id });
    if (res.error) {
      if (!isMissingFn(res.error)) throw res.error;
      const makers = [...new Set((o.order_items ?? []).filter((i) => !i.collected).map((i) => i.maker_id))];
      for (const m of makers) {
        const c = await supabase.rpc("delivery_collect", { p_date: o.delivery_date, p_maker: m });
        if (c.error) throw c.error;
      }
    }
    await reload();
  });

  const markOutForDelivery = (o: Order) => run(async () => {
    const res = await supabase.rpc("delivery_start_order", { p_order: o.id });
    if (res.error) {
      if (!isMissingFn(res.error)) throw res.error;
      const s = await supabase.rpc("delivery_start_run", { p_date: o.delivery_date });
      if (s.error) throw s.error;
    }
    await reload();
  });

  const completeDelivery = (o: Order, via: PaidVia, amount: number | null) => run(async () => {
    if (READY_PHASE.includes(o.status)) {
      const pu = await supabase.rpc("delivery_mark_picked_up", { p_order: o.id });
      if (pu.error) {
        if (!isMissingFn(pu.error)) throw pu.error;
        const makers = [...new Set((o.order_items ?? []).filter((i) => !i.collected).map((i) => i.maker_id))];
        for (const m of makers) {
          const c = await supabase.rpc("delivery_collect", { p_date: o.delivery_date, p_maker: m });
          if (c.error) throw c.error;
        }
      }
    }
    const d = await supabase.rpc("delivery_mark_delivered", { p_order: o.id, p_paid_via: via, p_amount: amount });
    if (d.error) throw d.error;
    await reload();
  });

  const firstName = profile?.name?.trim().split(/\s+/)[0] || "Rider";
  const dutyPill = (
    <div className={cn("inline-flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition",
      profile?.on_duty ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-black/10 bg-white text-muted")}>
      <span className={cn("h-2 w-2 rounded-full", profile?.on_duty ? "bg-emerald-600" : "bg-black/30")} />
      <span>{profile?.on_duty ? T.delivery.onDuty : T.delivery.offDuty}</span>
      <Switch tone="leaf" checked={!!profile?.on_duty} onChange={(v) => run(async () => { const { error } = await supabase.from("profiles").update({ on_duty: v }).eq("id", session!.user.id); if (error) throw error; await refresh(); })} />
    </div>
  );

  if (loading) return <div className="space-y-3"><Skeleton className="h-16" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div>;
  if (error || !data) return <ErrorBox message={error ?? ""} retry={reload} />;

  const { pickups, orders: allOrders, date: activeDate } = data;
  const dates = [...new Set(allOrders.map((o) => o.delivery_date))].sort();
  const orders = allOrders.filter((o) => o.delivery_date === activeDate);
  const toDeliver = orders.filter((o) => OUT.includes(o.status));
  const notYet = orders.filter((o) => READY_PHASE.includes(o.status));
  const activeOrders = [...toDeliver, ...notYet];
  const finished = orders.filter((o) => FINISHED.includes(o.status));
  const cash = orders.reduce((s, o) => s + (o.status === "delivered" && !o.cash_settled ? Number(o.cash_collected ?? 0) : 0), 0);
  const upi = orders.reduce((s, o) => s + (o.status === "delivered" ? Number(o.upi_collected ?? 0) : 0), 0);
  const todayEarned = cash + upi;

  const headerBlock = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Hi, {firstName} 👋</h1>
          <p className="text-sm text-muted">{profile?.on_duty ? "You're online and ready to ride." : T.delivery.dutyHint}</p>
        </div>
        {dutyPill}
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <Card className="p-3 text-center">
          <p className="text-[11px] font-semibold text-muted">{T.common.today}</p>
          <p className="mt-0.5 text-lg font-extrabold text-brand">{inr(todayEarned)}</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-[11px] font-semibold text-muted">{T.delivery.deliveries}</p>
          <p className="mt-0.5 text-lg font-extrabold text-brand">{finished.length}</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-[11px] font-semibold text-muted">{T.run.cashInHand}</p>
          <p className="mt-0.5 text-lg font-extrabold text-ink">{inr(cash)}</p>
        </Card>
      </div>
    </div>
  );

  if (!allOrders.length) {
    return (
      <div className="space-y-5 md:mx-auto md:max-w-2xl">
        {headerBlock}
        <Card className="flex flex-col items-center justify-center rounded-3xl px-6 py-14 text-center">
          <div className="flex h-28 w-28 items-center justify-center rounded-full bg-brand-50">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand text-2xl text-white shadow-soft">🛵</div>
          </div>
          <p className="mt-5 text-base font-extrabold">{T.run.noRunTitle}</p>
          <p className="mt-1 text-sm text-muted">{T.run.noRunHint}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 md:mx-auto md:max-w-2xl">
      {headerBlock}

      {dates.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist">
          {dates.map((d) => {
            const count = allOrders.filter((o) => o.delivery_date === d).length;
            const pendingCount = allOrders.filter((o) => o.delivery_date === d && ACTIVE.includes(o.status)).length;
            const selected = d === activeDate;
            return (
              <button
                key={d}
                role="tab"
                aria-selected={selected}
                onClick={() => setSelectedDate(d)}
                className={cn(
                  "rounded-xl px-3.5 py-2 text-sm font-bold transition",
                  selected ? "bg-brand text-white shadow-sm" : "bg-white text-black/70 border border-black/[0.08] hover:bg-black/[0.03]",
                )}
              >
                {dayName(d, { today: T.today.today, tomorrow: T.today.tomorrow })} ({pendingCount > 0 ? `${pendingCount} active` : count})
              </button>
            );
          })}
        </div>
      )}

      {data.offline && <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900"><WifiOff size={16} />{T.run.offline}</div>}

      {pickups.length > 0 && pickups.some((p) => !p.collected) && (
        <section className="space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-muted">{T.run.step1}</h2>
          {pickups.filter((p) => !p.collected).map((p) => (
            <Card key={p.maker_id} className="space-y-2.5 rounded-3xl p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><p className="font-extrabold">{p.maker_name}</p><p className="text-sm text-muted">{p.pickup_address ?? "—"}</p></div>
                <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand">{T.run.packs(p.packs)}</span>
              </div>
              <p className="text-sm">{(p.items ?? []).map((i) => `${i.qty}× ${i.name}`).join(", ")}</p>
              <div className="flex gap-2">
                {p.maker_phone && <a href={telHref(p.maker_phone)}><Button size="sm" variant="outline"><Phone size={15} />{T.run.call}</Button></a>}
                {p.pickup_lat != null && p.pickup_lng != null && <a href={`https://www.google.com/maps/dir/?api=1&destination=${p.pickup_lat},${p.pickup_lng}`} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><Navigation size={15} />{T.run.map}</Button></a>}
                <div className="flex-1" />
                <Button size="sm" variant="success" disabled={busy || !p.all_ready} onClick={() => act(() => supabase.rpc("delivery_collect", { p_date: activeDate, p_maker: p.maker_id }))}>
                  {p.all_ready ? <><Check size={16} />{T.run.collect}</> : T.run.notReady}
                </Button>
              </div>
            </Card>
          ))}
        </section>
      )}

      <section className="space-y-4">
        {activeOrders.map((o) => {
          const due = o.payment_status !== "paid";
          const isReadyPhase = READY_PHASE.includes(o.status);
          const stepIdx = isReadyPhase ? 1 : o.status === "picked_up" ? 2 : 3; // 1=Assigned, 2=Picked up, 3=Out for delivery
          const scooterLeft = stepIdx === 1 ? "12%" : stepIdx === 2 ? "46%" : "74%";
          const stepHeading = stepIdx === 1 ? "Head to the kitchen" : stepIdx === 2 ? "Order picked up — ready to deliver" : "On the way to the customer";
          const pickup = pickups[0];
          const steps = ["Assigned", "Picked up", "On the way", "Delivered"];

          return (
            <Card key={o.id} className="space-y-4 rounded-3xl p-5 shadow-soft">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-brand">Current order #{o.order_no}</p>
                  <h2 className="mt-0.5 text-lg font-extrabold leading-tight">{stepHeading}</h2>
                  <p className="mt-0.5 text-xs text-muted">{o.slot_name} · {slotWindow(o)}</p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-medium text-muted">Order total</p>
                  <p className="text-lg font-extrabold text-brand">{inr(o.total)}</p>
                </div>
              </div>

              {/* Visual scooter route strip */}
              <div className="relative flex items-center justify-between rounded-2xl bg-brand-50/70 px-6 py-5">
                <div className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm shadow-sm">🏪</div>
                <div className="relative mx-2 h-0.5 flex-1 border-t-2 border-dashed border-brand/35">
                  <div className="h-0.5 bg-brand transition-all duration-500" style={{ width: scooterLeft }} />
                  <span className="absolute -top-5 -translate-x-1/2 text-2xl transition-all duration-500" style={{ left: scooterLeft }}>🛵</span>
                </div>
                <div className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-brand text-white shadow-sm"><MapPin size={15} /></div>
              </div>

              {/* 4-step progress */}
              <div className="grid grid-cols-4 gap-1 text-center">
                {steps.map((label, idx) => {
                  const num = idx + 1;
                  const done = num < stepIdx;
                  const cur = num === stepIdx;
                  return (
                    <div key={label} className="flex flex-col items-center gap-1">
                      <span className={cn(
                        "flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold",
                        done ? "bg-emerald-600 text-white" : cur ? "bg-brand text-white ring-4 ring-brand/20" : "bg-black/[0.07] text-muted",
                      )}>
                        {done ? <Check size={13} strokeWidth={3} /> : num}
                      </span>
                      <span className={cn("text-[11px] font-semibold", cur ? "text-ink" : "text-muted")}>{label}</span>
                    </div>
                  );
                })}
              </div>

              {/* Pickup + Dropoff cards */}
              <div className="space-y-2">
                {pickup && (
                  <div className={cn("flex items-center gap-3 rounded-2xl border p-3", stepIdx === 1 ? "border-brand/40 bg-brand-50/30" : "border-black/[0.07]")}>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand">🏪</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Pick up</p>
                      <p className="truncate text-sm font-bold">{pickup.maker_name}</p>
                      <p className="truncate text-xs text-muted">{pickup.pickup_address ?? "Kitchen"}</p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      {pickup.maker_phone && <a href={telHref(pickup.maker_phone)} className="flex h-9 w-9 items-center justify-center rounded-full bg-black/[0.05] text-ink hover:bg-black/10"><Phone size={15} /></a>}
                      {pickup.pickup_lat != null && pickup.pickup_lng != null && (
                        <a href={`https://www.google.com/maps/dir/?api=1&destination=${pickup.pickup_lat},${pickup.pickup_lng}`} target="_blank" rel="noreferrer" className="flex h-9 w-9 items-center justify-center rounded-full bg-black/[0.05] text-ink hover:bg-black/10"><Navigation size={15} /></a>
                      )}
                    </div>
                  </div>
                )}

                <div className={cn("flex items-center gap-3 rounded-2xl border p-3", stepIdx >= 2 ? "border-brand/40 bg-brand-50/30" : "border-black/[0.07]")}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-white"><MapPin size={16} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Drop off</p>
                    <p className="truncate text-sm font-bold">{o.customer_name}</p>
                    <p className="truncate text-xs text-muted">{[o.house, o.street, o.landmark, o.area_name].filter(Boolean).join(", ")}</p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <a href={telHref(o.customer_phone)} className="flex h-9 w-9 items-center justify-center rounded-full bg-black/[0.05] text-ink hover:bg-black/10"><Phone size={15} /></a>
                    <a href={mapsHref(o)} target="_blank" rel="noreferrer" className="flex h-9 w-9 items-center justify-center rounded-full bg-black/[0.05] text-ink hover:bg-black/10"><Navigation size={15} /></a>
                  </div>
                </div>
              </div>

              {/* Order items + Payment status */}
              <div className="space-y-2 rounded-2xl bg-black/[0.03] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Order items</p>
                <p className="text-sm font-semibold">
                  {o.order_items?.map((i) => `${i.qty}× ${i.name}`).join(", ")}
                  {o.note && <span className="mt-1 block text-xs font-normal text-muted">“{o.note}”</span>}
                </p>
                <div className={cn("flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold",
                  due ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-800")}>
                  {due ? <><Banknote size={15} />Collect {T.pay.method[o.payment]}: {inr(o.total)}</> : <><CheckCircle2 size={15} />Paid online — nothing to collect</>}
                </div>
              </div>

              {/* Action buttons */}
              <div className="space-y-2">
                {isReadyPhase && (
                  <Button size="lg" className="h-12 w-full rounded-2xl text-base" disabled={busy} onClick={() => markPickedUp(o)}>
                    {T.run.markPickedUp}
                  </Button>
                )}
                {o.status === "picked_up" && (
                  <Button size="lg" className="h-12 w-full rounded-2xl text-base" disabled={busy} onClick={() => markOutForDelivery(o)}>
                    <Truck size={18} />{T.run.outForDelivery}
                  </Button>
                )}
                {o.status === "out_for_delivery" && (
                  <div className="grid grid-cols-[1fr_2fr] gap-2">
                    <Button size="lg" variant="outline" className="h-12 rounded-2xl border-red-300 text-red-700" disabled={busy} onClick={() => setFailing(o)}>
                      <XCircle size={17} />{T.run.notDelivered}
                    </Button>
                    <Button size="lg" className="h-12 rounded-2xl text-base" disabled={busy} onClick={() => setPaying({ order: o, mode: "deliver" })}>
                      <CheckCircle2 size={18} />{T.run.delivered}
                    </Button>
                  </div>
                )}
                <button type="button" onClick={() => setTracking(o)} className="w-full text-center text-xs font-semibold text-muted hover:text-ink">
                  <Route size={13} className="mr-1 inline" />{T.run.track}
                </button>
              </div>
            </Card>
          );
        })}
        {!activeOrders.length && (
          <Card className="flex flex-col items-center justify-center rounded-3xl px-6 py-12 text-center">
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-brand-50">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand text-xl text-white shadow-soft">🎉</div>
            </div>
            <p className="mt-4 text-base font-extrabold">{T.run.allDone}</p>
          </Card>
        )}
      </section>

      {finished.length > 0 && (
        <details open={!activeOrders.length} className="group rounded-2xl border border-black/[0.06] bg-white shadow-card">
          <summary className="flex cursor-pointer list-none items-center justify-between p-4 font-extrabold [&::-webkit-details-marker]:hidden">
            {T.run.finished}<span className="text-sm text-muted">{finished.length}</span>
          </summary>
          <ul className="divide-y divide-black/[0.06] px-4 pb-3 text-sm">
            {finished.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold">#{o.order_no} · {o.customer_name}</span>
                    <StatusBadge s={o.status} />
                  </div>
                  <p className="text-xs text-muted">
                    {o.status === "delivered"
                      ? `${inr(o.total)} · ${o.paid_via ? T.pay.paidVia[o.paid_via] : T.orders.payStatus[o.payment_status]}${o.cash_settled ? ` (${T.run.settledBadge})` : ""}`
                      : o.not_delivered_reason ?? T.status.not_delivered}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => setTracking(o)}><Route size={14} />{T.run.track}</Button>
                  {o.status === "delivered" && !o.cash_settled && (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => setPaying({ order: o, mode: "edit" })}>
                      <Wallet size={14} />{T.run.updatePayment}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}

      {paying && (
        <PaySheet
          o={paying.order}
          mode={paying.mode}
          upiId={settings?.upi_id ?? null}
          upiName={settings?.upi_name ?? null}
          busy={busy}
          onClose={() => setPaying(null)}
          onDone={(via, amount) => {
            const target = paying.order;
            const fn = paying.mode === "edit"
              ? () => act(() => supabase.rpc("delivery_update_payment", { p_order: target.id, p_paid_via: via, p_amount: amount }), T.run.paymentUpdated)
              : () => completeDelivery(target, via, amount);
            fn().then((ok) => ok && setPaying(null));
          }}
        />
      )}

      <Sheet open={!!failing} onClose={() => setFailing(null)} title={T.run.notDelivered}>
        <div className="grid gap-2">{T.run.reasons.map((r) => <Button key={r} variant="outline" size="lg" disabled={busy}
          onClick={() => failing && act(() => supabase.rpc("delivery_not_delivered", { p_order: failing.id, p_reason: r })).then((ok) => ok && setFailing(null))}>{r}</Button>)}</div>
      </Sheet>

      {tracking && <TrackSheet o={tracking} onClose={() => setTracking(null)} />}
    </div>
  );
}

const TRACK_STAGES = [
  { key: "ready", label: T.orders.step.ready },
  { key: "picked_up", label: T.orders.step.picked_up },
  { key: "out_for_delivery", label: T.orders.step.out_for_delivery },
  { key: "delivered", label: T.orders.step.delivered },
] as const;

function MiniTrack({ status }: { status: OrderStatus }) {
  const effective = READY_PHASE.includes(status) ? "ready" : status;
  const idx = TRACK_STAGES.findIndex((s) => s.key === effective);
  if (idx < 0) return null;
  return (
    <div className="grid grid-cols-4 gap-1.5 pt-0.5">
      {TRACK_STAGES.map((s, i) => (
        <div key={s.key} className="space-y-1">
          <div className={cn("h-1.5 rounded-full", i <= idx ? "bg-brand" : "bg-black/10")} />
          <p className={cn("text-[10px] font-bold leading-tight", i <= idx ? "text-brand" : "text-muted")}>{s.label}</p>
        </div>
      ))}
    </div>
  );
}

function TrackSheet({ o, onClose }: { o: Order; onClose: () => void }) {
  const { data: events, loading } = useData(
    async () => unwrap(await supabase.from("order_events").select("*").eq("order_id", o.id).order("id")) as OrderEvent[],
    [o.id],
    ["order_events"],
  );
  return (
    <Sheet open onClose={onClose} title={`#${o.order_no} · ${T.run.timeline}`}>
      <div className="space-y-4">
        <div className="rounded-2xl bg-gradient-to-br from-brand to-brand/90 p-4 text-white">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-sm font-bold">{o.customer_name}</span>
            <Badge tone={o.status === "delivered" ? "green" : "blue"}>{T.status[o.status]}</Badge>
          </div>
          <OrderProgress status={o.status} assigned />
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-black/[0.04] p-3 text-xs">
          <div className="flex items-center gap-2"><CalendarClock size={14} className="text-muted" /><span>{dayName(o.delivery_date, { today: T.today.today, tomorrow: T.today.tomorrow })} · {slotWindow(o)}</span></div>
          <div className="flex items-center justify-end gap-2 font-bold"><span>{inr(o.total)}</span><span>·</span><span>{o.paid_via ? T.pay.paidVia[o.paid_via] : T.orders.payStatus[o.payment_status]}</span></div>
          {o.delivered_at && <p className="col-span-2 text-muted">{T.status.delivered}: {fmtDateTime(o.delivered_at)}</p>}
        </div>

        <div>
          <p className="mb-2 text-sm font-extrabold">{T.orders.timeline}</p>
          {loading ? <Skeleton className="h-32" /> : events?.length ? <OrderTimeline events={events} /> : <p className="text-sm text-muted">{T.common.loading}</p>}
        </div>
      </div>
    </Sheet>
  );
}

function PaySheet({ o, mode, upiId, upiName, busy, onClose, onDone }: {
  o: Order; mode: "deliver" | "edit"; upiId: string | null; upiName: string | null; busy: boolean; onClose: () => void; onDone: (via: PaidVia, amount: number | null) => void;
}) {
  const paid = o.payment_status === "paid";
  const initialVia: PaidVia = o.paid_via ?? (paid ? "already_paid" : o.payment === "cod" ? "cash" : "upi");
  const [via, setVia] = useState<PaidVia>(initialVia);
  const initialAmt = o.paid_via === "cash" && o.cash_collected != null
    ? String(o.cash_collected)
    : o.paid_via === "upi" && o.upi_collected != null
      ? String(o.upi_collected)
      : String(o.total);
  const [amount, setAmount] = useState(initialAmt);
  const opts: [PaidVia, string, typeof Banknote][] = [
    ["cash", T.run.cash, Banknote],
    ["upi", T.run.upi, QrCode],
    ["already_paid", T.run.alreadyPaid, CheckCircle2],
    ["monthly_bill", T.run.monthly, ReceiptText],
  ];
  const needsAmount = via === "cash" || via === "upi";
  return (
    <Sheet open onClose={onClose} title={`#${o.order_no} · ${inr(o.total)}`}>
      <div className="space-y-4">
        <p className="font-bold">{T.run.howPaid}</p>
        <div className="grid grid-cols-2 gap-2" role="radiogroup">
          {opts.map(([k, label, Icon]) => (
            <button key={k} role="radio" aria-checked={via === k} onClick={() => setVia(k)}
              className={cn("flex items-center justify-center gap-2 rounded-2xl border-2 p-3 text-sm font-bold", via === k ? "border-brand bg-brand-50 text-brand" : "border-black/[0.08]")}>
              <Icon size={20} />{label}
            </button>
          ))}
        </div>
        {via === "upi" && upiId && <UpiPay compact upiId={upiId} name={upiName} amount={Number(amount) || Number(o.total)} note={`kadiveetta order ${o.order_no}`} />}
        {needsAmount && <label className="block"><span className="mb-1 block text-sm font-semibold">{T.run.amount}</span><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} /></label>}
        <Button variant="success" size="lg" className="h-14 w-full text-base" disabled={busy || (needsAmount && amount === "")} onClick={() => onDone(via, needsAmount ? Number(amount) : null)}>
          <CheckCircle2 size={20} />{mode === "edit" ? T.run.updatePayment : T.run.delivered}
        </Button>
      </div>
    </Sheet>
  );
}
