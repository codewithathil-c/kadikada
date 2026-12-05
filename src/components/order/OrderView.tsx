import { useState } from "react";
import { ChevronDown, Clock, MapPin, MessageCircle, Phone, Wallet } from "lucide-react";
import { fmtDateTime, fmtTime, inr, showPhone, telHref } from "@/lib/format";
import { dayName, slotWindow, todayAt, waLink, ymdIST } from "@/lib/schedule";
import { useShop } from "@/lib/shop";
import { Avatar } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { OrderTimeline } from "@/components/OrderTimeline";
import { OrderProgress } from "@/components/OrderProgress";
import { ReasonSheet } from "@/components/ReasonSheet";
import { UpiPay } from "@/components/UpiPay";
import { T, dishName } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Order, OrderEvent, OrderStatus, Prep, Unit } from "@/lib/types";

export interface ViewItem { id?: string; name: string; name_ml?: string | null; qty: number; price: number; unit: Unit; maker_name?: string | null; prep?: Prep }
export interface OrderData { order: Omit<Order, "order_items">; items: ViewItem[]; events: OrderEvent[]; boy: { name: string; phone: string } | null }

const EMOJI: Record<OrderStatus, string> = { placed: "🧾", confirmed: "✅", cooking: "👩‍🍳", ready: "🛍️", picked_up: "📦", out_for_delivery: "🛵", delivered: "🎉",
  rejected: "😔", cancelled: "✖️", not_delivered: "📵", refunded: "↩️" };
const BAD: OrderStatus[] = ["rejected", "cancelled", "not_delivered", "refunded"];
const BG: Partial<Record<OrderStatus, string>> = { delivered: "from-green-700 to-green-900", rejected: "from-red-700 to-red-900", cancelled: "from-red-700 to-red-900",
  not_delivered: "from-red-700 to-red-900", refunded: "from-stone-600 to-stone-800" };

/** Everything a customer sees about one order. Used by the logged-in order page and the guest tracking link. */
export function OrderView({ data, onCancel }: { data: OrderData; onCancel: (reason: string) => Promise<void> }) {
  const { settings, slots } = useShop();
  const [cancelling, setCancelling] = useState(false);
  const { order: o, items, events, boy } = data;
  const assigned = !!boy || !!o.delivery_boy_id;
  const displayStatus: OrderStatus =
    assigned && (o.status === "placed" || o.status === "confirmed" || o.status === "cooking") ? "ready" : o.status;
  const [title, sub] = T.orders.hero[displayStatus];
  const reason = o.reject_reason ?? (o.status === "cancelled" ? o.cancel_reason : o.status === "not_delivered" ? o.not_delivered_reason : o.status === "refunded" ? o.refund_reason : null);
  const active = !["delivered", ...BAD].includes(o.status);
  const cut = slots.find((s) => s.id === o.slot_id || s.name === o.slot_name)?.cutoff_time ?? null;
  const canCancel = o.status === "placed" && !assigned && (o.delivery_date > ymdIST() || (o.delivery_date === ymdIST() && (!cut || Date.now() < todayAt(cut).getTime())));
  const cookedEv = [...events].reverse().find((e) => e.status === "ready");
  const makers = [...new Set(items.map((i) => i.maker_name).filter(Boolean))].join(", ");
  const when = `${dayName(o.delivery_date, { today: T.today.today, tomorrow: T.today.tomorrow })}, ${slotWindow(o)}`;
  const upiDue = settings?.upi_id && o.payment === "upi_now" && o.payment_status === "unpaid" && !BAD.includes(o.status);

  return (
    <div className="space-y-4 pb-6">
      <section className={cn("overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white shadow-float", BG[o.status] ?? "from-brand to-[#b91c3b]")}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">{T.orders.number(o.order_no)}</p>
            <h1 className="mt-1 text-2xl font-extrabold leading-tight tracking-tight">{title}</h1>
            <p className="mt-1 text-sm text-white/85">{reason || sub}</p>
          </div>
          <span aria-hidden className="text-5xl leading-none">{EMOJI[displayStatus]}</span>
        </div>
        {o.slot_start && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/15 px-4 py-2.5 backdrop-blur-sm">
            <Clock size={20} className="shrink-0" />
            <div><p className="text-xs font-medium text-white/80">{T.orders.slot}{o.slot_name ? ` · ${o.slot_name}` : ""}</p><p className="text-lg font-extrabold leading-tight">{when}</p></div>
          </div>
        )}
        {!BAD.includes(o.status) && <div className="mt-5"><OrderProgress status={o.status} assigned={assigned} /></div>}
      </section>

      {(cookedEv || makers) && (
        <Card className="flex items-center gap-3 p-4 text-sm">
          <span aria-hidden className="text-2xl">👩‍🍳</span>
          <div>{makers && <p className="font-bold">{T.orders.madeBy(makers)}</p>}{cookedEv && <p className="text-muted">{T.orders.cookedAt(fmtTime(cookedEv.created_at))}</p>}</div>
        </Card>
      )}

      {boy && active && (
        <Card className="flex items-center gap-3 p-4">
          <Avatar name={boy.name} className="h-12 w-12 text-lg" />
          <div className="min-w-0 flex-1"><p className="text-xs font-medium text-muted">{T.orders.partnerRole}</p><p className="truncate font-bold">{boy.name}</p><p className="text-sm text-muted">{showPhone(boy.phone)}</p></div>
          <a href={telHref(boy.phone)} aria-label={`${T.common.call} ${boy.name}`}><Button variant="success" size="icon" className="h-12 w-12"><Phone size={20} /></Button></a>
        </Card>
      )}

      {upiDue && <UpiPay upiId={settings!.upi_id!} name={settings!.upi_name} amount={Number(o.total)} note={`kadiveetta order ${o.order_no}`} />}

      <Card className="space-y-2.5 p-4">
        <h2 className="font-extrabold">{T.orders.summary}</h2>
        {items.map((i, k) => <div key={i.id ?? k} className="flex justify-between gap-3 text-[15px]"><span><span className="font-bold">{i.qty}×</span> {dishName(i)}</span><span className="font-semibold">{inr(i.price * i.qty)}</span></div>)}
        <div className="space-y-1.5 border-t border-dashed border-black/15 pt-3 text-sm">
          <div className="flex justify-between text-muted"><span>{T.cart.itemTotal}</span><span>{inr(o.subtotal)}</span></div>
          <div className="flex justify-between text-muted"><span>{T.cart.deliveryFee}</span><span>{inr(o.delivery_charge)}</span></div>
          <div className="flex justify-between text-base font-extrabold"><span>{T.cart.toPay}</span><span>{inr(o.total)}</span></div>
          <p className="flex items-center gap-1.5 pt-1 text-xs text-muted"><Wallet size={14} />{T.pay.method[o.payment]} ·
            <span className={cn("font-bold", o.payment_status === "paid" ? "text-leaf" : "")}>{o.paid_via && o.payment_status === "paid" ? `${T.orders.payStatus.paid} (${T.pay.paidVia[o.paid_via]})` : T.orders.payStatus[o.payment_status]}</span></p>
        </div>
      </Card>

      <Card className="flex gap-3 p-4 text-sm">
        <MapPin size={20} className="mt-0.5 shrink-0 text-brand" />
        <div><p className="font-extrabold">{T.orders.deliverTo}</p><p className="text-muted">{o.customer_name} · {[o.house, o.street, o.landmark, o.area_name].filter(Boolean).join(", ")}</p>
          {o.note && <p className="mt-1.5 rounded-lg bg-black/[0.04] px-2.5 py-1.5">“{o.note}”</p>}
          <p className="mt-1.5 text-xs text-muted">{T.orders.placedAt} {fmtDateTime(o.created_at)}</p></div>
      </Card>

      <details className="group rounded-2xl border border-black/[0.06] bg-white shadow-card">
        <summary className="flex cursor-pointer list-none items-center justify-between p-4 font-extrabold [&::-webkit-details-marker]:hidden">{T.orders.timeline}<ChevronDown size={20} className="transition group-open:rotate-180" /></summary>
        <div className="px-4 pb-2"><OrderTimeline events={events} /></div>
      </details>

      {settings?.whatsapp && (
        <a href={waLink(settings.whatsapp, `Hi! About my order #${o.order_no}`)} target="_blank" rel="noreferrer" className="block">
          <Button variant="outline" size="lg" className="w-full"><MessageCircle size={18} />WhatsApp</Button>
        </a>
      )}
      {canCancel && (
        <div className="space-y-2 pt-1"><Button variant="outline" size="lg" className="w-full border-red-300 text-red-800 hover:bg-red-50" onClick={() => setCancelling(true)}>{T.orders.cancel}</Button>
          {cut && <p className="text-center text-xs text-muted">{T.orders.cancelUntil(fmtTime(todayAt(cut).toISOString()))}</p>}</div>
      )}
      <ReasonSheet open={cancelling} onClose={() => setCancelling(false)} title={T.orders.cancel} onSubmit={onCancel} />
    </div>
  );
}
