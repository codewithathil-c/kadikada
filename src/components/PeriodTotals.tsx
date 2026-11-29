import { inr, istDate, monthStartIST, weekStartIST } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { T } from "@/lib/strings";

export function sumPeriods<R extends { day: string }>(rows: R[], val: (r: R) => number) {
  const today = istDate(), w = weekStartIST(), m = monthStartIST();
  const s = (from: string) => rows.filter((r) => r.day >= from).reduce((a, r) => a + val(r), 0);
  return { today: s(today), week: s(w), month: s(m) };
}
export function PeriodTotals({ today, week, month, fmt = inr }: { today: number; week: number; month: number; fmt?: (n: number) => string }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {([[T.common.today, today], [T.common.week, week], [T.common.month, month]] as const).map(([l, v]) => (
        <Card key={l} className="p-3 text-center"><p className="text-xs text-black/60">{l}</p><p className="text-lg font-extrabold text-brand">{fmt(v)}</p></Card>
      ))}
    </div>
  );
}
