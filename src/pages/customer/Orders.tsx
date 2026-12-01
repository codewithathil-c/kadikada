import { Link, useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { fmtDateTime, inr } from "@/lib/format";
import { dayName, slotWindow } from "@/lib/schedule";
import { savedOrders } from "@/lib/myorders";
import type { OrderData } from "@/components/order/OrderView";
import { Empty, ErrorBox, PageHead, Skeleton, useToast } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/StatusBadge";
import { T } from "@/lib/strings";
import type { Order } from "@/lib/types";

const isActive = (o: Pick<Order, "status">) => !["delivered", "rejected", "cancelled", "not_delivered", "refunded"].includes(o.status);
const when = (o: Pick<Order, "delivery_date" | "slot_start" | "slot_end">) => `${dayName(o.delivery_date, { today: T.today.today, tomorrow: T.today.tomorrow })}, ${slotWindow(o)}`;

/** Guests: orders placed on this phone, looked up by their private links. */
function GuestOrders() {
  const saved = savedOrders().slice(0, 15);
  const { data, loading } = useData(async () => {
    const all = await Promise.all(saved.map(async (s) => { const r = await supabase.rpc("track_order", { p_token: s.token }); return r.data ? { token: s.token, d: r.data as OrderData } : null; }));
    return all.filter((x): x is { token: string; d: OrderData } => !!x);
  }, []);
  if (loading) return <div className="space-y-3"><Skeleton className="h-9 w-40" /><Skeleton className="h-28" /></div>;
  return (
    <div className="space-y-4">
      <PageHead title={T.orders.title} />
      {!data?.length ? <Empty emoji="🧾" title={T.orders.emptyTitle} hint={T.orders.guestHint}><Link to="/"><Button size="lg">{T.cart.browse}</Button></Link></Empty> : (
        <section className="space-y-3">
          <p className="text-sm text-muted">{T.orders.guestHint}</p>
          {data.map(({ token, d }) => (
            <Link key={token} to={`/track/${token}`} className="block">
              <Card className={`space-y-2 p-4 ${isActive(d.order) ? "border-brand/40 bg-brand-50/60" : ""}`}>
                <div className="flex items-center justify-between"><span className="text-lg font-extrabold">{T.orders.number(d.order.order_no)}</span><StatusBadge s={d.order.status} /></div>
                <p className="line-clamp-2 text-sm text-ink/80">{d.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</p>
                <div className="flex items-center justify-between text-sm"><span className="font-bold">{inr(d.order.total)} <span className="font-medium text-muted">· {when(d.order)}</span></span><ChevronRight size={18} className="text-brand" /></div>
              </Card>
            </Link>
          ))}
        </section>
      )}
      <Link to="/login" className="block text-center text-sm font-bold text-brand">{T.orders.login}</Link>
    </div>
  );
}

export default function Orders() {
  const { session } = useAuth();
  return session ? <MyOrders /> : <GuestOrders />;
}

function MyOrders() {
  const { session } = useAuth();
  const cart = useCart();
  const nav = useNavigate();
  const toast = useToast();
  const { data, loading, error, reload } = useData(async () =>
    unwrap(await supabase.from("orders").select("*, order_items(*)").eq("customer_id", session!.user.id).order("created_at", { ascending: false }).limit(50)) as Order[],
    [session?.user.id], ["orders"]);

  const again = (o: Order) => {
    const l: Record<string, number> = {};
    o.order_items?.forEach((i) => { if (i.item_id) l[i.item_id] = i.qty; });
    cart.replace(l); toast(T.orders.addedToCart); nav("/cart");
  };

  if (loading) return <div className="space-y-3"><Skeleton className="h-9 w-40" /><Skeleton className="h-36" /><Skeleton className="h-28" /></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const live = data?.filter(isActive) ?? [], past = data?.filter((o) => !isActive(o)) ?? [];
  if (!data?.length) return <><PageHead title={T.orders.title} /><Empty emoji="🧾" title={T.orders.emptyTitle} hint={T.orders.emptyHint}><Link to="/"><Button size="lg">{T.cart.browse}</Button></Link></Empty></>;

  const items = (o: Order) => o.order_items?.map((i) => `${i.qty}× ${i.name}`).join(", ");
  return (
    <div className="space-y-6">
      <PageHead title={T.orders.title} />
      {live.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-muted">{T.orders.inProgress}</h2>
          {live.map((o) => (
            <Link key={o.id} to={`/orders/${o.id}`} className="block">
              <Card className="space-y-2.5 border-brand/40 bg-brand-50/60 p-4">
                <div className="flex items-center justify-between"><span className="text-lg font-extrabold">{T.orders.number(o.order_no)}</span><StatusBadge s={o.status} /></div>
                <p className="line-clamp-2 text-sm text-ink/80">{items(o)}</p>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">{inr(o.total)}<span className="ml-2 font-medium text-muted">· {when(o)}</span></span>
                  <span className="flex items-center text-sm font-bold text-brand">{T.orders.track}<ChevronRight size={18} /></span>
                </div>
              </Card>
            </Link>
          ))}
        </section>
      )}
      {past.length > 0 && (
        <section className="space-y-3">
          {live.length > 0 && <h2 className="text-sm font-extrabold uppercase tracking-wide text-muted">{T.orders.past}</h2>}
          {past.map((o) => (
            <Card key={o.id} className="space-y-2.5 p-4">
              <Link to={`/orders/${o.id}`} className="block space-y-1.5">
                <div className="flex items-center justify-between"><span className="font-extrabold">{T.orders.number(o.order_no)}</span><StatusBadge s={o.status} /></div>
                <p className="line-clamp-2 text-sm text-muted">{items(o)}</p>
                <div className="flex justify-between text-sm"><span className="text-muted">{fmtDateTime(o.created_at)}</span><b>{inr(o.total)}</b></div>
              </Link>
              <Button variant="soft" size="sm" className="w-full" onClick={() => again(o)}>{T.orders.again}</Button>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
