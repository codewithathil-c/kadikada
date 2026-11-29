import { useState } from "react";
import { Link } from "react-router-dom";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useShop } from "@/lib/shop";
import { inr, startOfTodayIST } from "@/lib/format";
import { Empty, ErrorBox, Loading, PageHead, Switch, Tabs, useAction } from "@/components/ui/kit";
import { Card } from "@/components/ui/card";
import { AdminOrderCard } from "@/components/AdminOrderCard";
import { T } from "@/lib/strings";
import type { Order, OrderStatus } from "@/lib/types";

const STATUSES: OrderStatus[] = ["placed", "accepted", "preparing", "ready", "picked_up", "delivered", "rejected", "cancelled"];

export default function Dashboard() {
  const { settings, reload: reloadShop } = useShop();
  const [filter, setFilter] = useState<"all" | OrderStatus>("all");
  const { run } = useAction();
  const { data, loading, error, reload } = useData(async () => {
    const orders = unwrap(await supabase.from("orders").select("*, order_items(*), boy:profiles!delivery_boy_id(name)").gte("created_at", startOfTodayIST().toISOString()).order("created_at", { ascending: false })) as (Order & { boy: { name: string } | null })[];
    const pending = unwrap(await supabase.from("food_items").select("id", { count: "exact", head: false }).eq("approval", "pending")) as { id: string }[];
    return { orders, pending: pending.length };
  }, [], ["orders", "order_items", "food_items"]);

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const orders = data!.orders;
  const count = (s: OrderStatus) => orders.filter((o) => o.status === s).length;
  const sales = orders.filter((o) => !["rejected", "cancelled"].includes(o.status)).reduce((a, o) => a + o.total, 0);
  const shown = filter === "all" ? orders : orders.filter((o) => o.status === filter);

  return (
    <div className="space-y-4">
      <PageHead title={T.admin.dashboard} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="p-4"><p className="text-sm text-black/60">{T.admin.salesToday}</p><p className="text-2xl font-extrabold text-brand">{inr(sales)}</p></Card>
        <Card className="p-4"><p className="text-sm text-black/60">{T.admin.ordersToday}</p><p className="text-2xl font-extrabold">{orders.length}</p></Card>
        <Link to="/admin/items" className="contents"><Card className="p-4"><p className="text-sm text-black/60">{T.admin.waitingApproval}</p><p className={`text-2xl font-extrabold ${data!.pending ? "text-red-600" : ""}`}>{data!.pending}</p></Card></Link>
        <Card className="flex flex-col justify-between gap-2 p-4">
          <p className="text-sm text-black/60">{T.admin.shopStatus}</p>
          <Switch checked={!!settings?.is_open} label={settings?.is_open ? T.admin.shopOpen : T.admin.shopClosed}
            onChange={(v) => run(async () => { const { error } = await supabase.from("shop_settings").update({ is_open: v }).eq("id", 1); if (error) throw error; reloadShop(); })} />
        </Card>
      </div>

      <Tabs value={filter} onChange={setFilter} items={[{ key: "all", label: T.common.all, count: orders.length },
        ...STATUSES.filter((s) => count(s) > 0).map((s) => ({ key: s, label: T.status[s], count: count(s) }))]} />

      {shown.length === 0 ? <Empty emoji="🧺" title={T.admin.noOrdersToday} hint={T.admin.noOrdersHint} /> : (
        <div className="grid gap-3 md:grid-cols-2">{shown.map((o) => <AdminOrderCard key={o.id} o={o} boyName={o.boy?.name} />)}</div>
      )}
    </div>
  );
}
