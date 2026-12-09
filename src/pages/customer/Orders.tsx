import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Calendar, CheckCircle2, ChevronRight, History, ReceiptText, RotateCw, Truck, XCircle } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { fmtDateTime, inr } from "@/lib/format";
import { dayName, slotWindow } from "@/lib/schedule";
import { savedOrders } from "@/lib/myorders";
import type { OrderData } from "@/components/order/OrderView";
import { ItemPhoto } from "@/components/ItemPhoto";
import { Empty, ErrorBox, Skeleton, useToast } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Order, OrderStatus, Tag } from "@/lib/types";

type OrdersTab = "past" | "ongoing" | "cancelled";

const isActive = (o: Pick<Order, "status">) =>
  !["delivered", "rejected", "cancelled", "not_delivered", "refunded"].includes(o.status);

const isCancelled = (o: Pick<Order, "status">) =>
  ["cancelled", "rejected", "not_delivered"].includes(o.status);

const when = (o: Pick<Order, "delivery_date" | "slot_start" | "slot_end">) =>
  `${dayName(o.delivery_date, { today: T.today.today, tomorrow: T.today.tomorrow })}, ${slotWindow(o)}`;

const formatItemsSummary = (items: { qty: number; name: string }[]) => {
  const totalQty = items.reduce((sum, i) => sum + i.qty, 0);
  const names = items.map((i) => i.name).join(", ");
  return `${totalQty} ${totalQty === 1 ? "item" : "items"} • ${names}`;
};

function OrdersTitle() {
  return (
    <div className="pt-1">
      <h1 className="text-[26px] font-extrabold tracking-tight text-ink">{T.orders.title}</h1>
      <p className="mt-0.5 text-sm text-muted">{T.orders.subtitle}</p>
      <div className="mt-2.5 h-[3px] w-10 rounded-full bg-brand" />
    </div>
  );
}

function OrderStatusPill({ status }: { status: OrderStatus }) {
  const base = "inline-flex shrink-0 items-center rounded-[20px] px-[10px] py-[5px] font-sans text-[13px] font-medium leading-none";
  if (status === "delivered") {
    return (
      <span className={cn(base, "gap-1 bg-emerald-50 text-emerald-700")}>
        <CheckCircle2 size={14} className="fill-emerald-600 text-white" />
        {T.status[status]}
      </span>
    );
  }
  if (status === "cancelled" || status === "rejected" || status === "not_delivered") {
    return (
      <span className={cn(base, "gap-1 bg-[#fff0f0] text-[#e53935]")}>
        <XCircle size={14} className="fill-[#e53935] text-white" />
        {T.status[status]}
      </span>
    );
  }
  if (status === "refunded") {
    return (
      <span className={cn(base, "gap-1.5 bg-stone-100 text-stone-700")}>
        <span className="h-2 w-2 rounded-full bg-stone-500" />
        {T.status[status]}
      </span>
    );
  }
  const activeStyle: Record<string, { pill: string; dot: string }> = {
    placed: { pill: "bg-[#FFECD9] text-[#C85A00]", dot: "bg-[#F97316]" },
    confirmed: { pill: "bg-sky-50 text-sky-700", dot: "bg-sky-500" },
    cooking: { pill: "bg-amber-50 text-amber-800", dot: "bg-amber-500" },
    ready: { pill: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
    picked_up: { pill: "bg-indigo-50 text-indigo-700", dot: "bg-indigo-500" },
    out_for_delivery: { pill: "bg-sky-50 text-sky-700", dot: "bg-sky-500" },
  };
  const s = activeStyle[status] ?? activeStyle.placed;
  return (
    <span className={cn(base, "gap-1.5", s.pill)}>
      <span className={cn("h-2 w-2 rounded-full", s.dot)} />
      {T.status[status]}
    </span>
  );
}

function OrderThumb({ url, tag }: { url: string | null; tag: Tag }) {
  return (
    <div className="h-[92px] w-[92px] shrink-0 overflow-hidden rounded-2xl bg-brand-50 shadow-sm sm:h-[100px] sm:w-[100px]">
      <ItemPhoto url={url} tag={tag} className="h-full w-full" />
    </div>
  );
}

function OrdersTabs({ tab, onChange }: { tab: OrdersTab; onChange: (t: OrdersTab) => void }) {
  const tabs: { id: OrdersTab; label: string; Icon: typeof History }[] = [
    { id: "past", label: T.orders.past, Icon: History },
    { id: "ongoing", label: "Ongoing", Icon: Truck },
    { id: "cancelled", label: T.status.cancelled, Icon: XCircle },
  ];
  return (
    <div className="no-scrollbar flex items-center gap-2 overflow-x-auto py-0.5">
      {tabs.map(({ id, label, Icon }) => {
        const active = tab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold transition active:scale-[0.98]",
              active
                ? "bg-gradient-to-r from-[#f05123] to-[#e84225] text-white shadow-[0_4px_12px_rgb(232_66_37/0.28)]"
                : "border border-black/[0.06] bg-white text-ink shadow-[0_2px_8px_rgb(0_0_0/0.04)] hover:bg-brand-50/40",
            )}
          >
            <Icon size={15} className="shrink-0" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface CardProps {
  to: string;
  orderNo: number;
  status: OrderStatus;
  itemsSummary: string;
  photoUrl: string | null;
  tag: Tag;
  dateText: string;
  total: number;
  onAgain?: () => void;
  actionLabel?: string;
}

function OrderCard({
  to,
  orderNo,
  status,
  itemsSummary,
  photoUrl,
  tag,
  dateText,
  total,
  onAgain,
  actionLabel = "View Details",
}: CardProps) {
  return (
    <div className="rounded-[20px] border border-black/[0.06] bg-white p-3 shadow-card transition hover:border-black/10">
      <div className="flex items-stretch gap-3">
        <Link to={to} className="shrink-0 self-center">
          <OrderThumb url={photoUrl} tag={tag} />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
          <Link to={to} className="block space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[17px] font-extrabold tracking-tight text-ink">
                {T.orders.number(orderNo)}
              </span>
              <OrderStatusPill status={status} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <p className="line-clamp-1 text-[13px] text-muted">{itemsSummary}</p>
                <span className="flex items-center gap-1.5 text-[13px] text-muted">
                  <Calendar size={13} className="shrink-0" />
                  <span className="truncate">{dateText}</span>
                </span>
              </div>
              <span className="shrink-0 text-[17px] font-normal text-ink">{inr(total)}</span>
            </div>
          </Link>
          <div className="flex items-center gap-2 pt-0.5">
            {onAgain && (
              <button
                type="button"
                onClick={onAgain}
                className="inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-brand/50 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-brand transition hover:bg-brand-50 active:scale-[0.98]"
              >
                <RotateCw size={12} className="shrink-0" />
                <span>{T.orders.again}</span>
              </button>
            )}
            <Link
              to={to}
              className="inline-flex shrink-0 items-center justify-center gap-0.5 whitespace-nowrap rounded-xl bg-brand-50 px-2.5 py-1.5 text-[12px] font-medium text-ink transition hover:bg-brand-100/70 active:scale-[0.98]"
            >
              <span>{actionLabel}</span>
              <ChevronRight size={13} className="shrink-0 text-ink/70" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function TabEmpty({ tab }: { tab: OrdersTab }) {
  const title =
    tab === "ongoing" ? "No ongoing orders" : tab === "cancelled" ? "No cancelled orders" : "No past orders";
  return <Empty icon={tab === "ongoing" ? <Truck className="h-8 w-8 text-brand" /> : undefined} image={tab === "ongoing" ? undefined : "/avatars/empty-orders.webp"} title={title} hint={T.orders.emptyHint} />;
}

/** Guests: orders placed on this phone, looked up by their private links. */
function GuestOrders() {
  const [tab, setTab] = useState<OrdersTab>("past");
  const saved = savedOrders().slice(0, 15);
  const { data, loading } = useData(async () => {
    const all = await Promise.all(
      saved.map(async (s) => {
        const r = await supabase.rpc("track_order", { p_token: s.token });
        return r.data ? { token: s.token, d: r.data as OrderData } : null;
      }),
    );
    return all.filter((x): x is { token: string; d: OrderData } => !!x);
  }, []);

  if (loading) {
    return (
      <div className="space-y-5">
        <OrdersTitle />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
      </div>
    );
  }

  const filtered = (data ?? []).filter(({ d }) =>
    tab === "ongoing" ? isActive(d.order) : tab === "cancelled" ? isCancelled(d.order) : !isActive(d.order),
  );

  return (
    <div className="space-y-5 pb-4">
      <OrdersTitle />
      {!data?.length ? (
        <Empty image="/avatars/empty-orders.webp" title={T.orders.emptyTitle} hint={T.orders.guestHint}>
          <Link to="/"><Button size="lg">{T.cart.browse}</Button></Link>
        </Empty>
      ) : (
        <div className="space-y-4">
          <OrdersTabs tab={tab} onChange={setTab} />
          <p className="text-sm text-muted">{T.orders.guestHint}</p>
          {filtered.length === 0 ? (
            <TabEmpty tab={tab} />
          ) : (
            <div className="space-y-3">
              {filtered.map(({ token, d }) => {
                const ongoing = isActive(d.order);
                return (
                  <OrderCard
                    key={token}
                    to={`/track/${token}`}
                    orderNo={d.order.order_no}
                    status={d.order.status}
                    itemsSummary={formatItemsSummary(d.items)}
                    photoUrl={null}
                    tag="non_veg"
                    dateText={ongoing ? when(d.order) : fmtDateTime(d.order.created_at)}
                    total={d.order.total}
                    actionLabel={ongoing ? T.orders.track : "View Details"}
                  />
                );
              })}
            </div>
          )}
        </div>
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
  const [tab, setTab] = useState<OrdersTab>("past");

  const { data, loading, error, reload } = useData(
    async () =>
      unwrap(
        await supabase
          .from("orders")
          .select("*, order_items(*, food_items(photo_url, tag))")
          .eq("customer_id", session!.user.id)
          .order("created_at", { ascending: false })
          .limit(50),
      ) as Order[],
    [session?.user.id],
    ["orders"],
  );

  const again = (o: Order) => {
    const l: Record<string, number> = {};
    o.order_items?.forEach((i) => {
      if (i.item_id) l[i.item_id] = i.qty;
    });
    cart.replace(l);
    toast(T.orders.addedToCart);
    nav("/cart");
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <OrdersTitle />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-32 rounded-2xl" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="space-y-5">
        <OrdersTitle />
        <ErrorBox message={error} retry={reload} />
      </div>
    );
  }

  if (!data?.length) {
    return (
      <div className="space-y-5">
        <OrdersTitle />
        <Empty image="/avatars/empty-orders.webp" title={T.orders.emptyTitle} hint={T.orders.emptyHint}>
          <Link to="/"><Button size="lg">{T.cart.browse}</Button></Link>
        </Empty>
      </div>
    );
  }

  const filtered = data.filter((o) =>
    tab === "ongoing" ? isActive(o) : tab === "cancelled" ? isCancelled(o) : !isActive(o),
  );

  const firstThumb = (o: Order) => {
    const withPhoto = o.order_items?.find((i) => i.food_items?.photo_url);
    const first = withPhoto ?? o.order_items?.[0];
    return {
      photoUrl: first?.food_items?.photo_url ?? null,
      tag: first?.food_items?.tag ?? "non_veg",
    };
  };

  return (
    <div className="space-y-5 pb-4">
      <OrdersTitle />
      <OrdersTabs tab={tab} onChange={setTab} />
      {filtered.length === 0 ? (
        <TabEmpty tab={tab} />
      ) : (
        <div className="space-y-3">
          {filtered.map((o) => {
            const thumb = firstThumb(o);
            const ongoing = isActive(o);
            return (
              <OrderCard
                key={o.id}
                to={`/orders/${o.id}`}
                orderNo={o.order_no}
                status={o.status}
                itemsSummary={formatItemsSummary(o.order_items ?? [])}
                photoUrl={thumb.photoUrl}
                tag={thumb.tag}
                dateText={ongoing ? when(o) : fmtDateTime(o.created_at)}
                total={o.total}
                onAgain={ongoing ? undefined : () => again(o)}
                actionLabel={ongoing ? T.orders.track : "View Details"}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
