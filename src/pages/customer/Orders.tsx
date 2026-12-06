import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Calendar, CheckCircle2, ChevronRight, Clock, History, RotateCw, XCircle } from "lucide-react";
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

const isActive = (o: Pick<Order, "status">) =>
  !["delivered", "rejected", "cancelled", "not_delivered", "refunded"].includes(o.status);

const when = (o: Pick<Order, "delivery_date" | "slot_start" | "slot_end">) =>
  `${dayName(o.delivery_date, { today: T.today.today, tomorrow: T.today.tomorrow })}, ${slotWindow(o)}`;

const PAST_PREVIEW_LIMIT = 4;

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
  if (status === "delivered") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
        <CheckCircle2 size={13} className="fill-emerald-600 text-white" />
        {T.status[status]}
      </span>
    );
  }
  if (status === "cancelled" || status === "rejected" || status === "not_delivered") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600">
        <XCircle size={13} className="fill-red-600 text-white" />
        {T.status[status]}
      </span>
    );
  }
  if (status === "refunded") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-bold text-stone-700">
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
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold", s.pill)}>
      <span className={cn("h-2 w-2 rounded-full", s.dot)} />
      {T.status[status]}
    </span>
  );
}

function OrderThumb({ url, tag }: { url: string | null; tag: Tag }) {
  return (
    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-brand-50 shadow-sm ring-2 ring-white">
      <ItemPhoto url={url} tag={tag} className="h-full w-full" />
    </div>
  );
}

interface CardProps {
  to: string;
  orderNo: number;
  status: OrderStatus;
  itemsText: string;
  photoUrl: string | null;
  tag: Tag;
}

function ActiveOrderCard({ to, orderNo, status, itemsText, photoUrl, tag, scheduleText }: CardProps & { scheduleText: string }) {
  return (
    <Link
      to={to}
      className="block rounded-2xl border border-brand/20 bg-brand-50/75 p-3.5 shadow-[0_2px_12px_rgb(232_66_37/0.06)] transition hover:border-brand/35 active:scale-[0.995]"
    >
      <div className="flex items-center gap-3.5">
        <OrderThumb url={photoUrl} tag={tag} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[16px] font-extrabold text-ink">{T.orders.number(orderNo)}</span>
            <OrderStatusPill status={status} />
          </div>
          <p className="line-clamp-1 text-sm text-ink/70">{itemsText}</p>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-ink/70">
              <Clock size={14} className="shrink-0 text-brand" />
              <span className="truncate">{scheduleText}</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-brand/55 bg-white px-3 py-1 text-xs font-bold text-brand shadow-2xs">
              {T.orders.track}
              <ChevronRight size={14} />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

function PastOrderCard({ to, orderNo, status, itemsText, photoUrl, tag, dateText, total, onAgain }: CardProps & { dateText: string; total: number; onAgain?: () => void }) {
  return (
    <div className="rounded-2xl border border-black/[0.06] bg-white p-3.5 shadow-card transition hover:border-black/10">
      <Link to={to} className="flex items-center gap-3.5">
        <OrderThumb url={photoUrl} tag={tag} />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[16px] font-extrabold text-ink">{T.orders.number(orderNo)}</span>
            <OrderStatusPill status={status} />
          </div>
          <p className="line-clamp-1 text-sm text-muted">{itemsText}</p>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <Calendar size={13} className="shrink-0" />
              <span>{dateText}</span>
            </span>
            <span className="text-[15px] font-extrabold text-ink">{inr(total)}</span>
          </div>
        </div>
      </Link>
      {onAgain && (
        <button
          type="button"
          onClick={onAgain}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-50 py-2.5 text-sm font-bold text-[#A63A14] transition hover:bg-brand-100 active:scale-[0.99]"
        >
          <RotateCw size={15} />
          {T.orders.again}
        </button>
      )}
    </div>
  );
}

/** Guests: orders placed on this phone, looked up by their private links. */
function GuestOrders() {
  const [showAllPast, setShowAllPast] = useState(false);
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

  const live = data?.filter((x) => isActive(x.d.order)) ?? [];
  const past = data?.filter((x) => !isActive(x.d.order)) ?? [];
  const visiblePast = showAllPast ? past : past.slice(0, PAST_PREVIEW_LIMIT);

  return (
    <div className="space-y-6 pb-4">
      <OrdersTitle />
      {!data?.length ? (
        <Empty emoji="🧾" title={T.orders.emptyTitle} hint={T.orders.guestHint}>
          <Link to="/"><Button size="lg">{T.cart.browse}</Button></Link>
        </Empty>
      ) : (
        <div className="space-y-6">
          <p className="text-sm text-muted">{T.orders.guestHint}</p>
          {live.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
                  <Clock size={18} className="text-brand" />
                  {T.orders.inProgress}
                </h2>
                <span className="text-xs font-semibold text-muted">{T.orders.orderCount(live.length)}</span>
              </div>
              <div className="space-y-3">
                {live.map(({ token, d }) => (
                  <ActiveOrderCard
                    key={token}
                    to={`/track/${token}`}
                    orderNo={d.order.order_no}
                    status={d.order.status}
                    itemsText={d.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}
                    photoUrl={null}
                    tag="non_veg"
                    scheduleText={when(d.order)}
                  />
                ))}
              </div>
            </section>
          )}
          {past.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
                  <History size={18} className="text-brand" />
                  {T.orders.past}
                </h2>
                {past.length > PAST_PREVIEW_LIMIT && (
                  <button
                    type="button"
                    onClick={() => setShowAllPast((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-xs font-bold text-brand hover:underline"
                  >
                    {showAllPast ? T.orders.showLess : T.orders.viewAll}
                    <ChevronRight size={14} />
                  </button>
                )}
              </div>
              <div className="space-y-3">
                {visiblePast.map(({ token, d }) => (
                  <PastOrderCard
                    key={token}
                    to={`/track/${token}`}
                    orderNo={d.order.order_no}
                    status={d.order.status}
                    itemsText={d.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}
                    photoUrl={null}
                    tag="non_veg"
                    dateText={fmtDateTime(d.order.created_at)}
                    total={d.order.total}
                  />
                ))}
              </div>
            </section>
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
  const [showAllPast, setShowAllPast] = useState(false);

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

  const live = data?.filter(isActive) ?? [];
  const past = data?.filter((o) => !isActive(o)) ?? [];
  const visiblePast = showAllPast ? past : past.slice(0, PAST_PREVIEW_LIMIT);

  if (!data?.length) {
    return (
      <div className="space-y-5">
        <OrdersTitle />
        <Empty emoji="🧾" title={T.orders.emptyTitle} hint={T.orders.emptyHint}>
          <Link to="/"><Button size="lg">{T.cart.browse}</Button></Link>
        </Empty>
      </div>
    );
  }

  const itemsText = (o: Order) => o.order_items?.map((i) => `${i.qty} × ${i.name}`).join(", ") ?? "";
  const firstThumb = (o: Order) => {
    const withPhoto = o.order_items?.find((i) => i.food_items?.photo_url);
    const first = withPhoto ?? o.order_items?.[0];
    return {
      photoUrl: first?.food_items?.photo_url ?? null,
      tag: first?.food_items?.tag ?? "non_veg",
    };
  };

  return (
    <div className="space-y-6 pb-4">
      <OrdersTitle />

      {live.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
              <Clock size={18} className="text-brand" />
              {T.orders.inProgress}
            </h2>
            <span className="text-xs font-semibold text-muted">{T.orders.orderCount(live.length)}</span>
          </div>
          <div className="space-y-3">
            {live.map((o) => {
              const thumb = firstThumb(o);
              return (
                <ActiveOrderCard
                  key={o.id}
                  to={`/orders/${o.id}`}
                  orderNo={o.order_no}
                  status={o.status}
                  itemsText={itemsText(o)}
                  photoUrl={thumb.photoUrl}
                  tag={thumb.tag}
                  scheduleText={when(o)}
                />
              );
            })}
          </div>
        </section>
      )}

      {past.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
              <History size={18} className="text-brand" />
              {T.orders.past}
            </h2>
            {past.length > PAST_PREVIEW_LIMIT && (
              <button
                type="button"
                onClick={() => setShowAllPast((v) => !v)}
                className="inline-flex items-center gap-0.5 text-xs font-bold text-brand hover:underline"
              >
                {showAllPast ? T.orders.showLess : T.orders.viewAll}
                <ChevronRight size={14} />
              </button>
            )}
          </div>
          <div className="space-y-3">
            {visiblePast.map((o) => {
              const thumb = firstThumb(o);
              return (
                <PastOrderCard
                  key={o.id}
                  to={`/orders/${o.id}`}
                  orderNo={o.order_no}
                  status={o.status}
                  itemsText={itemsText(o)}
                  photoUrl={thumb.photoUrl}
                  tag={thumb.tag}
                  dateText={fmtDateTime(o.created_at)}
                  total={o.total}
                  onAgain={() => again(o)}
                />
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
