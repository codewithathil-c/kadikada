import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDay, inr, istDate, showPhone } from "@/lib/format";
import { Badge, Empty, ErrorBox, Loading, PageHead, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { T } from "@/lib/strings";
import type { DayRow } from "@/pages/delivery/DeliverySummary";

interface Boy { id: string; name: string | null; phone: string | null; on_duty: boolean }

export default function AdminDelivery() {
  const { run, busy } = useAction();
  const { data, loading, error, reload } = useData(async () => {
    const roles = unwrap(await supabase.from("user_roles").select("user_id").eq("role", "delivery")) as { user_id: string }[];
    const ids = roles.map((r) => r.user_id);
    const boys = ids.length ? (unwrap(await supabase.from("profiles").select("id,name,phone,on_duty").in("id", ids).order("name")) as Boy[]) : [];
    const days = unwrap(await supabase.rpc("delivery_daily", { p_days: 14 })) as DayRow[];
    return { boys, days };
  }, [], ["orders", "profiles"]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const { boys, days } = data!;
  const settle = (boy: string, day: string) => run(async () => { const { error } = await supabase.rpc("admin_settle_cash", { p_boy: boy, p_day: day }); if (error) throw error; await reload(); }, T.admin.settledOk);
  return (
    <div className="space-y-3">
      <PageHead title={T.admin.deliveryBoys} />
      {boys.length === 0 ? <Empty emoji="🛵" title={T.admin.noBoys} hint={T.admin.noBoysHint} /> : boys.map((b) => {
        const rows = days.filter((d) => d.boy_id === b.id);
        const today = rows.find((r) => r.day === istDate());
        return (
          <Card key={b.id} className="space-y-3 p-4">
            <div className="flex items-center justify-between"><div><p className="font-bold">{b.name}</p><p className="text-xs text-black/60">{showPhone(b.phone)}</p></div><Badge tone={b.on_duty ? "green" : "gray"}>{b.on_duty ? T.delivery.onDuty : T.delivery.offDuty}</Badge></div>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg bg-black/5 p-2"><p className="text-xs text-black/60">{T.delivery.doneToday}</p><p className="text-xl font-bold">{today?.deliveries ?? 0}</p></div>
              <div className="rounded-lg bg-black/5 p-2"><p className="text-xs text-black/60">{T.delivery.cashToday}</p><p className="text-xl font-bold">{inr(today?.cash ?? 0)}</p></div>
            </div>
            {rows.map((r) => (
              <div key={r.day} className="flex items-center justify-between gap-2 border-t border-black/10 pt-2 text-sm">
                <span>{fmtDay(r.day)}<span className="block text-xs text-black/50">{r.deliveries} {T.delivery.deliveries} · {inr(r.cash)}</span></span>
                {r.unsettled > 0 ? <Button size="sm" disabled={busy} onClick={() => settle(b.id, r.day)}>{T.admin.markSettled} ({inr(r.unsettled)})</Button> : <Badge tone="green">{T.delivery.settled}</Badge>}
              </div>
            ))}
          </Card>
        );
      })}
    </div>
  );
}
