import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDay, inr, istDate, shortDay } from "@/lib/format";
import { Empty, ErrorBox, PageHead, SectionCard, Skeleton } from "@/components/ui/kit";
import { MiniBars } from "@/components/MiniBars";
import { PeriodTotals, sumPeriods } from "@/components/PeriodTotals";
import { T } from "@/lib/strings";

export interface EarnRow { day: string; maker_id: string; maker_name: string; items: number; amount: number }

export default function MakerEarnings() {
  const { data, loading, error, reload } = useData(async () => unwrap(await supabase.rpc("earnings_daily", { p_days: 62 })) as EarnRow[], [], ["orders"]);
  if (loading) return <div className="space-y-3"><Skeleton className="h-9 w-44" /><Skeleton className="h-20" /><Skeleton className="h-44" /></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const t = sumPeriods(data ?? [], (r) => Number(r.amount));
  const days = Array.from({ length: 7 }, (_, i) => istDate(new Date(Date.now() - (6 - i) * 864e5)));
  return (
    <div className="space-y-4">
      <PageHead title={T.earn.title} />
      <PeriodTotals {...t} />
      {!data?.length ? <Empty emoji="💰" title={T.earn.emptyTitle} hint={T.earn.emptyHint} /> : (
        <>
          <SectionCard title={T.admin.last7}><MiniBars data={days.map((d) => ({ label: shortDay(d), value: data.filter((r) => r.day === d).reduce((a, r) => a + Number(r.amount), 0) }))} format={(n) => `₹${n}`} /></SectionCard>
          <SectionCard title={T.earn.byDay}>
            <div className="divide-y divide-black/[0.06]">{data.slice(0, 31).map((r) => (
              <div key={r.day} className="flex items-center justify-between py-2.5"><span className="font-semibold">{fmtDay(r.day)}<span className="block text-xs font-normal text-muted">{r.items} {T.common.items}</span></span><b className="text-base">{inr(r.amount)}</b></div>
            ))}</div>
          </SectionCard>
        </>
      )}
      <p className="text-center text-xs text-muted">{T.earn.note}</p>
    </div>
  );
}
