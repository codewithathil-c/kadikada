import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Banknote, ClipboardList, MessageCircle, Smartphone, Wallet } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useShop } from "@/lib/shop";
import { fmtDay, inr } from "@/lib/format";
import { waLink, ymdIST } from "@/lib/schedule";
import { Empty, ErrorBox, Input, PageHead, SectionCard, Skeleton, Stat } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { T } from "@/lib/strings";
import type { OrderStatus } from "@/lib/types";

interface Report {
  date: string; by_status: Partial<Record<OrderStatus, number>>; sales: number; booked: number; cash: number; upi: number; unpaid: number; not_delivered: number;
  items: { name: string; qty: number; value: number }[]; makers: { name: string; pieces: number; value: number }[]; slots: { name: string; orders: number }[];
}

/** End-of-day numbers: money, dishes, makers. */
export default function AdminReport() {
  const [sp, setSp] = useSearchParams();
  const { settings } = useShop();
  const date = sp.get("d") ?? ymdIST();
  const { data, loading, error, reload } = useData(async () => unwrap(await supabase.rpc("daily_report", { p_date: date })) as Report, [date], ["orders"]);
  const total = data ? Object.values(data.by_status).reduce((a, b) => a + (b ?? 0), 0) : 0;
  const share = data && [
    `kadiveetta · ${fmtDay(date)}`, `${T.report.booked}: ${inr(data.booked)}`, `${T.report.sales}: ${inr(data.sales)}`,
    `${T.report.cash}: ${inr(data.cash)} · ${T.report.upi}: ${inr(data.upi)}`, data.unpaid ? `${T.report.unpaid}: ${inr(data.unpaid)}` : "",
    "", ...data.items.map((i) => `${i.qty}× ${i.name}`), "", ...data.makers.map((m) => `${m.name}: ${m.pieces} · ${inr(m.value)}`),
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");

  return (
    <div className="space-y-4 md:mx-auto md:max-w-3xl">
      <PageHead title={T.report.title}><Input type="date" className="w-auto" value={date} onChange={(e) => e.target.value && setSp({ d: e.target.value })} /></PageHead>
      {loading ? <Skeleton className="h-64" /> : error ? <ErrorBox message={error} retry={reload} /> : !data || total === 0 ? <Empty emoji="📊" title={T.report.none} /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Stat icon={Wallet} tone="green" label={T.report.sales} value={inr(data.sales)} hint={`${T.report.booked} ${inr(data.booked)}`} />
            <Stat icon={Banknote} label={T.report.cash} value={inr(data.cash)} />
            <Stat icon={Smartphone} tone="blue" label={T.report.upi} value={inr(data.upi)} />
            <Stat icon={ClipboardList} label={T.admin.orders} value={total} />
            <Stat icon={AlertTriangle} tone={data.unpaid ? "amber" : "blue"} label={T.report.unpaid} value={inr(data.unpaid)} />
            <Stat icon={AlertTriangle} tone={data.not_delivered ? "red" : "blue"} label={T.report.notDelivered} value={data.not_delivered} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <SectionCard title={T.report.items}>
              <div className="divide-y divide-black/[0.06] text-sm">{data.items.map((i) => <div key={i.name} className="flex justify-between gap-3 py-2"><span><b>{i.qty}×</b> {i.name}</span><span className="font-semibold">{inr(i.value)}</span></div>)}</div>
            </SectionCard>
            <SectionCard title={T.report.makers}>
              <div className="divide-y divide-black/[0.06] text-sm">{data.makers.map((m) => <div key={m.name} className="flex justify-between gap-3 py-2"><span className="font-semibold">{m.name}<span className="block text-xs font-normal text-muted">{m.pieces} {T.report.pieces}</span></span><b>{inr(m.value)}</b></div>)}</div>
            </SectionCard>
            <SectionCard title={T.report.slots}>
              <div className="divide-y divide-black/[0.06] text-sm">{data.slots.map((s) => <div key={s.name} className="flex justify-between py-2"><span>{s.name}</span><b>{s.orders}</b></div>)}</div>
            </SectionCard>
            <SectionCard title={T.report.statuses}>
              <div className="divide-y divide-black/[0.06] text-sm">{(Object.entries(data.by_status) as [OrderStatus, number][]).map(([k, n]) => <div key={k} className="flex justify-between py-2"><span>{T.status[k]}</span><b>{n}</b></div>)}</div>
            </SectionCard>
          </div>
          {share && <a href={waLink(settings?.whatsapp ?? null, share)} target="_blank" rel="noreferrer" className="block"><Button variant="outline" size="lg" className="w-full"><MessageCircle size={18} />{T.report.share}</Button></a>}
        </>
      )}
    </div>
  );
}
