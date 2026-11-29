import { useState } from "react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { Empty, ErrorBox, Input, Loading, PageHead, Tabs } from "@/components/ui/kit";
import { AdminOrderCard } from "@/components/AdminOrderCard";
import { T } from "@/lib/strings";
import type { Order, OrderStatus } from "@/lib/types";

const GROUPS: { key: string; label: string; match: (s: OrderStatus) => boolean }[] = [
  { key: "all", label: T.common.all, match: () => true },
  { key: "new", label: T.status.placed, match: (s) => s === "placed" },
  { key: "active", label: T.admin.active, match: (s) => ["accepted", "preparing", "ready", "picked_up"].includes(s) },
  { key: "done", label: T.status.delivered, match: (s) => s === "delivered" },
  { key: "closed", label: T.admin.rejectedCancelled, match: (s) => s === "rejected" || s === "cancelled" },
];

export default function AdminOrders() {
  const [g, setG] = useState("all");
  const [q, setQ] = useState("");
  const { data, loading, error, reload } = useData(async () =>
    unwrap(await supabase.from("orders").select("*, order_items(*), boy:profiles!delivery_boy_id(name)").order("created_at", { ascending: false }).limit(200)) as (Order & { boy: { name: string } | null })[],
    [], ["orders", "order_items"]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const grp = GROUPS.find((x) => x.key === g)!;
  const s = q.trim().toLowerCase().replace("#", "");
  const rows = data!.filter((o) => grp.match(o.status) && (!s || String(o.order_no).includes(s) || o.customer_name.toLowerCase().includes(s) || o.customer_phone.includes(s)));
  return (
    <div className="space-y-3">
      <PageHead title={T.admin.orders} />
      <Input placeholder={T.admin.searchOrders} value={q} onChange={(e) => setQ(e.target.value)} />
      <Tabs value={g} onChange={setG} items={GROUPS.map((x) => ({ key: x.key, label: x.label, count: data!.filter((o) => x.match(o.status)).length }))} />
      {rows.length === 0 ? <Empty emoji="🧾" title={T.admin.noOrders} /> : <div className="grid gap-3 md:grid-cols-2">{rows.map((o) => <AdminOrderCard key={o.id} o={o} boyName={o.boy?.name} />)}</div>}
    </div>
  );
}
