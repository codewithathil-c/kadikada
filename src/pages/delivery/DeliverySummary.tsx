import { useState } from "react";
import { Gift, TrendingUp } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDay, inr, istDate, shortDay } from "@/lib/format";
import { ymdIST } from "@/lib/schedule";
import { Empty, ErrorBox, Skeleton } from "@/components/ui/kit";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";

export interface DayRow { day: string; boy_id: string; boy_name: string; deliveries: number; cash: number; unsettled: number }

type Period = "today" | "week" | "twoWeeks";

export default function DeliverySummary() {
  const [period, setPeriod] = useState<Period>("today");
  const { data, loading, error, reload } = useData(
    async () => unwrap(await supabase.rpc("delivery_daily", { p_days: 14 })) as DayRow[],
    [],
    ["orders"],
  );

  if (loading) {
    return (
      <div className="space-y-4 md:mx-auto md:max-w-xl">
        <Skeleton className="h-9 w-40" />
        <div className="grid grid-cols-3 gap-2.5"><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-20 rounded-2xl" /></div>
        <Skeleton className="h-56 rounded-3xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }
  if (error) return <ErrorBox message={error} retry={reload} />;

  const rows = data ?? [];
  const todayYmd = istDate();
  const today = rows.find((r) => r.day === todayYmd);
  const weekCutoff = ymdIST(-6);
  const weekRows = rows.filter((r) => r.day >= weekCutoff);
  const weekCash = weekRows.reduce((a, r) => a + Number(r.cash), 0);
  const totalCash = rows.reduce((a, r) => a + Number(r.cash), 0);
  const owed = rows.reduce((a, r) => a + Number(r.unsettled), 0);

  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = ymdIST(i - 6);
    const match = rows.find((r) => r.day === d);
    return {
      day: d,
      label: shortDay(d).slice(0, 3),
      value: Number(match?.cash ?? 0),
      deliveries: Number(match?.deliveries ?? 0),
    };
  });
  const maxVal = Math.max(1, ...last7.map((d) => d.value));

  const periods: { key: Period; label: string; value: string }[] = [
    { key: "today", label: "Today", value: inr(today?.cash ?? 0) },
    { key: "week", label: "Last 7 days", value: inr(weekCash) },
    { key: "twoWeeks", label: "Last 14 days", value: inr(totalCash) },
  ];

  return (
    <div className="space-y-4 md:mx-auto md:max-w-xl">
      <h1 className="text-2xl font-extrabold tracking-tight">My earnings</h1>

      <div className="grid grid-cols-3 gap-2.5">
        {periods.map((p) => {
          const active = period === p.key;
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              className={cn(
                "rounded-2xl border p-3.5 text-center transition shadow-card",
                active ? "border-brand bg-brand text-white" : "border-black/[0.06] bg-white text-ink hover:bg-black/[0.02]",
              )}
            >
              <p className={cn("text-xs font-semibold", active ? "text-white/90" : "text-muted")}>{p.label}</p>
              <p className={cn("mt-1 text-base font-extrabold", active ? "text-white" : "text-brand")}>{p.value}</p>
            </button>
          );
        })}
      </div>

      <div className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold">Last 7 days</h2>
          <span className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold",
            owed > 0 ? "bg-amber-50 text-amber-900" : "bg-green-50 text-green-700",
          )}>
            <Gift size={13} />
            {owed > 0 ? `${inr(owed)} ${T.delivery.toHandOver}` : T.delivery.settled}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-7 items-end gap-2 pt-5">
          {last7.map((b, i) => {
            const isToday = i === last7.length - 1;
            const pct = b.value > 0 ? Math.max(18, Math.round((b.value / maxVal) * 100)) : 12;
            return (
              <div key={b.day} className="flex flex-col items-center gap-1.5">
                <div className="flex h-36 w-full flex-col items-center justify-end">
                  {isToday && b.value > 0 && (
                    <span className="mb-1 text-[11px] font-extrabold text-brand">{Math.round(b.value)}</span>
                  )}
                  <div
                    title={`${fmtDay(b.day)}: ${inr(b.value)} (${b.deliveries} ${T.delivery.deliveries})`}
                    style={{ height: `${pct}%` }}
                    className={cn(
                      "w-full max-w-[38px] rounded-t-xl transition-all",
                      isToday ? "bg-brand" : "bg-brand/25",
                    )}
                  />
                </div>
                <span className={cn("text-xs", isToday ? "font-extrabold text-ink" : "font-medium text-muted")}>{b.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {!rows.length ? (
        <Empty emoji="📋" title={T.delivery.noHistory} />
      ) : (
        <div className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-card">
          <h2 className="mb-2 text-base font-extrabold">Day by day</h2>
          <div className="divide-y divide-black/[0.06]">
            {rows.map((r) => (
              <div key={r.day} className="flex items-center gap-3 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand">
                  <TrendingUp size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink">{fmtDay(r.day)}</p>
                  <p className="text-xs text-muted">
                    {r.deliveries} {T.delivery.deliveries}
                    {Number(r.unsettled) > 0 ? ` · ${inr(r.unsettled)} ${T.delivery.toHandOver}` : ` · ${T.delivery.settled}`}
                  </p>
                </div>
                <span className="shrink-0 text-base font-extrabold text-ink">{inr(r.cash)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
