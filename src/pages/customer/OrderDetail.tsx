import { useParams } from "react-router-dom";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { Empty, ErrorBox, Skeleton } from "@/components/ui/kit";
import { OrderView, type OrderData } from "@/components/order/OrderView";
import { T } from "@/lib/strings";

/** A logged-in customer's order: same view as the guest tracking link, with live updates. */
export default function OrderDetail() {
  const { id } = useParams();
  const { data, loading, error, reload } = useData(async () => {
    const r = unwrap(await supabase.from("orders").select("id, guest_token").eq("id", id!).maybeSingle()) as { id: string; guest_token: string } | null;
    if (!r) return null;
    const d = unwrap(await supabase.rpc("track_order", { p_token: r.guest_token })) as OrderData | null;
    return d ? { ...d, order: { ...d.order, id: r.id } } : null;
  }, [id], ["orders", "order_events", "order_items"]);

  if (loading) return <div className="space-y-4"><Skeleton className="h-52 rounded-3xl" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data) return <Empty emoji="🔍" title={T.orders.notFound} />;
  return <OrderView data={data} onCancel={async (r) => { unwrap(await supabase.rpc("cancel_order", { p_order: data.order.id, p_reason: r || null })); await reload(); }} />;
}
