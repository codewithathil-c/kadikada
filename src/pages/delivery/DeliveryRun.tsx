import { useState } from "react";
import { Banknote, CalendarClock, Check, CheckCircle2, Clock, MapPin, Navigation, Phone, QrCode, ReceiptText, Route, Truck, Wallet, WifiOff, X } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useShop } from "@/lib/shop";
import { fmtDateTime, inr, mapsHref, showPhone, telHref } from "@/lib/format";
import { dayName, slotWindow, ymdIST } from "@/lib/schedule";
import { Badge, Empty, ErrorBox, Input, Sheet, Skeleton, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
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

/** Rider home: greeting, daily stats, vertical route cards for each order, live tracking, and payment updates. */
export default function DeliveryRun() {
  const { session, profile } = useAuth();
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

  const firstName = profile?.name?.trim().split(" ")[0] || "Rider";

  if (loading) {
    return (
      <div className="space-y-4 md:mx-auto md:max-w-xl">
        <Skeleton className="h-14 w-56" />
        <div className="grid grid-cols-3 gap-2.5"><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-20 rounded-2xl" /></div>
        <Skeleton className="h-64 rounded-3xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }
  if (error || !data) return <ErrorBox message={error ?? ""} retry={reload} />;

  const { pickups, orders: allOrders, date: activeDate } = data;
  const dates = [...new Set(allOrders.map((o) => o.delivery_date))].sort();
  const orders = allOrders.filter((o) => o.delivery_date === activeDate);
  const toDeliver = orders.filter((o) => OUT.includes(o.status));
  const notYet = orders.filter((o) => READY_PHASE.includes(o.status));
  const activeOrders = [...toDeliver, ...notYet];
  const finished = orders.filter((o) => FINISHED.includes(o.status));
  const deliveredCount = orders.filter((o) => o.status === "delivered").length;
  const canStart = orders.some((o) => o.status === "picked_up");
  const cash = orders.reduce((s, o) => s + (o.status === "delivered" && !o.cash_settled ? Number(o.cash_collected ?? 0) : 0), 0);
  const upi = orders.reduce((s, o) => s + (o.status === "delivered" ? Number(o.upi_collected ?? 0) : 0), 0);
  const todayCollected = cash + upi;

  const greeting = (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">Hi, {firstName} 👋</h1>
        <p className="text-sm text-muted">
          {profile?.on_duty ? "You're online and ready to ride." : "You're offline — switch Online above to receive orders."}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-black/[0.06] bg-white p-3.5 text-center shadow-card">
          <p className="text-xs font-medium text-muted">Today</p>
          <p className="mt-1 text-base font-extrabold text-brand">{inr(todayCollected)}</p>
        </div>
        <div className="rounded-2xl border border-black/[0.06] bg-white p-3.5 text-center shadow-card">
          <p className="text-xs font-medium text-muted">Deliveries</p>
          <p className="mt-1 text-base font-extrabold text-brand">{deliveredCount}</p>
        </div>
        <div className="rounded-2xl border border-black/[0.06] bg-white p-3.5 text-center shadow-card">
          <p className="text-xs font-medium text-muted">Cash in hand</p>
          <p className="mt-1 text-base font-extrabold text-brand">{inr(cash)}</p>
        </div>
      </div>
    </div>
  );

  if (!allOrders.length) {
    return (
      <div className="space-y-5 md:mx-auto md:max-w-xl">
        {greeting}
        <Empty emoji="🛵" title={T.run.noRunTitle} hint={T.run.noRunHint} />
      </div>
    );
  }

  return (
    <div className="space-y-5 md:mx-auto md:max-w-xl">
      {greeting}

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
                  "rounded-full px-4 py-1.5 text-xs font-bold transition",
                  selected ? "bg-brand text-white shadow-sm" : "border border-black/[0.08] bg-white text-black/70 hover:bg-black/[0.03]",
                )}
              >
                {dayName(d, { today: T.today.today, tomorrow: T.today.tomorrow })} ({pendingCount > 0 ? `${pendingCount} active` : count})
              </button>
            );
          })}
        </div>
      )}

      {data.offline && <div className="flex items-center gap-2 rounded-2xl bg-amber-50 p-3 text-sm font-semibold text-amber-900"><WifiOff size={16} />{T.run.offline}</div>}

      {pickups.some((p) => !p.collected) && (
        <details className="rounded-3xl border border-black/[0.06] bg-white p-4 shadow-card">
          <summary className="flex cursor-pointer list-none items-center justify-between font-extrabold [&::-webkit-details-marker]:hidden">
            <span>{T.run.step1}</span>
            <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand">
              {pickups.filter((p) => !p.collected).length} pending
            </span>
          </summary>
          <div className="mt-3 space-y-3">
            {pickups.map((p) => (
              <div key={p.maker_id} className={cn("rounded-2xl border border-black/[0.06] p-3.5 space-y-2", p.collected && "opacity-60")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold">{p.maker_name}</p>
                    <p className="text-xs text-muted">{p.pickup_address ?? "—"}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand">{T.run.packs(p.packs)}</span>
                </div>
                <p className="text-xs text-ink/80">{(p.items ?? []).map((i) => `${i.qty}× ${i.name}`).join(", ")}</p>
                <div className="flex items-center gap-2">
                  {p.maker_phone && <a href={telHref(p.maker_phone)}><Button size="sm" variant="outline"><Phone size={14} />{T.run.call}</Button></a>}
                  {p.pickup_lat != null && p.pickup_lng != null && <a href={`https://www.google.com/maps/dir/?api=1&destination=${p.pickup_lat},${p.pickup_lng}`} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><Navigation size={14} />{T.run.map}</Button></a>}
                  <div className="flex-1" />
                  {p.collected ? (
                    <span className="flex items-center gap-1 text-xs font-bold text-leaf"><CheckCircle2 size={15} />{T.run.collected}</span>
                  ) : (
                    <Button size="sm" variant="success" disabled={busy || !p.all_ready} onClick={() => act(() => supabase.rpc("delivery_collect", { p_date: activeDate, p_maker: p.maker_id }))}>
                      {p.all_ready ? <><Check size={14} />{T.run.collect}</> : T.run.notReady}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </details>
      )}

      {canStart && (
        <Button size="lg" className="h-12 w-full rounded-full text-sm font-bold shadow-sm" disabled={busy} onClick={() => act(() => supabase.rpc("delivery_start_run", { p_date: activeDate }))}>
          <Truck size={18} />{T.run.start}
        </Button>
      )}

      <section className="space-y-4">
        {activeOrders.map((o) => {
          const due = o.payment_status !== "paid";
          const isReadyPhase = READY_PHASE.includes(o.status);
          const makers = [...new Set((o.order_items ?? []).map((i) => i.maker_name).filter(Boolean))].join(", ") || "Kitchen pickup";
          const itemsSummary = (o.order_items ?? []).map((i) => `${i.qty}× ${i.name}`).join(", ");
          const customerAddr = [o.house, o.street, o.landmark, o.area_name].filter(Boolean).join(", ");
          const pillLabel = isReadyPhase
            ? `NEW REQUEST · #${o.order_no}`
            : `${T.status[o.status].toUpperCase()} · #${o.order_no}`;
          const ringPct = isReadyPhase ? 25 : o.status === "picked_up" ? 60 : 85;

          return (
            <div key={o.id} className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-card space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                  <span className={cn(
                    "inline-block rounded-full px-3 py-1 text-[11px] font-extrabold tracking-wide",
                    isReadyPhase ? "bg-brand-50 text-brand" : "bg-blue-50 text-blue-700",
                  )}>
                    {pillLabel}
                  </span>
                  <p className="text-3xl font-extrabold tracking-tight text-ink">{inr(o.total)}</p>
                  <p className="text-xs text-muted">
                    <span className={cn("font-bold", due ? "text-amber-800" : "text-leaf")}>
                      {due ? `${T.run.toCollect} (${T.pay.method[o.payment]})` : T.run.paid}
                    </span>
                    {` · ${o.slot_name ?? ""} · ${slotWindow(o)}`}
                  </p>
                </div>
                <StatusRing pct={ringPct} onClick={() => setTracking(o)} />
              </div>

              <div className="relative pl-6 space-y-3.5">
                <span aria-hidden className="absolute left-[7px] top-3 bottom-3 border-l-2 border-dashed border-brand/35" />

                <div className="relative">
                  <span aria-hidden className="absolute -left-6 top-1 h-4 w-4 rounded-full border-[3px] border-brand bg-white" />
                  <p className="font-bold text-ink leading-snug">{makers}</p>
                  <p className="text-xs text-muted line-clamp-2">{itemsSummary}</p>
                </div>

                <div className="relative">
                  <span aria-hidden className="absolute -left-6 top-1 h-4 w-4 rounded-full bg-brand" />
                  <p className="font-bold text-ink leading-snug">{o.customer_name}</p>
                  <p className="text-xs text-muted">{customerAddr}</p>
                  {o.note && <p className="mt-1 rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs text-amber-950">“{o.note}”</p>}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <a href={telHref(o.customer_phone)}><Button size="sm" variant="outline" className="rounded-full"><Phone size={14} />{showPhone(o.customer_phone)}</Button></a>
                <a href={mapsHref(o)} target="_blank" rel="noreferrer"><Button size="sm" variant="outline" className="rounded-full"><MapPin size={14} />{T.run.map}</Button></a>
                <Button size="sm" variant="outline" className="rounded-full" onClick={() => setTracking(o)}><Route size={14} />{T.run.track}</Button>
              </div>

              {isReadyPhase && (
                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    aria-label={T.run.track}
                    onClick={() => setTracking(o)}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-black/10 bg-white text-ink/70 hover:bg-black/[0.03]"
                  >
                    <Route size={18} />
                  </button>
                  <Button className="h-12 flex-1 rounded-full text-sm font-bold" disabled={busy} onClick={() => markPickedUp(o)}>
                    Accept & pick up
                  </Button>
                </div>
              )}

              {o.status === "picked_up" && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label={T.run.notDelivered}
                      disabled={busy}
                      onClick={() => setFailing(o)}
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-black/10 bg-white text-red-700 hover:bg-red-50"
                    >
                      <X size={18} />
                    </button>
                    <Button className="h-12 flex-1 rounded-full text-sm font-bold" disabled={busy} onClick={() => markOutForDelivery(o)}>
                      <Truck size={17} />{T.run.outForDelivery}
                    </Button>
                  </div>
                  <Button variant="success" className="h-11 w-full rounded-full text-sm font-bold" disabled={busy} onClick={() => setPaying({ order: o, mode: "deliver" })}>
                    <CheckCircle2 size={17} />{T.run.delivered}
                  </Button>
                </div>
              )}

              {o.status === "out_for_delivery" && (
                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    aria-label={T.run.notDelivered}
                    disabled={busy}
                    onClick={() => setFailing(o)}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-black/10 bg-white text-red-700 hover:bg-red-50"
                  >
                    <X size={18} />
                  </button>
                  <Button variant="success" className="h-12 flex-1 rounded-full text-sm font-bold" disabled={busy} onClick={() => setPaying({ order: o, mode: "deliver" })}>
                    <CheckCircle2 size={17} />{T.run.delivered}
                  </Button>
                </div>
              )}
            </div>
          );
        })}
        {!activeOrders.length && <Empty emoji="🎉" title={T.run.allDone} />}
      </section>

      {finished.length > 0 && (
        <details open={!activeOrders.length} className="group rounded-3xl border border-black/[0.06] bg-white shadow-card">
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
                  <Button size="sm" variant="outline" className="rounded-full" onClick={() => setTracking(o)}><Route size={14} />{T.run.track}</Button>
                  {o.status === "delivered" && !o.cash_settled && (
                    <Button size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={() => setPaying({ order: o, mode: "edit" })}>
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

function StatusRing({ pct, onClick }: { pct: number; onClick: () => void }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  const dash = c - (pct / 100) * c;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={T.run.track}
      className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full hover:bg-black/[0.03]"
    >
      <svg className="h-12 w-12 -rotate-90" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r={r} fill="none" stroke="currentColor" strokeWidth="3" className="text-black/10" />
        <circle cx="22" cy="22" r={r} fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray={c} strokeDashoffset={dash} strokeLinecap="round" className="text-brand" />
      </svg>
      <Clock size={16} className="absolute text-brand" />
    </button>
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
        <Button variant="success" size="lg" className="h-14 w-full rounded-full text-base" disabled={busy || (needsAmount && amount === "")} onClick={() => onDone(via, needsAmount ? Number(amount) : null)}>
          <CheckCircle2 size={20} />{mode === "edit" ? T.run.updatePayment : T.run.delivered}
        </Button>
      </div>
    </Sheet>
  );
}
