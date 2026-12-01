import { useEffect, useMemo, useState } from "react";
import { Check, ChefHat, Clock, Flame, Lock, PackageCheck } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { useShop } from "@/lib/shop";
import { dayName, slotWindow, t12, ymdIST } from "@/lib/schedule";
import { Empty, ErrorBox, Skeleton, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { T, dishName } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { OrderStatus, Prep, Unit } from "@/lib/types";

interface Row { item_id: string; order_id: string; order_no: number; first_name: string; area: string; slot_id: string | null; slot_name: string | null; slot_start: string | null;
  order_status: OrderStatus; name: string; name_ml: string | null; qty: number; unit: Unit; prep: Prep; packed: boolean; locked: boolean }
const GONE: OrderStatus[] = ["picked_up", "out_for_delivery", "delivered"];

/** The maker's day: automatic cooking list per delivery time, two big buttons, and a packing list. */
export default function MakerToday() {
  useTick(60000);
  const { settings, slots } = useShop();
  const [day, setDay] = useState<0 | 1>(0);
  const date = ymdIST(day);
  const { run, busy } = useAction();
  useEffect(() => { supabase.rpc("run_due_cutoffs").then(() => {}, () => {}); }, []);   // in case the scheduled job is not installed
  const { data, loading, error, reload } = useData(async () => unwrap(await supabase.rpc("maker_day", { p_date: date })) as Row[], [date], ["order_items", "notifications"]);

  const groups = useMemo(() => {
    const m = new Map<string, Row[]>();
    (data ?? []).forEach((r) => { const k = r.slot_id ?? "-"; m.set(k, [...(m.get(k) ?? []), r]); });
    return [...m.entries()].map(([k, rows]) => ({ key: k, slotId: rows[0].slot_id, name: rows[0].slot_name, start: rows[0].slot_start, rows, locked: rows[0].locked }));
  }, [data]);
  const labels = { today: T.today.today, tomorrow: T.today.tomorrow };
  const batch = (slot: string | null, to: Prep) => run(async () => { unwrap(await supabase.rpc("maker_set_batch", { p_date: date, p_slot: slot, p_to: to })); await reload(); });
  const pack = (order: string, v: boolean) => run(async () => { unwrap(await supabase.rpc("maker_set_packed", { p_order: order, p_packed: v })); await reload(); });

  return (
    <div className="space-y-5 md:mx-auto md:max-w-2xl">
      <div className="flex items-end justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold tracking-tight">{T.today.title}</h1><p className="text-sm text-muted">{T.today.forDay(dayName(date, labels))}</p></div>
        <div className="flex rounded-xl bg-black/5 p-1" role="tablist">
          {([0, 1] as const).map((d) => <button key={d} role="tab" aria-selected={day === d} onClick={() => setDay(d)}
            className={cn("rounded-lg px-3.5 py-1.5 text-sm font-bold", day === d ? "bg-white text-brand shadow-sm" : "text-muted")}>{d ? T.today.tomorrow : T.today.today}</button>)}
        </div>
      </div>

      {loading ? <><Skeleton className="h-44" /><Skeleton className="h-32" /></> : error ? <ErrorBox message={error} retry={reload} />
        : !groups.length ? <Empty emoji="🧑‍🍳" title={T.today.emptyTitle} hint={T.today.emptyHint} /> : groups.map((g) => {
          const live = g.rows.filter((r) => !GONE.includes(r.order_status));
          const totals = new Map<string, { name: string; qty: number; unit: Unit }>();
          g.rows.forEach((r) => { const k = r.name; const t = totals.get(k) ?? { name: dishName(r), qty: 0, unit: r.unit }; t.qty += r.qty; totals.set(k, t); });
          const pending = live.filter((r) => r.prep === "pending").length, notReady = live.filter((r) => r.prep !== "ready").length;
          const ready = g.rows.filter((r) => r.prep === "ready").length;
          const cutoff = slots.find((s) => s.id === g.slotId)?.cutoff_time;
          const orders = [...new Map(g.rows.map((r) => [r.order_id, g.rows.filter((x) => x.order_id === r.order_id)])).values()];
          return (
            <section key={g.key} className="space-y-3">
              <div className="flex items-center gap-2">
                <Clock size={18} className="text-brand" />
                <h2 className="text-lg font-extrabold">{g.name ?? "—"}</h2>
                {g.start && <span className="text-sm text-muted">{slotWindow(slots.find((s) => s.id === g.slotId) ?? { start_time: g.start, end_time: g.start })}</span>}
                <span className="ml-auto text-sm font-semibold text-muted">{T.today.orders(orders.length)}</span>
              </div>

              {!g.locked && (
                <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-amber-950">
                  <Lock size={18} className="mt-0.5 shrink-0" />
                  <div><p className="font-bold">{T.today.lockedTitle}</p>{cutoff && <p className="text-sm">{T.today.lockedHint(t12(cutoff))}</p>}</div>
                </div>
              )}

              <Card className="p-4">
                <p className="mb-3 text-xs font-bold uppercase tracking-wide text-muted">{T.today.totals}</p>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {[...totals.values()].sort((a, b) => b.qty - a.qty).map((t) => (
                    <li key={t.name} className="flex items-center gap-3 rounded-xl bg-brand-50 p-3">
                      <span className="flex h-12 min-w-12 items-center justify-center rounded-xl bg-brand px-2 text-2xl font-extrabold text-white">{t.qty}</span>
                      <span className="min-w-0"><span className="block font-extrabold leading-tight">{t.name}</span><span className="text-xs text-muted">{T.unit[t.unit]}</span></span>
                    </li>
                  ))}
                </ul>
                {settings?.pickup_time && <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-muted"><ChefHat size={16} />{T.today.pickupBy(t12(settings.pickup_time))}</p>}
                {g.locked && (
                  <div className="mt-4 grid gap-2">
                    {notReady === 0 ? <div className="flex items-center justify-center gap-2 rounded-xl bg-leaf-50 py-3.5 font-extrabold text-leaf"><Check size={20} />{live.length ? T.today.done : T.today.onTheWay}</div> : <>
                      <Button size="lg" variant={pending ? "default" : "outline"} className="h-14 text-base" disabled={busy || !pending} onClick={() => batch(g.slotId, "cooking")}>
                        <Flame size={20} />{pending ? T.today.startCooking : T.today.cooking}</Button>
                      <Button size="lg" variant="success" className="h-14 text-base" disabled={busy} onClick={() => batch(g.slotId, "ready")}><PackageCheck size={20} />{T.today.allReady}</Button>
                    </>}
                    <p className="text-center text-xs text-muted">{T.today.readyN(ready, g.rows.length)}</p>
                  </div>
                )}
              </Card>

              <details className="group rounded-2xl border border-black/[0.06] bg-white shadow-card" open={g.locked}>
                <summary className="flex cursor-pointer list-none items-center justify-between p-4 font-extrabold [&::-webkit-details-marker]:hidden">{T.today.packing}<span className="text-sm font-semibold text-muted">{orders.filter((o) => o.every((r) => r.packed)).length}/{orders.length}</span></summary>
                <ul className="divide-y divide-black/[0.06] px-2 pb-2">
                  {orders.map((o) => {
                    const done = o.every((r) => r.packed), gone = GONE.includes(o[0].order_status);
                    return (
                      <li key={o[0].order_id}>
                        <button disabled={busy || !g.locked || gone} onClick={() => pack(o[0].order_id, !done)} aria-pressed={done}
                          className="flex w-full items-start gap-3 rounded-xl p-2.5 text-left hover:bg-black/[0.03] disabled:opacity-70">
                          <span className={cn("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2", done ? "border-leaf bg-leaf text-white" : "border-black/25")}>{done && <Check size={16} strokeWidth={3} />}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-bold">#{o[0].order_no} · {o[0].first_name} <span className="font-normal text-muted">· {o[0].area}</span></span>
                            <span className="block text-sm">{o.map((r) => `${r.qty}× ${dishName(r)}`).join(", ")}</span>
                          </span>
                          {gone && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-800">{T.today.onTheWay}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </details>
            </section>
          );
        })}
    </div>
  );
}
