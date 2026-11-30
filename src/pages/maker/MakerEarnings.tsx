import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDay, inr } from "@/lib/format";
import { Empty, ErrorBox, Loading, PageHead } from "@/components/ui/kit";
import { Card } from "@/components/ui/card";
import { PeriodTotals, sumPeriods } from "@/components/PeriodTotals";
import { T } from "@/lib/strings";

export interface EarnRow { day: string; maker_id: string; maker_name: string; items: number; amount: number }

export default function MakerEarnings() {
  const { data, loading, error, reload } = useData(async () => unwrap(await supabase.rpc("earnings_daily", { p_days: 62 })) as EarnRow[], [], ["orders"]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const t = sumPeriods(data ?? [], (r) => Number(r.amount));
  return (
    <div className="space-y-4">
      <PageHead title={T.earn.title} />
      <PeriodTotals {...t} />
      <p className="text-xs text-black/60">{T.earn.note}</p>
      {!data?.length ? <Empty emoji="💰" title={T.earn.emptyTitle} hint={T.earn.emptyHint} /> : (
        <Card className="divide-y divide-black/10">
          {data.slice(0, 31).map((r) => (
            <div key={r.day} className="flex justify-between p-3"><span>{fmtDay(r.day)} <span className="text-xs text-black/60">· {r.items} {T.common.items}</span></span><b>{inr(r.amount)}</b></div>
          ))}
        </Card>
      )}
    </div>
  );
}
