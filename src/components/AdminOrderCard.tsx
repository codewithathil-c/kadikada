import { Link } from "react-router-dom";
import { fmtDateTime, inr } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/StatusBadge";
import { T } from "@/lib/strings";
import type { Order } from "@/lib/types";

export function AdminOrderCard({ o, boyName }: { o: Order; boyName?: string }) {
  return (
    <Link to={`/admin/orders/${o.id}`}>
      <Card className="space-y-1 p-4 hover:border-brand">
        <div className="flex items-center justify-between"><span className="text-lg font-bold">{T.orders.number(o.order_no)}</span><StatusBadge s={o.status} /></div>
        <p className="text-sm font-medium">{o.customer_name} · {o.area_name}</p>
        <p className="line-clamp-1 text-sm text-black/60">{o.order_items?.map((i) => `${i.name} × ${i.qty}`).join(", ")}</p>
        <div className="flex items-center justify-between text-sm"><span className="text-black/60">{fmtDateTime(o.created_at)}{boyName ? ` · 🛵 ${boyName}` : ""}</span><b>{inr(o.total)}</b></div>
      </Card>
    </Link>
  );
}
