import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Phone } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDateTime, fmtTime, inr, showPhone, telHref } from "@/lib/format";
import { Empty, ErrorBox, Loading, PageHead } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/StatusBadge";
import { OrderTimeline } from "@/components/OrderTimeline";
import { ReasonSheet } from "@/components/ReasonSheet";
import { T } from "@/lib/strings";
import type { Order, OrderEvent } from "@/lib/types";

export default function OrderDetail() {
  const { id } = useParams();
  const [cancelling, setCancelling] = useState(false);
  const { data, loading, error, reload } = useData(async () => {
    const o = unwrap(await supabase.from("orders").select("*, order_items(*)").eq("id", id!).maybeSingle()) as Order | null;
    if (!o) return null;
    const events = unwrap(await supabase.from("order_events").select("*").eq("order_id", id!).order("id")) as OrderEvent[];
    const contact = o.delivery_boy_id ? (unwrap(await supabase.rpc("order_delivery_contact", { p_order: id })) as { name: string; phone: string }[])[0] : null;
    return { o, events, contact };
  }, [id], ["orders", "order_events", "order_items"]);

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data) return <Empty emoji="🔍" title={T.orders.notFound} />;
  const { o, events, contact } = data;
  const active = !["delivered", "rejected", "cancelled"].includes(o.status);

  return (
    <div className="space-y-4">
      <PageHead title={T.orders.number(o.order_no)}><StatusBadge s={o.status} /></PageHead>

      {o.status === "rejected" && <div className="rounded-xl bg-red-50 p-3 text-red-900"><b>{T.orders.rejectedWhy}:</b> {o.reject_reason}</div>}
      {o.status === "cancelled" && <div className="rounded-xl bg-red-50 p-3 text-red-900"><b>{T.orders.cancelledWhy}:</b> {o.cancel_reason}</div>}
      {active && o.est_delivery && (
        <Card className="bg-brand p-4 text-white"><p className="text-sm opacity-90">{T.orders.estimated}</p><p className="text-3xl font-extrabold">{fmtTime(o.est_delivery)}</p></Card>
      )}
      {contact && active && (
        <Card className="flex items-center justify-between p-4">
          <div><p className="text-sm text-black/60">{T.orders.deliveryBoy}</p><p className="font-bold">{contact.name}</p><p className="text-sm">{showPhone(contact.phone)}</p></div>
          <a href={telHref(contact.phone)}><Button><Phone size={18} />{T.common.call}</Button></a>
        </Card>
      )}

      <Card className="p-4"><h2 className="mb-3 font-bold">{T.orders.timeline}</h2><OrderTimeline events={events} /></Card>

      <Card className="space-y-2 p-4">
        <h2 className="font-bold">{T.common.itemsTitle}</h2>
        {o.order_items?.map((i) => <div key={i.id} className="flex justify-between text-sm"><span>{i.name} × {i.qty}</span><span>{inr(i.price * i.qty)}</span></div>)}
        <div className="flex justify-between border-t border-black/10 pt-2 text-sm"><span>{T.common.subtotal}</span><span>{inr(o.subtotal)}</span></div>
        <div className="flex justify-between text-sm"><span>{T.common.delivery}</span><span>{inr(o.delivery_charge)}</span></div>
        <div className="flex justify-between font-bold"><span>{T.common.total} ({T.cart.cod})</span><span>{inr(o.total)}</span></div>
      </Card>

      <Card className="p-4 text-sm">
        <p className="font-bold">{T.orders.deliverTo}</p>
        <p>{[o.house, o.street, o.landmark, o.area_name].filter(Boolean).join(", ")}</p>
        {o.note && <p className="mt-2 text-black/70">{T.common.note}: {o.note}</p>}
        <p className="mt-2 text-xs text-black/50">{T.orders.placedAt} {fmtDateTime(o.created_at)}</p>
      </Card>

      {o.status === "placed" && <Button variant="outline" className="w-full border-red-300 text-red-700" onClick={() => setCancelling(true)}>{T.orders.cancel}</Button>}
      <ReasonSheet open={cancelling} onClose={() => setCancelling(false)} title={T.orders.cancel}
        onSubmit={async (r) => { const { error } = await supabase.rpc("cancel_order", { p_order: o.id, p_reason: r || null }); if (error) throw error; await reload(); }} />
      <Link to="/orders" className="block text-center text-sm text-brand underline">{T.orders.title}</Link>
    </div>
  );
}
