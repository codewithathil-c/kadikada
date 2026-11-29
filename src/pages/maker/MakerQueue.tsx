import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtTime } from "@/lib/format";
import { Badge, Empty, ErrorBox, Loading, PageHead, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { T } from "@/lib/strings";
import type { Prep, Unit } from "@/lib/types";

interface Row { id: string; order_id: string; order_no: number; order_created: string; name: string; qty: number; unit: Unit; prep: Prep }

export default function MakerQueue() {
  const { run, busy } = useAction();
  const { data, loading, error, reload } = useData(async () =>
    unwrap(await supabase.from("maker_queue").select("*").order("order_created")) as Row[], [], ["order_items", "notifications"]);

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const groups = new Map<string, Row[]>();
  data?.forEach((r) => groups.set(r.order_id, [...(groups.get(r.order_id) ?? []), r]));
  const set = (id: string, p: Prep) => run(async () => { const { error } = await supabase.rpc("maker_set_prep", { p_order_item: id, p_prep: p }); if (error) throw error; await reload(); });

  return (
    <div className="space-y-3">
      <PageHead title={T.queue.title} />
      {groups.size === 0 ? <Empty emoji="👩‍🍳" title={T.queue.emptyTitle} hint={T.queue.emptyHint} /> :
        [...groups.values()].map((rows) => (
          <Card key={rows[0].order_id} className="space-y-3 p-4">
            <div className="flex items-center justify-between"><span className="text-lg font-bold">{T.orders.number(rows[0].order_no)}</span><span className="text-sm text-black/60">{fmtTime(rows[0].order_created)}</span></div>
            {rows.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 border-t border-black/10 pt-3">
                <div><p className="font-semibold">{r.name}</p><p className="text-sm text-black/60">{r.qty} {T.unit[r.unit]}</p></div>
                {r.prep === "pending" && <Button disabled={busy} onClick={() => set(r.id, "preparing")}>{T.queue.start}</Button>}
                {r.prep === "preparing" && <Button disabled={busy} className="bg-green-700 hover:bg-green-700/90" onClick={() => set(r.id, "ready")}>{T.queue.ready}</Button>}
                {r.prep === "ready" && <Badge tone="green">{T.queue.readyDone}</Badge>}
              </div>
            ))}
          </Card>
        ))}
    </div>
  );
}
