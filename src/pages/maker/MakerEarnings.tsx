import { useMemo, useState } from "react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDay, istDate, shortDay } from "@/lib/format";
import { Empty, ErrorBox, PageHead, SectionCard, Skeleton } from "@/components/ui/kit";
import { MiniBars } from "@/components/MiniBars";
import { PeriodTotals, sumPeriods } from "@/components/PeriodTotals";
import { T, dishName } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { OrderStatus, Unit } from "@/lib/types";

export interface EarnRow { day: string; maker_id: string; maker_name: string; items: number; amount: number }

interface SoldItemRow {
  order_status: OrderStatus;
  name: string;
  name_ml: string | null;
  qty: number;
  unit: Unit;
}

export default function MakerEarnings() {
  const today = istDate();
  const [selectedDay, setSelectedDay] = useState(today);

  const { data, loading, error, reload } = useData(
    async () => unwrap(await supabase.rpc("earnings_daily", { p_days: 62 })) as EarnRow[],
    [],
    ["orders"],
  );

  const { data: dayRows, loading: dayLoading } = useData(
    async () => unwrap(await supabase.rpc("maker_day", { p_date: selectedDay })) as SoldItemRow[],
    [selectedDay],
    ["orders", "order_items"],
  );

  const soldItems = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; unit: Unit }>();
    (dayRows ?? [])
      .filter((r) => r.order_status === "delivered")
      .forEach((r) => {
        const prev = map.get(r.name);
        if (prev) prev.qty += r.qty;
        else map.set(r.name, { name: dishName(r), qty: r.qty, unit: r.unit });
      });
    return [...map.values()].sort((a, b) => b.qty - a.qty);
  }, [dayRows]);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-9 w-44" />
        <Skeleton className="h-20" />
        <Skeleton className="h-44" />
      </div>
    );
  }
  if (error) return <ErrorBox message={error} retry={reload} />;

  const t = sumPeriods(data ?? [], (r) => Number(r.items));
  const days = Array.from({ length: 7 }, (_, i) => istDate(new Date(Date.now() - (6 - i) * 864e5)));
  const fmtItems = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

  return (
    <div className="space-y-4">
      <PageHead title="Items sold" />
      <PeriodTotals {...t} fmt={fmtItems} />

      {!data?.length ? (
        <Empty emoji="📦" title="No items sold yet" hint="Delivered items will appear here." />
      ) : (
        <>
          <SectionCard title={T.admin.last7}>
            <MiniBars
              data={days.map((d) => ({
                label: shortDay(d),
                value: data.filter((r) => r.day === d).reduce((a, r) => a + Number(r.items), 0),
              }))}
              format={(n) => String(n)}
            />
          </SectionCard>

          <SectionCard title={`Items on ${fmtDay(selectedDay)}`}>
            {dayLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
              </div>
            ) : !soldItems.length ? (
              <p className="py-3 text-center text-sm text-muted">No delivered items on this day.</p>
            ) : (
              <div className="divide-y divide-black/[0.06]">
                {soldItems.map((item) => (
                  <div key={item.name} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0 truncate font-semibold">
                      {item.name}
                      <span className="ml-1.5 text-xs font-normal text-muted">({T.unit[item.unit]})</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-0.5 text-sm font-extrabold text-brand">
                      {item.qty}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard title={T.earn.byDay}>
            <div className="divide-y divide-black/[0.06]">
              {data.slice(0, 31).map((r) => {
                const active = r.day === selectedDay;
                return (
                  <button
                    key={r.day}
                    type="button"
                    onClick={() => setSelectedDay(r.day)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-xl px-2 py-2.5 text-left transition",
                      active ? "bg-brand-50/70" : "hover:bg-black/[0.03]",
                    )}
                  >
                    <span className="font-semibold">{fmtDay(r.day)}</span>
                    <b className="text-base text-brand">{fmtItems(Number(r.items))}</b>
                  </button>
                );
              })}
            </div>
          </SectionCard>
        </>
      )}
      <p className="text-center text-xs text-muted">{T.earn.note}</p>
    </div>
  );
}
