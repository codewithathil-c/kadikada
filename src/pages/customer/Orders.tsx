import { Link, useNavigate } from "react-router-dom";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { fmtDateTime, inr } from "@/lib/format";
import { Empty, ErrorBox, Loading, PageHead, useToast } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/StatusBadge";
import { T } from "@/lib/strings";
import type { Order } from "@/lib/types";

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

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  return (
    <div className="space-y-3">
      <PageHead title={T.orders.title} />
      {!data?.length ? <Empty emoji="🧾" title={T.orders.emptyTitle} hint={T.orders.emptyHint}><Link to="/"><Button>{T.cart.browse}</Button></Link></Empty> :
        data.map((o) => (
          <Card key={o.id} className="space-y-2 p-4">
            <Link to={`/orders/${o.id}`} className="block space-y-1">
              <div className="flex items-center justify-between"><span className="font-bold">{T.orders.number(o.order_no)}</span><StatusBadge s={o.status} /></div>
              <p className="text-sm text-black/70">{o.order_items?.map((i) => `${i.name} × ${i.qty}`).join(", ")}</p>
              <div className="flex justify-between text-sm"><span className="text-black/50">{fmtDateTime(o.created_at)}</span><b>{inr(o.total)}</b></div>
            </Link>
            <Button variant="outline" size="sm" onClick={() => again(o)}>{T.orders.again}</Button>
          </Card>
        ))}
    </div>
  );
}
