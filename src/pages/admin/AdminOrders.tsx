import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { fmtDateTime, fmtDay, inr, timeAgo } from "@/lib/format";
import { Empty, ErrorBox, Input, PageHead, Skeleton, Tabs } from "@/components/ui/kit";
import { AdminOrderCard } from "@/components/AdminOrderCard";
import { StatusBadge } from "@/components/StatusBadge";
import { T } from "@/lib/strings";
import type { Order, OrderStatus } from "@/lib/types";

const GROUPS: { key: string; label: string; match: (s: OrderStatus) => boolean }[] = [
  { key: "all", label: T.common.all, match: () => true },
  { key: "new", label: T.status.placed, match: (s) => s === "placed" },
  { key: "active", label: T.admin.active, match: (s) => ["confirmed", "cooking", "ready", "picked_up", "out_for_delivery"].includes(s) },
  { key: "failed", label: T.status.not_delivered, match: (s) => s === "not_delivered" },
  { key: "done", label: T.status.delivered, match: (s) => s === "delivered" },
  { key: "closed", label: T.admin.rejectedCancelled, match: (s) => ["rejected", "cancelled", "refunded"].includes(s) },
];
type Row = Order & { boy: { name: string } | null };

export default function AdminOrders() {
  useTick(30000);
  const nav = useNavigate();
  const [g, setG] = useState("all");
  const [q, setQ] = useState("");
  const { data, loading, error, reload } = useData(async () =>
    unwrap(await supabase.from("orders").select("*, order_items(*), boy:profiles!delivery_boy_id(name)").order("created_at", { ascending: false }).limit(200)) as Row[],
    [], ["orders", "order_items"]);
  if (loading) return <div className="space-y-3"><Skeleton className="h-9 w-40" /><Skeleton className="h-12" /><Skeleton className="h-72" /></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const grp = GROUPS.find((x) => x.key === g)!;
  const s = q.trim().toLowerCase().replace("#", "");
  const rows = data!.filter((o) => grp.match(o.status) && (!s || String(o.order_no).includes(s) || o.customer_name.toLowerCase().includes(s) || o.customer_phone.includes(s)));
  return (
    <div className="space-y-3">
      <PageHead title={T.admin.orders} />
      <div className="relative"><Search className="pointer-events-none absolute left-3.5 top-3.5 text-black/55" size={20} /><Input className="pl-11" placeholder={T.admin.searchOrders} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Tabs value={g} onChange={setG} items={GROUPS.map((x) => ({ key: x.key, label: x.label, count: data!.filter((o) => x.match(o.status)).length }))} />
      {rows.length === 0 ? <Empty emoji="🧾" title={T.admin.noOrders} /> : (
        <>
          <div className="space-y-3 md:hidden">{rows.map((o) => <AdminOrderCard key={o.id} o={o} boyName={o.boy?.name} />)}</div>
          <div className="hidden overflow-hidden rounded-2xl border border-black/[0.06] bg-white shadow-card md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-black/[0.03] text-xs font-bold uppercase tracking-wide text-muted">
                <tr><th className="px-4 py-3">Order</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Items</th><th className="px-4 py-3">Delivery</th><th className="px-4 py-3">Boy</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06]">
                {rows.map((o) => (
                  <tr key={o.id} tabIndex={0} onClick={() => nav(`/admin/orders/${o.id}`)} onKeyDown={(e) => e.key === "Enter" && nav(`/admin/orders/${o.id}`)} className="cursor-pointer transition hover:bg-brand-50/50 focus:bg-brand-50/50">
                    <td className="px-4 py-3"><p className="font-extrabold">{T.orders.number(o.order_no)}</p><p className="text-xs text-muted" title={fmtDateTime(o.created_at)}>{timeAgo(o.created_at)}</p></td>
                    <td className="px-4 py-3"><p className="font-semibold">{o.customer_name}</p><p className="text-xs text-muted">{o.area_name}</p></td>
                    <td className="max-w-[240px] truncate px-4 py-3 text-muted">{o.order_items?.map((i) => `${i.qty}× ${i.name}`).join(", ")}</td>
                    <td className="px-4 py-3"><p className="font-semibold">{fmtDay(o.delivery_date)}</p><p className="text-xs text-muted">{o.slot_name}</p></td>
                    <td className="px-4 py-3">{o.boy?.name ?? <span className="text-muted">—</span>}</td>
                    <td className="px-4 py-3 text-right font-bold">{inr(o.total)}</td>
                    <td className="px-4 py-3"><StatusBadge s={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
