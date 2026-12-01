import { Link } from "react-router-dom";
import { Bike } from "lucide-react";
import { inr, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/StatusBadge";
import { T } from "@/lib/strings";
import type { Order, OrderStatus } from "@/lib/types";

const accent: Record<OrderStatus, string> = {
  placed: "border-l-amber-500", confirmed: "border-l-blue-500", cooking: "border-l-orange-500", ready: "border-l-green-600",
  picked_up: "border-l-indigo-500", out_for_delivery: "border-l-indigo-500", delivered: "border-l-green-700", rejected: "border-l-red-500", cancelled: "border-l-red-500",
  not_delivered: "border-l-red-600", refunded: "border-l-gray-400",
};

export function AdminOrderCard({ o, boyName, compact }: { o: Order; boyName?: string; compact?: boolean }) {
  const needsBoy = !boyName && ["confirmed", "cooking", "ready"].includes(o.status);
  return (
    <Link to={`/admin/orders/${o.id}`} className="block">
      <div className={cn("rounded-2xl border border-black/[0.06] border-l-4 bg-white p-3.5 shadow-card transition hover:shadow-float active:scale-[0.99]", accent[o.status])}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2"><span className="whitespace-nowrap text-base font-extrabold">#{o.order_no}</span><span className="whitespace-nowrap text-xs text-muted">{timeAgo(o.created_at)}</span></div>
          {!compact && <StatusBadge s={o.status} />}
        </div>
        <p className="mt-1 text-sm font-semibold">{o.customer_name} <span className="font-normal text-muted">· {o.area_name}{o.slot_name && ` · ${o.slot_name}`}</span>
          {o.source !== "web" && <span className="ml-1.5 rounded bg-black/5 px-1.5 text-[11px] font-bold text-muted">{o.source === "whatsapp" ? T.newOrder.whatsapp : T.ops.phoneOrder}</span>}</p>
        <p className="mt-0.5 line-clamp-1 text-sm text-muted">{o.order_items?.map((i) => `${i.qty}× ${i.name}`).join(", ")}</p>
        <div className="mt-2 flex items-center justify-between text-sm">
          <span><b>{inr(o.total)}</b> <span className={cn("text-xs font-semibold", o.payment_status === "paid" ? "text-leaf" : "text-muted")}>· {o.payment_status === "paid" ? T.orders.payStatus.paid : T.pay.method[o.payment]}</span></span>
          {boyName ? <span className="flex items-center gap-1 text-muted"><Bike size={14} />{boyName}</span>
            : needsBoy ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">{T.admin.assign}</span> : null}
        </div>
      </div>
    </Link>
  );
}
