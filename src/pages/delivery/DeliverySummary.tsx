import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDay, inr, istDate } from "@/lib/format";
import { Empty, ErrorBox, Loading, PageHead } from "@/components/ui/kit";
import { Card } from "@/components/ui/card";
import { T } from "@/lib/strings";

export interface DayRow { day: string; boy_id: string; boy_name: string; deliveries: number; cash: number; unsettled: number }

export default function DeliverySummary() {
  const { data, loading, error, reload } = useData(async () => unwrap(await supabase.rpc("delivery_daily", { p_days: 14 })) as DayRow[], [], ["orders"]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const today = data?.find((r) => r.day === istDate());
  return (
    <div className="space-y-4">
      <PageHead title={T.delivery.summary} />
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4 text-center"><p className="text-sm text-black/60">{T.delivery.doneToday}</p><p className="text-3xl font-extrabold text-brand">{today?.deliveries ?? 0}</p></Card>
        <Card className="p-4 text-center"><p className="text-sm text-black/60">{T.delivery.cashToday}</p><p className="text-3xl font-extrabold text-brand">{inr(today?.cash ?? 0)}</p></Card>
      </div>
      {!data?.length ? <Empty emoji="📋" title={T.delivery.noHistory} /> : (
        <Card className="divide-y divide-black/10">
          {data.map((r) => (
            <div key={r.day} className="flex items-center justify-between p-3">
              <span>{fmtDay(r.day)}<span className="block text-xs text-black/50">{r.deliveries} {T.delivery.deliveries}</span></span>
              <span className="text-right"><b>{inr(r.cash)}</b><span className="block text-xs text-black/50">{r.unsettled > 0 ? `${inr(r.unsettled)} ${T.delivery.toHandOver}` : T.delivery.settled}</span></span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
