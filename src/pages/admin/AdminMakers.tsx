import { useState } from "react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDay, inr } from "@/lib/format";
import { Empty, ErrorBox, Loading, PageHead } from "@/components/ui/kit";
import { Card } from "@/components/ui/card";
import { PeriodTotals, sumPeriods } from "@/components/PeriodTotals";
import { T } from "@/lib/strings";
import type { EarnRow } from "@/pages/maker/MakerEarnings";

export default function AdminMakers() {
  const [open, setOpen] = useState<string | null>(null);
  const { data, loading, error, reload } = useData(async () => unwrap(await supabase.rpc("earnings_daily", { p_days: 62 })) as EarnRow[], [], ["orders"]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const byMaker = new Map<string, EarnRow[]>();
  data?.forEach((r) => byMaker.set(r.maker_id, [...(byMaker.get(r.maker_id) ?? []), r]));
  return (
    <div className="space-y-3">
      <PageHead title={T.admin.makers} />
      <p className="text-xs text-black/60">{T.earn.note}</p>
      {byMaker.size === 0 ? <Empty emoji="👩‍🍳" title={T.earn.emptyTitle} hint={T.earn.emptyHint} /> :
        [...byMaker.entries()].map(([id, rows]) => (
          <Card key={id} className="space-y-3 p-4">
            <button className="w-full text-left" onClick={() => setOpen(open === id ? null : id)}><p className="font-bold">{rows[0].maker_name}</p><p className="text-xs text-black/60">{T.admin.tapForDays}</p></button>
            <PeriodTotals {...sumPeriods(rows, (r) => Number(r.amount))} />
            {open === id && <div className="divide-y divide-black/10 rounded-lg bg-black/5 px-3">{rows.slice(0, 31).map((r) => <div key={r.day} className="flex justify-between py-2 text-sm"><span>{fmtDay(r.day)} · {r.items} {T.common.items}</span><b>{inr(r.amount)}</b></div>)}</div>}
          </Card>
        ))}
    </div>
  );
}
