import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDay, inr, istDate, shortDay } from "@/lib/format";
import { Avatar, Empty, ErrorBox, PageHead, Skeleton } from "@/components/ui/kit";
import { Card } from "@/components/ui/card";
import { MiniBars } from "@/components/MiniBars";
import { PeriodTotals, sumPeriods } from "@/components/PeriodTotals";
import { T } from "@/lib/strings";
import type { EarnRow } from "@/pages/maker/MakerEarnings";

export default function AdminMakers() {
  const { data, loading, error, reload } = useData(async () => unwrap(await supabase.rpc("earnings_daily", { p_days: 62 })) as EarnRow[], [], ["orders"]);
  if (loading) return <div className="space-y-3"><Skeleton className="h-9 w-40" /><Skeleton className="h-56" /></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const byMaker = new Map<string, EarnRow[]>();
  data?.forEach((r) => byMaker.set(r.maker_id, [...(byMaker.get(r.maker_id) ?? []), r]));
  const days = Array.from({ length: 7 }, (_, i) => istDate(new Date(Date.now() - (6 - i) * 864e5)));
  return (
    <div className="space-y-4">
      <PageHead title={T.admin.makers} />
      <p className="-mt-2 text-xs text-muted">{T.earn.note}</p>
      {byMaker.size === 0 ? <Empty emoji="👩‍🍳" title={T.earn.emptyTitle} hint={T.earn.emptyHint} /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {[...byMaker.entries()].sort((a, b) => sumPeriods(b[1], (r) => Number(r.amount)).month - sumPeriods(a[1], (r) => Number(r.amount)).month).map(([id, rows]) => (
            <Card key={id} className="space-y-4 p-4">
              <div className="flex items-center gap-3"><Avatar name={rows[0].maker_name} /><p className="text-lg font-extrabold">{rows[0].maker_name}</p></div>
              <PeriodTotals {...sumPeriods(rows, (r) => Number(r.amount))} />
              <MiniBars className="h-28" data={days.map((d) => ({ label: shortDay(d), value: rows.filter((r) => r.day === d).reduce((a, r) => a + Number(r.amount), 0) }))} format={(n) => `₹${n}`} />
              <details className="group rounded-xl bg-black/[0.03]"><summary className="cursor-pointer list-none px-3 py-2.5 text-sm font-bold [&::-webkit-details-marker]:hidden">{T.admin.tapForDays}</summary>
                <div className="divide-y divide-black/[0.06] px-3 pb-1">{rows.slice(0, 31).map((r) => <div key={r.day} className="flex justify-between py-2 text-sm"><span>{fmtDay(r.day)} · {r.items} {T.common.items}</span><b>{inr(r.amount)}</b></div>)}</div></details>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
