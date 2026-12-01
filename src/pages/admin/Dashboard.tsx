import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, BarChart3, Banknote, Bike, ClipboardList, PackageCheck, PhoneCall, Store, Timer } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { useShop } from "@/lib/shop";
import { inr, shortDay } from "@/lib/format";
import { dayName, slotWindow, t12, ymdIST } from "@/lib/schedule";
import { Alert, Avatar, Empty, ErrorBox, Sheet, Skeleton, Stat, SectionCard, Switch, Tabs, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { AdminOrderCard } from "@/components/AdminOrderCard";
import { MiniBars } from "@/components/MiniBars";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Order, OrderStatus, Slot } from "@/lib/types";

type Row = Order & { boy: { name: string } | null };
type Stage = "new" | "kitchen" | "delivery" | "done";
const stageOf = (s: OrderStatus): Stage => s === "placed" ? "new" : s === "confirmed" || s === "cooking" ? "kitchen" : s === "ready" || s === "picked_up" || s === "out_for_delivery" ? "delivery" : "done";
const DEAD: OrderStatus[] = ["rejected", "cancelled", "refunded"];

export default function Dashboard() {
  useTick(30000);
  const { settings, slots, reload: reloadShop } = useShop();
  const [day, setDay] = useState<0 | 1>(0);
  const date = ymdIST(day);
  const [tab, setTab] = useState<"all" | Stage | null>(null);
  const [assign, setAssign] = useState<Slot | null>(null);
  const { run, busy } = useAction();
  useEffect(() => { supabase.rpc("run_due_cutoffs").then(() => {}, () => {}); }, []);   // catch up if the scheduled job is not installed

  const { data, loading, error, reload } = useData(async () => {
    const orders = unwrap(await supabase.from("orders").select("*, order_items(*), boy:profiles!delivery_boy_id(name)").eq("delivery_date", date).order("slot_start").order("order_no", { ascending: false })) as Row[];
    const weekRows = unwrap(await supabase.from("orders").select("total,status,delivery_date").gte("delivery_date", ymdIST(-6)).lte("delivery_date", ymdIST())) as { total: number; status: OrderStatus; delivery_date: string }[];
    const pending = unwrap(await supabase.from("food_items").select("id").eq("approval", "pending")) as { id: string }[];
    const roles = unwrap(await supabase.from("user_roles").select("user_id").eq("role", "delivery")) as { user_id: string }[];
    const boys = roles.length ? (unwrap(await supabase.from("profiles").select("id,name,on_duty,blocked").in("id", roles.map((r) => r.user_id))) as { id: string; name: string; on_duty: boolean; blocked: boolean }[]).filter((b) => !b.blocked) : [];
    return { orders, weekRows, pending: pending.length, boys };
  }, [date], ["orders", "order_items", "food_items"]);

  if (loading) return <div className="space-y-4"><Skeleton className="h-10 w-48" /><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-64" /></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const { orders, weekRows, pending, boys } = data!;
  const live = orders.filter((o) => !DEAD.includes(o.status));
  const booked = live.reduce((a, o) => a + Number(o.total), 0);
  const cols: { key: Stage; title: string; tone: string }[] = [
    { key: "new", title: T.admin.colNew, tone: "bg-amber-500" }, { key: "kitchen", title: T.admin.colKitchen, tone: "bg-orange-500" },
    { key: "delivery", title: T.admin.colDelivery, tone: "bg-indigo-500" }, { key: "done", title: T.admin.colDone, tone: "bg-green-700" },
  ];
  const by = (k: Stage) => orders.filter((o) => stageOf(o.status) === k);
  const failed = orders.filter((o) => o.status === "not_delivered");
  const unassigned = live.filter((o) => !o.delivery_boy_id && ["placed", "confirmed", "cooking", "ready"].includes(o.status));
  const active = tab ?? "all";
  const days = Array.from({ length: 7 }, (_, i) => ymdIST(i - 6));
  const week = days.map((d) => ({ label: shortDay(d), value: weekRows.filter((r) => !DEAD.includes(r.status) && r.delivery_date === d).reduce((a, r) => a + Number(r.total), 0) }));
  const usedSlots = slots.filter((s) => s.active || orders.some((o) => o.slot_id === s.id));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-extrabold tracking-tight">{dayName(date, { today: T.today.today, tomorrow: T.today.tomorrow })}</h1>
          <div className="flex rounded-xl bg-black/5 p-1" role="tablist">
            {([0, 1] as const).map((d) => <button key={d} role="tab" aria-selected={day === d} onClick={() => setDay(d)} className={cn("rounded-lg px-3 py-1 text-sm font-bold", day === d ? "bg-white text-brand shadow-sm" : "text-muted")}>{d ? T.today.tomorrow : T.today.today}</button>)}
          </div>
        </div>
        <div className={cn("flex items-center gap-3 rounded-2xl border px-4 py-2.5", settings?.is_open ? "border-green-200 bg-leaf-50" : "border-black/10 bg-white")}>
          <div><p className="text-sm font-bold">{settings?.is_open ? T.admin.openNow : T.admin.closedNow}</p><p className="text-xs text-muted">{T.admin.tapToChange}</p></div>
          <Switch tone="leaf" checked={!!settings?.is_open} onChange={(v) => run(async () => { const { error } = await supabase.from("shop_settings").update({ is_open: v }).eq("id", 1); if (error) throw error; reloadShop(); })} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Banknote} tone="green" label={T.report.booked} value={inr(booked)} hint={`${orders.filter((o) => o.status === "delivered").length} ${T.status.delivered.toLowerCase()}`} />
        <Stat icon={ClipboardList} label={T.admin.ordersToday} value={live.length} hint={`${by("new").length} ${T.status.placed.toLowerCase()}`} />
        <Stat icon={AlertCircle} tone={failed.length || unassigned.length ? "red" : "blue"} alert={failed.length > 0} label={T.admin.needsAction}
          value={failed.length + (unassigned.length ? 1 : 0)} hint={failed.length ? `${failed.length} ${T.status.not_delivered.toLowerCase()}` : unassigned.length ? `${unassigned.length} ${T.admin.unassigned.toLowerCase()}` : T.admin.allReviewed} />
        <Link to="/admin/items" className="contents"><Stat icon={PackageCheck} tone={pending ? "amber" : "blue"} label={T.admin.waitingApproval} value={pending} /></Link>
      </div>

      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <SectionCard title={T.settings.slots} icon={Timer}>
          <div className="divide-y divide-black/[0.06]">
            {usedSlots.map((s) => {
              const so = live.filter((o) => o.slot_id === s.id), un = so.filter((o) => !o.delivery_boy_id).length;
              const boyNames = [...new Set(so.map((o) => o.boy?.name).filter(Boolean))].join(", ");
              return (
                <div key={s.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1"><p className="font-bold">{s.name} <span className="font-normal text-muted">· {slotWindow(s)}</span></p>
                    <p className="text-xs text-muted">{T.settings.cutoff} {t12(s.cutoff_time)} · {T.today.orders(so.length)}{boyNames && ` · 🛵 ${boyNames}`}</p></div>
                  <Button size="sm" variant={un ? "default" : "outline"} disabled={!so.length} onClick={() => setAssign(s)}><Bike size={15} />{un ? `${T.ops.assignRun} (${un})` : T.admin.reassign}</Button>
                </div>
              );
            })}
          </div>
        </SectionCard>
        <div className="grid grid-cols-3 gap-2 md:w-48 md:grid-cols-1">
          <Link to="/admin/new-order"><Button variant="soft" className="h-full w-full flex-col py-3 md:flex-row"><PhoneCall size={18} />{T.nav.newOrder}</Button></Link>
          <Link to={`/admin/report?d=${date}`}><Button variant="soft" className="h-full w-full flex-col py-3 md:flex-row"><BarChart3 size={18} />{T.nav.report}</Button></Link>
          <Button variant="outline" className="h-full flex-col py-3 md:flex-row" disabled={busy} onClick={() => run(async () => { const n = unwrap(await supabase.rpc("run_due_cutoffs")) as number; await reload(); return n; }, T.common.saved)}><Timer size={18} />{T.ops.runCutoff}</Button>
        </div>
      </div>

      {orders.length === 0 ? <Empty emoji="🧺" title={T.admin.noOrdersToday} hint={T.admin.noOrdersHint} /> : (
        <>
          <div className="md:hidden">
            <Tabs value={active} onChange={setTab} items={[{ key: "all" as const, label: T.common.all, count: orders.length }, ...cols.map((c) => ({ key: c.key, label: c.title, count: by(c.key).length }))]} />
            <div className="space-y-3">{(active === "all" ? orders : by(active)).map((o) => <AdminOrderCard key={o.id} o={o} boyName={o.boy?.name} />)}</div>
          </div>
          <div className="hidden items-start gap-4 md:grid md:grid-cols-4">
            {cols.map((c) => (
              <div key={c.key} className="min-w-0 space-y-3">
                <div className="flex items-center gap-2 px-1"><span className={cn("h-2.5 w-2.5 rounded-full", c.tone)} /><h2 className="text-sm font-extrabold">{c.title}</h2><span className="ml-auto rounded-full bg-black/[0.06] px-2 py-0.5 text-xs font-bold">{by(c.key).length}</span></div>
                {by(c.key).length === 0 ? <p className="rounded-2xl border border-dashed border-black/15 p-5 text-center text-sm text-muted">{T.admin.nothingHere}</p>
                  : by(c.key).map((o) => <AdminOrderCard key={o.id} o={o} boyName={o.boy?.name} compact={c.key !== "done"} />)}
              </div>
            ))}
          </div>
        </>
      )}

      <SectionCard title={`${T.admin.salesWeek} · ${T.admin.last7}`} icon={Store}><MiniBars data={week} format={(n) => (n >= 1000 ? `₹${(n / 1000).toFixed(1)}k` : `₹${n}`)} /></SectionCard>

      <Sheet open={!!assign} onClose={() => setAssign(null)} title={`${T.ops.assignRun} · ${assign?.name ?? ""}`}>
        <div className="space-y-3">
          <p className="text-sm text-muted">{T.ops.assignHint}</p>
          {!boys.length ? <Alert tone="error">{T.admin.noBoys}</Alert> : boys.map((b) => (
            <button key={b.id} disabled={busy} onClick={() => assign && run(async () => { const n = unwrap(await supabase.rpc("admin_assign_run", { p_date: date, p_slot: assign.id, p_boy: b.id })) as number; setAssign(null); await reload(); return n; }, T.admin.assigned)}
              className="flex w-full items-center gap-3 rounded-2xl border-2 border-black/[0.07] bg-white p-3 text-left hover:border-brand">
              <Avatar name={b.name} /><span className="flex-1 font-bold">{b.name}</span><span className={cn("text-xs font-bold", b.on_duty ? "text-leaf" : "text-muted")}>{b.on_duty ? T.delivery.onDuty : T.delivery.offDuty}</span>
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
