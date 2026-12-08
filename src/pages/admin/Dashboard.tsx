import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Bike,
  Calendar,
  Check,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  Package,
  PhoneCall,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Zap,
} from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useData, useTick } from "@/lib/data";
import { useShop } from "@/lib/shop";
import { fmtDay, greetingKey, inr, shortDay, timeAgo } from "@/lib/format";
import { dayName, slotWindow, t12, ymdIST } from "@/lib/schedule";
import { Alert, Avatar, ErrorBox, Sheet, Skeleton, Switch, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/StatusBadge";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Order, OrderStatus, Slot } from "@/lib/types";

type Row = Order & { boy: { name: string } | null };
const DEAD: OrderStatus[] = ["rejected", "cancelled", "not_delivered", "refunded"];

const fmtCompactInr = (n: number) => (n >= 1000 ? `₹${(n / 1000).toFixed(1)}k` : `₹${Math.round(n)}`);

export default function Dashboard() {
  useTick(30000);
  const { profile } = useAuth();
  const nav = useNavigate();
  const { settings, slots, reload: reloadShop } = useShop();
  const [day, setDay] = useState<0 | 1>(0);
  const date = ymdIST(day);
  const [assign, setAssign] = useState<Slot | null>(null);
  const { run, busy } = useAction();

  useEffect(() => {
    supabase.rpc("run_due_cutoffs").then(() => {}, () => {});
  }, []);

  const { data, loading, error, reload } = useData(
    async () => {
      const orders = unwrap(
        await supabase
          .from("orders")
          .select("*, order_items(*), boy:profiles!delivery_boy_id(name)")
          .eq("delivery_date", date)
          .order("created_at", { ascending: false }),
      ) as Row[];
      const weekRows = unwrap(
        await supabase
          .from("orders")
          .select("total,status,delivery_date")
          .gte("delivery_date", ymdIST(-6))
          .lte("delivery_date", ymdIST()),
      ) as { total: number; status: OrderStatus; delivery_date: string }[];
      const pending = unwrap(
        await supabase.from("food_items").select("id").eq("approval", "pending"),
      ) as { id: string }[];
      const roles = unwrap(
        await supabase.from("user_roles").select("user_id").eq("role", "delivery"),
      ) as { user_id: string }[];
      const boys = roles.length
        ? (
            unwrap(
              await supabase
                .from("profiles")
                .select("id,name,on_duty,blocked")
                .in(
                  "id",
                  roles.map((r) => r.user_id),
                ),
            ) as { id: string; name: string; on_duty: boolean; blocked: boolean }[]
          ).filter((b) => !b.blocked)
        : [];
      return { orders, weekRows, pending: pending.length, boys };
    },
    [date],
    ["orders", "order_items", "food_items"],
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-72" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <Skeleton className="h-64 rounded-3xl" />
          <Skeleton className="h-64 rounded-3xl" />
        </div>
      </div>
    );
  }
  if (error) return <ErrorBox message={error} retry={reload} />;

  const { orders, weekRows, pending, boys } = data!;
  const live = orders.filter((o) => !DEAD.includes(o.status));
  const booked = live.reduce((a, o) => a + Number(o.total), 0);
  const placedCount = orders.filter((o) => o.status === "placed").length;
  const failedCount = orders.filter((o) => o.status === "not_delivered").length;
  const unassigned = live.filter(
    (o) => !o.delivery_boy_id && ["placed", "confirmed", "cooking", "ready"].includes(o.status),
  );
  const needsAction = failedCount + unassigned.length;

  const yestYmd = ymdIST(day - 1);
  const yestSales = weekRows
    .filter((r) => !DEAD.includes(r.status) && r.delivery_date === yestYmd)
    .reduce((a, r) => a + Number(r.total), 0);
  const pctDiff = yestSales > 0 ? Math.round(((booked - yestSales) / yestSales) * 100) : booked > 0 ? 100 : 0;

  const days = Array.from({ length: 7 }, (_, i) => ymdIST(i - 6));
  const weekBars = days.map((d) => ({
    day: d,
    label: shortDay(d).slice(0, 3),
    value: weekRows
      .filter((r) => !DEAD.includes(r.status) && r.delivery_date === d)
      .reduce((a, r) => a + Number(r.total), 0),
  }));
  const maxBar = Math.max(1, ...weekBars.map((b) => b.value));
  const weekLive = weekRows.filter((r) => !DEAD.includes(r.status));
  const weekTotalSales = weekLive.reduce((a, r) => a + Number(r.total), 0);
  const weekTotalOrders = weekLive.length;

  const usedSlots = slots.filter((s) => s.active || orders.some((o) => o.slot_id === s.id));
  const readyRuns = usedSlots.filter((s) => live.some((o) => o.slot_id === s.id && !o.delivery_boy_id)).length;
  const nextCutoffSlot = usedSlots[0];

  const firstName = profile?.name?.trim().split(/\s+/)[0] || "Admin";
  const greet = greetingKey();
  const greetText = greet === "morning" ? "Good morning" : greet === "afternoon" ? "Good afternoon" : "Good evening";

  const triggerCutoff = () =>
    run(async () => {
      const n = unwrap(await supabase.rpc("run_due_cutoffs")) as number;
      await reload();
      return n;
    }, T.common.saved);

  return (
    <div className="space-y-5">
      {/* Header row: Greeting + Day toggle + Shop Online toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            {greetText}, {firstName} 👋
          </h1>
          <p className="text-sm text-muted">
            Here&apos;s your kitchen overview for{" "}
            {day === 0 ? "today" : dayName(date, { today: "today", tomorrow: "tomorrow" }).toLowerCase()}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 rounded-xl border border-black/[0.07] bg-white p-1 shadow-card" role="tablist">
            {([0, 1] as const).map((d) => (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={day === d}
                onClick={() => setDay(d)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition",
                  day === d ? "bg-brand text-white shadow-sm" : "text-muted hover:text-ink",
                )}
              >
                <Calendar size={13} />
                {d === 0 ? fmtDay(ymdIST(0)) : T.today.tomorrow}
              </button>
            ))}
          </div>

          <div
            className={cn(
              "flex items-center gap-2.5 rounded-xl border px-3.5 py-2 shadow-card transition",
              settings?.is_open ? "border-emerald-200 bg-white" : "border-black/[0.08] bg-white",
            )}
          >
            <span className="text-xs font-bold text-ink">
              {settings?.is_open ? "Shop Online" : "Shop Offline"}
            </span>
            <Switch
              tone="leaf"
              checked={!!settings?.is_open}
              onChange={(v) =>
                run(async () => {
                  const { error } = await supabase.from("shop_settings").update({ is_open: v }).eq("id", 1);
                  if (error) throw error;
                  reloadShop();
                })
              }
            />
          </div>
        </div>
      </div>

      {/* Main 2-column Bento layout */}
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_320px]">
        {/* Left column */}
        <div className="min-w-0 space-y-4">
          {/* 4 KPI cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-card">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand">
                  <ShoppingBag size={15} />
                </span>
                <span>Today&apos;s Sales</span>
              </div>
              <p className="mt-2.5 text-2xl font-extrabold tracking-tight text-ink">{inr(booked)}</p>
              <div className="mt-1 flex items-center justify-between text-xs">
                <span className={cn("font-semibold", pctDiff >= 0 ? "text-emerald-600" : "text-red-600")}>
                  {pctDiff >= 0 ? `↑ +${pctDiff}%` : `↓ ${pctDiff}%`} vs yesterday
                </span>
                <TrendingUp size={14} className="text-brand" />
              </div>
            </div>

            <Link
              to="/admin/orders"
              className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-card transition hover:border-black/15"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-muted">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-black/[0.04] text-ink">
                  <ClipboardList size={15} />
                </span>
                <span>Orders Today</span>
              </div>
              <p className="mt-2.5 text-2xl font-extrabold tracking-tight text-ink">{live.length}</p>
              <p className="mt-1 text-xs text-muted">{placedCount} placed</p>
            </Link>

            <div className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-card">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted">
                <span
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-lg",
                    needsAction > 0 ? "bg-amber-50 text-amber-700" : "bg-black/[0.04] text-ink",
                  )}
                >
                  <Clock size={15} />
                </span>
                <span>Needs Action</span>
              </div>
              <p className="mt-2.5 text-2xl font-extrabold tracking-tight text-ink">{needsAction}</p>
              <p className="mt-1 text-xs text-muted">
                {failedCount > 0
                  ? `${failedCount} failed`
                  : unassigned.length > 0
                    ? `${unassigned.length} unassigned`
                    : "All clear"}
              </p>
            </div>

            <Link
              to="/admin/items"
              className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-card transition hover:border-black/15"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-muted">
                <span
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-lg",
                    pending > 0 ? "bg-amber-50 text-amber-700" : "bg-black/[0.04] text-ink",
                  )}
                >
                  <Package size={15} />
                </span>
                <span>Items to Approve</span>
              </div>
              <p className="mt-2.5 text-2xl font-extrabold tracking-tight text-ink">{pending}</p>
              <p className="mt-1 text-xs text-muted">{pending > 0 ? "Waiting review" : "All clear"}</p>
            </Link>
          </div>

          {/* Daily Operations */}
          <div className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-card">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
                  <Zap size={18} className="text-brand" />
                  Daily Operations
                </h2>
                <p className="mt-0.5 text-xs text-muted">Key actions to keep your kitchen running smoothly.</p>
              </div>
              <Link
                to="/admin/new-order"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand transition hover:bg-brand-100"
              >
                <PhoneCall size={13} />
                {T.nav.newOrder}
              </Link>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Link
                to="/admin/orders"
                className="flex items-center gap-3 rounded-2xl border border-black/[0.06] bg-white p-3.5 transition hover:border-brand/30 hover:bg-brand-50/30"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">
                  <ClipboardList size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-ink">Pending Orders</p>
                  <p className="truncate text-xs text-muted">
                    {placedCount === 1 ? "1 order needs your attention" : `${placedCount} orders need attention`}
                  </p>
                </div>
                <ChevronRight size={16} className="shrink-0 text-muted" />
              </Link>

              <button
                type="button"
                onClick={() => {
                  const first = usedSlots.find((s) => live.some((o) => o.slot_id === s.id)) ?? usedSlots[0];
                  if (first) setAssign(first);
                  else nav("/admin/delivery");
                }}
                className="flex items-center gap-3 rounded-2xl border border-black/[0.06] bg-white p-3.5 text-left transition hover:border-brand/30 hover:bg-brand-50/30"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">
                  <Bike size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-ink">Delivery Assignment</p>
                  <p className="truncate text-xs text-muted">
                    {readyRuns === 1 ? "1 delivery run ready" : `${readyRuns} delivery runs ready`}
                  </p>
                </div>
                <ChevronRight size={16} className="shrink-0 text-muted" />
              </button>

              <Link
                to={`/admin/report?d=${date}`}
                className="flex items-center gap-3 rounded-2xl border border-black/[0.06] bg-white p-3.5 transition hover:border-brand/30 hover:bg-brand-50/30"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">
                  <Package size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-ink">Prepare Items</p>
                  <p className="truncate text-xs text-muted">Items for {live.length} orders</p>
                </div>
                <ChevronRight size={16} className="shrink-0 text-muted" />
              </Link>

              <div className="flex items-center gap-3 rounded-2xl border border-black/[0.06] bg-white p-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">
                  <Clock size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-ink">Run Cutoff</p>
                  <p className="truncate text-xs text-muted">
                    {nextCutoffSlot ? `Today at ${t12(nextCutoffSlot.cutoff_time)}` : "Run due cutoffs"}
                  </p>
                </div>
                <Button size="sm" disabled={busy} onClick={triggerCutoff} className="shrink-0 rounded-xl px-3">
                  Run Now
                </Button>
              </div>
            </div>
          </div>

          {/* Sales Overview */}
          <div className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
                <BarChart3 size={18} className="text-ink/80" />
                Sales Overview
              </h2>
              <span className="rounded-xl border border-black/[0.08] bg-black/[0.02] px-3 py-1 text-xs font-semibold text-ink">
                Last 7 days
              </span>
            </div>

            <div className="mt-4 grid items-center gap-5 sm:grid-cols-[1fr_170px]">
              <div className="grid grid-cols-7 items-end gap-2 pt-4">
                {weekBars.map((b, i) => {
                  const isToday = i === weekBars.length - 1;
                  const pct = b.value > 0 ? Math.max(16, Math.round((b.value / maxBar) * 100)) : 8;
                  return (
                    <div key={b.day} className="flex flex-col items-center gap-1.5">
                      <div className="flex h-28 w-full flex-col items-center justify-end">
                        <span className={cn("mb-1 text-[11px] font-bold", isToday ? "text-ink" : "text-muted")}>
                          {fmtCompactInr(b.value)}
                        </span>
                        <div
                          style={{ height: `${pct}%` }}
                          className={cn(
                            "w-full max-w-[38px] rounded-t-lg transition-all",
                            isToday ? "bg-brand" : "bg-black/[0.08]",
                          )}
                        />
                      </div>
                      <span className={cn("text-xs", isToday ? "font-extrabold text-ink" : "font-medium text-muted")}>
                        {b.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-4 border-t border-black/[0.06] pt-4 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/[0.04] text-ink">
                    <ShoppingBag size={17} />
                  </span>
                  <div>
                    <p className="text-lg font-extrabold leading-tight text-ink">{inr(weekTotalSales)}</p>
                    <p className="text-xs text-muted">Total Sales</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/[0.04] text-ink">
                    <Package size={17} />
                  </span>
                  <div>
                    <p className="text-lg font-extrabold leading-tight text-ink">{weekTotalOrders}</p>
                    <p className="text-xs text-muted">Total Orders</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-4">
          {/* Today at a Glance */}
          <div className="rounded-3xl border border-black/[0.06] bg-white p-4 shadow-card">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink">
              <Calendar size={16} className="text-brand" />
              Today at a Glance
            </h2>
            <div className="mt-3 divide-y divide-black/[0.06]">
              <Link to="/admin/orders" className="flex items-center gap-2.5 py-2.5 text-xs font-semibold text-ink hover:text-brand">
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                    unassigned.length === 0 ? "border-emerald-600 bg-emerald-600 text-white" : "border-black/20 bg-white",
                  )}
                >
                  {unassigned.length === 0 && <Check size={12} strokeWidth={3} />}
                </span>
                <span className="flex-1 truncate">
                  {unassigned.length === 0
                    ? "All orders assigned"
                    : `Assign ${unassigned.length} pending ${unassigned.length === 1 ? "order" : "orders"}`}
                </span>
                <ChevronRight size={14} className="text-muted" />
              </Link>

              <Link
                to={`/admin/report?d=${date}`}
                className="flex items-center gap-2.5 py-2.5 text-xs font-semibold text-ink hover:text-brand"
              >
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                    live.length > 0 && placedCount === 0
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-black/20 bg-white",
                  )}
                >
                  {live.length > 0 && placedCount === 0 && <Check size={12} strokeWidth={3} />}
                </span>
                <span className="flex-1 truncate">Prepare items for {live.length} orders</span>
                <ChevronRight size={14} className="text-muted" />
              </Link>

              <button
                type="button"
                disabled={busy}
                onClick={triggerCutoff}
                className="flex w-full items-center gap-2.5 py-2.5 text-left text-xs font-semibold text-ink hover:text-brand"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-black/20 bg-white" />
                <span className="flex-1 truncate">
                  Run cutoff {nextCutoffSlot ? `(${t12(nextCutoffSlot.cutoff_time)})` : ""}
                </span>
                <ChevronRight size={14} className="text-muted" />
              </button>
            </div>
          </div>

          {/* Delivery Runs */}
          <div className="rounded-3xl border border-black/[0.06] bg-white p-4 shadow-card">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink">
              <Bike size={16} className="text-brand" />
              Delivery Runs
            </h2>
            <div className="mt-3 divide-y divide-black/[0.06]">
              {usedSlots.map((s) => {
                const so = live.filter((o) => o.slot_id === s.id);
                const un = so.filter((o) => !o.delivery_boy_id).length;
                return (
                  <div key={s.id} className="flex items-center justify-between gap-2.5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-ink">{s.name}</p>
                      <p className="text-[11px] text-muted">{slotWindow(s)}</p>
                      <p className="text-[11px] text-muted">
                        Cutoff {t12(s.cutoff_time)} · {so.length} {so.length === 1 ? "order" : "orders"}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={un ? "default" : "outline"}
                      disabled={!so.length}
                      onClick={() => setAssign(s)}
                      className="shrink-0 rounded-xl px-2.5 text-xs"
                    >
                      {un ? <Bike size={13} /> : <RefreshCw size={12} />}
                      {un ? `Assign (${un})` : "Reassign"}
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Orders */}
          <div className="rounded-3xl border border-black/[0.06] bg-white p-4 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink">
                <FileText size={16} className="text-ink/80" />
                Recent Orders
              </h2>
              <Link to="/admin/orders" className="inline-flex items-center gap-1 text-xs font-bold text-ink hover:text-brand">
                View All <ArrowRight size={12} />
              </Link>
            </div>
            {orders.length === 0 ? (
              <p className="py-5 text-center text-xs text-muted">{T.admin.noOrdersToday}</p>
            ) : (
              <div className="mt-3 divide-y divide-black/[0.06]">
                {orders.slice(0, 5).map((o) => (
                  <Link
                    key={o.id}
                    to={`/admin/orders/${o.id}`}
                    className="flex items-center justify-between gap-2 py-2.5 transition hover:bg-black/[0.02]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="text-xs font-extrabold text-ink">#{o.order_no}</span>
                      <span className="truncate text-[11px] text-muted">{timeAgo(o.created_at)}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-xs font-extrabold text-ink">{inr(o.total)}</span>
                      <StatusBadge s={o.status} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <Sheet open={!!assign} onClose={() => setAssign(null)} title={`${T.ops.assignRun} · ${assign?.name ?? ""}`}>
        <div className="space-y-3">
          <p className="text-sm text-muted">{T.ops.assignHint}</p>
          {!boys.length ? (
            <Alert tone="error">{T.admin.noBoys}</Alert>
          ) : (
            boys.map((b) => (
              <button
                key={b.id}
                disabled={busy}
                onClick={() =>
                  assign &&
                  run(async () => {
                    const n = unwrap(
                      await supabase.rpc("admin_assign_run", { p_date: date, p_slot: assign.id, p_boy: b.id }),
                    ) as number;
                    setAssign(null);
                    await reload();
                    return n;
                  }, T.admin.assigned)
                }
                className="flex w-full items-center gap-3 rounded-2xl border-2 border-black/[0.07] bg-white p-3 text-left hover:border-brand"
              >
                <Avatar name={b.name} />
                <span className="flex-1 font-bold">{b.name}</span>
                <span className={cn("text-xs font-bold", b.on_duty ? "text-leaf" : "text-muted")}>
                  {b.on_duty ? T.delivery.onDuty : T.delivery.offDuty}
                </span>
              </button>
            ))
          )}
        </div>
      </Sheet>
    </div>
  );
}
