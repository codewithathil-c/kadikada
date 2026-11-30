import { Link, useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { fmtDateTime, fmtTime, inr } from "@/lib/format";
import { Empty, ErrorBox, PageHead, Skeleton, useToast } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/StatusBadge";
import { T } from "@/lib/strings";
import type { Order } from "@/lib/types";

const isActive = (o: Order) => !["delivered", "rejected", "cancelled"].includes(o.status);

export default function Orders() {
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
                  <span className="text-sm font-bold">{inr(o.total)}{o.est_delivery && <span className="ml-2 font-medium text-muted">· {T.orders.arriveBy} {fmtTime(o.est_delivery)}</span>}</span>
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
