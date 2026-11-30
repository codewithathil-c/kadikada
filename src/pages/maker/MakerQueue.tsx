import { ChefHat, Flame, PackageCheck } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { fmtTime, timeAgo } from "@/lib/format";
import { Badge, Empty, ErrorBox, PageHead, Skeleton, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Prep, Unit } from "@/lib/types";

interface Row { id: string; order_id: string; order_no: number; order_created: string; name: string; qty: number; unit: Unit; prep: Prep }
type Group = { id: string; no: number; created: string; rows: Row[] };

export default function MakerQueue() {
  useTick(30000);
  const { run, busy } = useAction();
  const { data, loading, error, reload } = useData(async () =>
    unwrap(await supabase.from("maker_queue").select("*").order("order_created")) as Row[], [], ["order_items", "notifications"]);

  if (loading) return <div className="space-y-3"><Skeleton className="h-9 w-56" /><Skeleton className="h-48" /><Skeleton className="h-40" /></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const map = new Map<string, Group>();
  data?.forEach((r) => { const g = map.get(r.order_id) ?? { id: r.order_id, no: r.order_no, created: r.order_created, rows: [] }; g.rows.push(r); map.set(r.order_id, g); });
  const groups = [...map.values()];
  const stage = (g: Group) => g.rows.some((r) => r.prep === "pending") ? "new" : g.rows.some((r) => r.prep === "preparing") ? "cooking" : "ready";
  const sections = [
    { key: "new", title: T.queue.secNew, icon: ChefHat, tone: "text-amber-700", items: groups.filter((g) => stage(g) === "new") },
    { key: "cooking", title: T.queue.secCooking, icon: Flame, tone: "text-orange-700", items: groups.filter((g) => stage(g) === "cooking") },
    { key: "ready", title: T.queue.secReady, icon: PackageCheck, tone: "text-green-700", items: groups.filter((g) => stage(g) === "ready") },
  ];
  const set = (ids: string[], p: Prep) => run(async () => { for (const id of ids) { const { error } = await supabase.rpc("maker_set_prep", { p_order_item: id, p_prep: p }); if (error) throw error; } await reload(); });

  return (
    <div className="space-y-5">
      <PageHead title={T.queue.title} />
      {groups.length === 0 ? <Empty emoji="👩‍🍳" title={T.queue.emptyTitle} hint={T.queue.emptyHint} /> : sections.filter((s) => s.items.length).map((sec) => (
        <section key={sec.key} className="space-y-3">
          <h2 className={cn("flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide", sec.tone)}><sec.icon size={18} />{sec.title}<span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-xs text-ink">{sec.items.length}</span></h2>
          <div className="grid gap-3 md:grid-cols-2">
            {sec.items.map((g) => {
              const pend = g.rows.filter((r) => r.prep === "pending"), cook = g.rows.filter((r) => r.prep === "preparing");
              const late = sec.key !== "ready" && Date.now() - new Date(g.created).getTime() > 30 * 60000;
              return (
                <div key={g.id} className={cn("overflow-hidden rounded-2xl border bg-white shadow-card", late ? "border-red-300" : "border-black/[0.06]")}>
                  <div className="flex items-center justify-between border-b border-black/[0.06] bg-black/[0.02] px-4 py-3">
                    <span className="text-lg font-extrabold">{T.orders.number(g.no)}</span>
                    <span className={cn("text-sm font-semibold", late ? "text-red-700" : "text-muted")} title={fmtTime(g.created)}>{timeAgo(g.created)}</span>
                  </div>
                  <div className="divide-y divide-black/[0.06]">
                    {g.rows.map((r) => (
                      <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                        <span className="flex h-10 min-w-10 items-center justify-center rounded-xl bg-brand-50 px-2 text-lg font-extrabold text-brand">{r.qty}</span>
                        <div className="min-w-0 flex-1"><p className="font-bold leading-snug">{r.name}</p><p className="text-xs text-muted">{T.unit[r.unit]}</p></div>
                        {r.prep === "pending" && <Button size="sm" variant="outline" disabled={busy} onClick={() => set([r.id], "preparing")}>{T.queue.startShort}</Button>}
                        {r.prep === "preparing" && <Button size="sm" variant="success" disabled={busy} onClick={() => set([r.id], "ready")}>{T.queue.readyShort}</Button>}
                        {r.prep === "ready" && <Badge tone="green">{T.queue.readyDone}</Badge>}
                      </div>
                    ))}
                  </div>
                  {(pend.length > 1 || cook.length > 1 || (pend.length === 1 && g.rows.length === 1) || (cook.length === 1 && g.rows.length === 1)) && (
                    <div className="p-3">
                      {pend.length > 0
                        ? <Button size="lg" className="w-full" disabled={busy} onClick={() => set(pend.map((r) => r.id), "preparing")}>{pend.length > 1 ? T.queue.startAll(pend.length) : T.queue.start}</Button>
                        : <Button size="lg" variant="success" className="w-full" disabled={busy} onClick={() => set(cook.map((r) => r.id), "ready")}>{cook.length > 1 ? T.queue.readyAll(cook.length) : T.queue.ready}</Button>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
