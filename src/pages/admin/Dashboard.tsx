import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Banknote, ClipboardList, PackageCheck, Store } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { useShop } from "@/lib/shop";
import { inr, istDate, shortDay, startOfTodayIST, to12h, todayLabel } from "@/lib/format";
import { Empty, ErrorBox, Skeleton, Stat, SectionCard, Switch, Tabs, useAction } from "@/components/ui/kit";
import { AdminOrderCard } from "@/components/AdminOrderCard";
import { MiniBars } from "@/components/MiniBars";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Order, OrderStatus } from "@/lib/types";

type Row = Order & { boy: { name: string } | null };
type Stage = "new" | "kitchen" | "delivery" | "done";
const stageOf = (s: OrderStatus): Stage => s === "placed" ? "new" : s === "accepted" || s === "preparing" ? "kitchen" : s === "ready" || s === "picked_up" ? "delivery" : "done";

export default function Dashboard() {
  useTick(30000);
  const { settings, reload: reloadShop } = useShop();
  const [tab, setTab] = useState<"all" | Stage | null>(null);
  const { run } = useAction();
  const { data, loading, error, reload } = useData(async () => {
    const since = startOfTodayIST();
    const weekAgo = new Date(since.getTime() - 6 * 864e5);
    const orders = unwrap(await supabase.from("orders").select("*, order_items(*), boy:profiles!delivery_boy_id(name)").gte("created_at", since.toISOString()).order("created_at", { ascending: false })) as Row[];
    const weekRows = unwrap(await supabase.from("orders").select("total,status,created_at").gte("created_at", weekAgo.toISOString())) as { total: number; status: OrderStatus; created_at: string }[];
    const pending = unwrap(await supabase.from("food_items").select("id").eq("approval", "pending")) as { id: string }[];
    return { orders, weekRows, pending: pending.length };
  }, [], ["orders", "order_items", "food_items"]);

  if (loading) return <div className="space-y-4"><Skeleton className="h-10 w-48" /><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-64" /></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const { orders, weekRows, pending } = data!;
  const live = (s: OrderStatus) => !["rejected", "cancelled"].includes(s);
  const sales = orders.filter((o) => live(o.status)).reduce((a, o) => a + o.total, 0);
  const cols: { key: Stage; title: string; tone: string }[] = [
    { key: "new", title: T.admin.colNew, tone: "bg-amber-500" }, { key: "kitchen", title: T.admin.colKitchen, tone: "bg-orange-500" },
    { key: "delivery", title: T.admin.colDelivery, tone: "bg-indigo-500" }, { key: "done", title: T.admin.colDone, tone: "bg-green-700" },
  ];
  const by = (k: Stage) => orders.filter((o) => stageOf(o.status) === k);
  const newCount = by("new").length;
  const active = tab ?? (newCount ? "new" : "all");

  const days = Array.from({ length: 7 }, (_, i) => istDate(new Date(Date.now() - (6 - i) * 864e5)));
  const week = days.map((d) => ({ label: shortDay(d), value: weekRows.filter((r) => live(r.status) && istDate(new Date(r.created_at)) === d).reduce((a, r) => a + r.total, 0) }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold tracking-tight">{T.admin.dashboard}</h1><p className="text-sm text-muted">{todayLabel()}</p></div>
        <div className={cn("flex items-center gap-3 rounded-2xl border px-4 py-2.5", settings?.is_open ? "border-green-200 bg-leaf-50" : "border-black/10 bg-white")}>
          <div><p className="text-sm font-bold">{settings?.is_open ? T.admin.openNow : T.admin.closedNow}</p>
            {settings && <p className="text-xs text-muted">{to12h(settings.open_time)} – {to12h(settings.close_time)}</p>}</div>
          <Switch tone="leaf" checked={!!settings?.is_open} onChange={(v) => run(async () => { const { error } = await supabase.from("shop_settings").update({ is_open: v }).eq("id", 1); if (error) throw error; reloadShop(); })} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Banknote} tone="green" label={T.admin.salesToday} value={inr(sales)} hint={`${orders.filter((o) => o.status === "delivered").length} delivered`} />
        <Stat icon={ClipboardList} label={T.admin.ordersToday} value={orders.length} />
        <Stat icon={AlertCircle} tone={newCount ? "red" : "blue"} alert={newCount > 0} label={T.admin.needsAction} value={newCount} hint={newCount ? "New orders waiting" : "All caught up"} />
        <Link to="/admin/items" className="contents"><Stat icon={PackageCheck} tone={pending ? "amber" : "blue"} label={T.admin.waitingApproval} value={pending} hint={pending ? "Tap to review" : "Nothing to approve"} /></Link>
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
    </div>
  );
}
