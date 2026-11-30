import { Banknote, PackageCheck } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDay, inr, istDate } from "@/lib/format";
import { Empty, ErrorBox, PageHead, SectionCard, Skeleton, Stat, Badge } from "@/components/ui/kit";
import { T } from "@/lib/strings";

export interface DayRow { day: string; boy_id: string; boy_name: string; deliveries: number; cash: number; unsettled: number }

export default function DeliverySummary() {
  const { data, loading, error, reload } = useData(async () => unwrap(await supabase.rpc("delivery_daily", { p_days: 14 })) as DayRow[], [], ["orders"]);
  if (loading) return <div className="space-y-3"><Skeleton className="h-9 w-48" /><div className="grid grid-cols-2 gap-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div><Skeleton className="h-48" /></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const today = data?.find((r) => r.day === istDate());
  const owed = (data ?? []).reduce((a, r) => a + Number(r.unsettled), 0);
  return (
    <div className="space-y-4">
      <PageHead title={T.delivery.summary} />
      <div className="grid grid-cols-2 gap-3">
        <Stat icon={PackageCheck} tone="green" label={T.delivery.doneToday} value={today?.deliveries ?? 0} />
        <Stat icon={Banknote} label={T.delivery.cashToday} value={inr(today?.cash ?? 0)} />
      </div>
      {owed > 0 && <div className="rounded-2xl bg-amber-50 p-4 text-amber-950"><p className="text-sm font-semibold">{T.delivery.toHandOverTotal}</p><p className="text-2xl font-extrabold">{inr(owed)}</p></div>}
      {!data?.length ? <Empty emoji="📋" title={T.delivery.noHistory} /> : (
        <SectionCard title={T.delivery.history}>
          <div className="divide-y divide-black/[0.06]">{data.map((r) => (
            <div key={r.day} className="flex items-center justify-between py-2.5">
              <span className="font-semibold">{fmtDay(r.day)}<span className="block text-xs font-normal text-muted">{r.deliveries} {T.delivery.deliveries}</span></span>
              <span className="text-right"><b>{inr(r.cash)}</b><span className="block">{r.unsettled > 0 ? <Badge tone="yellow">{inr(r.unsettled)} {T.delivery.toHandOver}</Badge> : <Badge tone="green">{T.delivery.settled}</Badge>}</span></span>
            </div>
          ))}</div>
        </SectionCard>
      )}
    </div>
  );
}
