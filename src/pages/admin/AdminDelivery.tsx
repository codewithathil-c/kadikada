import { useState } from "react";
import { Plus } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDay, inr, istDate, showPhone } from "@/lib/format";
import { Avatar, Badge, Empty, ErrorBox, PageHead, Skeleton, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { AddStaffSheet } from "@/components/AddStaffSheet";
import { Card } from "@/components/ui/card";
import { T } from "@/lib/strings";
import type { DayRow } from "@/pages/delivery/DeliverySummary";

interface Boy { id: string; name: string | null; phone: string | null; on_duty: boolean }

export default function AdminDelivery() {
  const [adding, setAdding] = useState(false);
  const { run, busy } = useAction();
  const { data, loading, error, reload } = useData(async () => {
    const roles = unwrap(await supabase.from("user_roles").select("user_id").eq("role", "delivery")) as { user_id: string }[];
    const ids = roles.map((r) => r.user_id);
    const boys = ids.length ? (unwrap(await supabase.from("profiles").select("id,name,phone,on_duty").in("id", ids).order("name")) as Boy[]) : [];
    const days = unwrap(await supabase.rpc("delivery_daily", { p_days: 14 })) as DayRow[];
    return { boys, days };
  }, [], ["orders", "profiles"]);
  if (loading) return <div className="space-y-3"><Skeleton className="h-9 w-48" /><div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-64" /><Skeleton className="h-64" /></div></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const { boys, days } = data!;
  const settle = (boy: string, day: string) => run(async () => { const { error } = await supabase.rpc("admin_settle_cash", { p_boy: boy, p_day: day }); if (error) throw error; await reload(); }, T.admin.settledOk);
  const settleAll = (boy: string, ds: string[]) => run(async () => { for (const d of ds) { const { error } = await supabase.rpc("admin_settle_cash", { p_boy: boy, p_day: d }); if (error) throw error; } await reload(); }, T.admin.settledOk);
  return (
    <div className="space-y-4">
      <PageHead title={T.admin.deliveryBoys}>
        <Button onClick={() => setAdding(true)}><Plus size={18} />Add delivery boy</Button>
      </PageHead>
      {boys.length === 0 ? <Empty emoji="🛵" title={T.admin.noBoys} hint={T.admin.noBoysHint} /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {boys.map((b) => {
            const rows = days.filter((d) => d.boy_id === b.id);
            const today = rows.find((r) => r.day === istDate());
            const owed = rows.reduce((a, r) => a + Number(r.unsettled), 0);
            return (
              <Card key={b.id} className="space-y-4 p-4">
                <div className="flex items-center gap-3">
                  <div className="relative"><Avatar name={b.name} /><span className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-white ${b.on_duty ? "bg-leaf" : "bg-black/30"}`} /></div>
                  <div className="min-w-0 flex-1"><p className="text-lg font-extrabold leading-tight">{b.name}</p><p className="text-xs text-muted">{showPhone(b.phone)}</p></div>
                  <Badge tone={b.on_duty ? "green" : "gray"}>{b.on_duty ? T.delivery.onDuty : T.delivery.offDuty}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-xl bg-black/[0.04] p-3"><p className="text-xs font-semibold text-muted">{T.delivery.doneToday}</p><p className="text-2xl font-extrabold">{today?.deliveries ?? 0}</p></div>
                  <div className="rounded-xl bg-black/[0.04] p-3"><p className="text-xs font-semibold text-muted">{T.delivery.cashToday}</p><p className="text-2xl font-extrabold">{inr(today?.cash ?? 0)}</p></div>
                </div>
                {owed > 0 && (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-50 p-3 text-amber-950">
                    <div><p className="text-xs font-semibold">{T.admin.toCollect}</p><p className="text-xl font-extrabold">{inr(owed)}</p></div>
                    <Button size="sm" disabled={busy} onClick={() => settleAll(b.id, rows.filter((r) => Number(r.unsettled) > 0).map((r) => r.day))}>{T.admin.settleAll}</Button>
                  </div>
                )}
                <div className="divide-y divide-black/[0.06]">
                  {rows.map((r) => (
                    <div key={r.day} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                      <span className="font-semibold">{fmtDay(r.day)}<span className="block text-xs font-normal text-muted">{r.deliveries} {T.delivery.deliveries} · {inr(r.cash)}</span></span>
                      {Number(r.unsettled) > 0 ? <Button size="sm" variant="outline" disabled={busy} onClick={() => settle(b.id, r.day)}>{T.admin.markSettled} · {inr(r.unsettled)}</Button> : <Badge tone="green">{T.delivery.settled}</Badge>}
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      <AddStaffSheet
        open={adding}
        onClose={() => setAdding(false)}
        onAdded={reload}
        role="delivery"
        title="Add delivery boy"
        namePlaceholder="e.g. Arun Kumar"
      />
    </div>
  );
}
