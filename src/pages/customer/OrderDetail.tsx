import { useState } from "react";
import { useParams } from "react-router-dom";
import { ChevronDown, MapPin, Phone } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDateTime, fmtTime, inr, showPhone, telHref } from "@/lib/format";
import { Avatar, Empty, ErrorBox, Skeleton } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { OrderTimeline } from "@/components/OrderTimeline";
import { OrderProgress } from "@/components/OrderProgress";
import { ReasonSheet } from "@/components/ReasonSheet";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Order, OrderEvent, OrderStatus } from "@/lib/types";

const EMOJI: Record<OrderStatus, string> = { placed: "🧾", accepted: "✅", preparing: "👩‍🍳", ready: "🛍️", picked_up: "🛵", delivered: "🎉", rejected: "😔", cancelled: "✖️" };
const BG: Partial<Record<OrderStatus, string>> = { delivered: "from-green-700 to-green-900", rejected: "from-red-700 to-red-900", cancelled: "from-red-700 to-red-900" };

export default function OrderDetail() {
  const { id } = useParams();
  const [cancelling, setCancelling] = useState(false);
  const { data, loading, error, reload } = useData(async () => {
    const o = unwrap(await supabase.from("orders").select("*, order_items(*)").eq("id", id!).maybeSingle()) as Order | null;
    if (!o) return null;
    const events = unwrap(await supabase.from("order_events").select("*").eq("order_id", id!).order("id")) as OrderEvent[];
    const rows = o.delivery_boy_id ? ((unwrap(await supabase.rpc("order_delivery_contact", { p_order: id })) ?? []) as { name: string; phone: string }[]) : [];
    const contact = rows[0] ?? null;   // may be empty: show the order anyway
    return { o, events, contact };
  }, [id], ["orders", "order_events", "order_items"]);

  if (loading) return <div className="space-y-4"><Skeleton className="h-52 rounded-3xl" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data) return <Empty emoji="🔍" title={T.orders.notFound} />;
  const { o, events, contact } = data;
  const active = !["delivered", "rejected", "cancelled"].includes(o.status);
  const [title, sub] = T.orders.hero[o.status];
  const reason = o.status === "rejected" ? o.reject_reason : o.status === "cancelled" ? o.cancel_reason : null;

  return (
    <div className="space-y-4 pb-6">
      <section className={cn("overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white shadow-float", BG[o.status] ?? "from-brand to-[#8f340c]")}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">{T.orders.number(o.order_no)}</p>
            <h1 className="mt-1 text-2xl font-extrabold leading-tight tracking-tight">{title}</h1>
            <p className="mt-1 text-sm text-white/85">{reason ? reason : sub}</p>
          </div>
          <span aria-hidden className="text-5xl leading-none">{EMOJI[o.status]}</span>
        </div>
        {active && o.est_delivery && (
          <div className="mt-4 rounded-2xl bg-white/15 px-4 py-2.5 backdrop-blur-sm">
            <p className="text-xs font-medium text-white/80">{T.orders.arriveBy}</p>
            <p className="text-2xl font-extrabold leading-tight">{fmtTime(o.est_delivery)}</p>
          </div>
        )}
        {o.status !== "rejected" && o.status !== "cancelled" && <div className="mt-5"><OrderProgress status={o.status} /></div>}
      </section>

      {contact && active && (
        <Card className="flex items-center gap-3 p-4">
          <Avatar name={contact.name} className="h-12 w-12 text-lg" />
          <div className="min-w-0 flex-1"><p className="text-xs font-medium text-muted">{T.orders.partnerRole}</p><p className="truncate font-bold">{contact.name}</p><p className="text-sm text-muted">{showPhone(contact.phone)}</p></div>
          <a href={telHref(contact.phone)} aria-label={`${T.common.call} ${contact.name}`}><Button variant="success" size="icon" className="h-12 w-12"><Phone size={20} /></Button></a>
        </Card>
      )}

      <Card className="space-y-2.5 p-4">
        <h2 className="font-extrabold">{T.orders.summary}</h2>
        {o.order_items?.map((i) => <div key={i.id} className="flex justify-between gap-3 text-[15px]"><span><span className="font-bold">{i.qty}×</span> {i.name}</span><span className="font-semibold">{inr(i.price * i.qty)}</span></div>)}
        <div className="space-y-1.5 border-t border-dashed border-black/15 pt-3 text-sm">
          <div className="flex justify-between text-muted"><span>{T.cart.itemTotal}</span><span>{inr(o.subtotal)}</span></div>
          <div className="flex justify-between text-muted"><span>{T.cart.deliveryFee}</span><span>{inr(o.delivery_charge)}</span></div>
          <div className="flex justify-between text-base font-extrabold"><span>{T.cart.toPay}</span><span>{inr(o.total)}</span></div>
          <p className="text-xs text-muted">{T.cart.cod}</p>
        </div>
      </Card>

      <Card className="flex gap-3 p-4 text-sm">
        <MapPin size={20} className="mt-0.5 shrink-0 text-brand" />
        <div><p className="font-extrabold">{T.orders.deliverTo}</p><p className="text-muted">{[o.house, o.street, o.landmark, o.area_name].filter(Boolean).join(", ")}</p>
          {o.note && <p className="mt-1.5 rounded-lg bg-black/[0.04] px-2.5 py-1.5">“{o.note}”</p>}
          <p className="mt-1.5 text-xs text-muted">{T.orders.placedAt} {fmtDateTime(o.created_at)}</p></div>
      </Card>

      <details className="group rounded-2xl border border-black/[0.06] bg-white shadow-card">
        <summary className="flex cursor-pointer list-none items-center justify-between p-4 font-extrabold [&::-webkit-details-marker]:hidden">{T.orders.timeline}<ChevronDown size={20} className="transition group-open:rotate-180" /></summary>
        <div className="px-4 pb-2"><OrderTimeline events={events} /></div>
      </details>

      {o.status === "placed" && (
        <div className="space-y-2 pt-1"><Button variant="outline" size="lg" className="w-full border-red-300 text-red-800 hover:bg-red-50" onClick={() => setCancelling(true)}>{T.orders.cancel}</Button><p className="text-center text-xs text-muted">{T.orders.cancelHint}</p></div>
      )}
      <ReasonSheet open={cancelling} onClose={() => setCancelling(false)} title={T.orders.cancel}
        onSubmit={async (r) => { const { error } = await supabase.rpc("cancel_order", { p_order: o.id, p_reason: r || null }); if (error) throw error; await reload(); }} />
    </div>
  );
}
