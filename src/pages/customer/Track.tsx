import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { saveOrder } from "@/lib/myorders";
import { Empty, ErrorBox, Skeleton } from "@/components/ui/kit";
import { OrderView, type OrderData } from "@/components/order/OrderView";
import { T } from "@/lib/strings";

const UUID = /^[0-9a-f-]{36}$/i;

/** Private order page for anyone holding the link (guests have no account). Refreshes every 20 seconds. */
export default function Track() {
  const { token = "" } = useParams();
  const { data, loading, error, reload } = useData(async () =>
    UUID.test(token) ? (unwrap(await supabase.rpc("track_order", { p_token: token })) as OrderData | null) : null, [token]);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && reload(), 20000);
    const v = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", v);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); };
  }, [reload]);
  useEffect(() => { if (data) saveOrder({ token, order_no: data.order.order_no, at: data.order.created_at }); }, [data?.order.order_no]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <div className="space-y-4"><Skeleton className="h-52 rounded-3xl" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data) return <Empty emoji="🔍" title={T.orders.notFound} />;
  return (
    <>
      <OrderView data={data} onCancel={async (r) => { unwrap(await supabase.rpc("cancel_guest_order", { p_token: token, p_reason: r || null })); await reload(); }} />
      <p className="pb-4 text-center text-xs text-muted">{T.orders.saveLink}</p>
    </>
  );
}
