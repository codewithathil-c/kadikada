import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Share2, ShoppingBag } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { useShop } from "@/lib/shop";
import { useCart } from "@/lib/cart";
import { inr, orderingState } from "@/lib/format";
import { nextDelivery } from "@/lib/schedule";
import { Badge, Empty, ErrorBox, Skeleton } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { DishCard } from "@/components/DishCard";
import { HeartButton } from "@/components/HeartButton";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { QtyStepper } from "@/components/QtyStepper";
import { T, dishName } from "@/lib/strings";
import type { FoodItem } from "@/lib/types";

export default function ItemDetail() {
  useTick(30000);
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const { settings, categories, slots, loaded } = useShop();
  const cart = useCart();
  const next = nextDelivery(slots);
  const stockDay = next?.date ?? null;

  const { data, loading, error, reload } = useData(async () => {
    if (!id) return null;
    const [itemRes, remRes] = await Promise.all([
      supabase.from("food_items").select("*").eq("id", id).eq("approval", "approved").maybeSingle(),
      loaded ? supabase.rpc("menu_remaining", { p_date: stockDay }) : Promise.resolve({ data: [] }),
    ]);
    const item = unwrap(itemRes) as FoodItem | null;
    if (!item) return null;
    const remMap = new Map(((remRes.data ?? []) as { item_id: string; remaining: number }[]).map((r) => [r.item_id, r.remaining]));
    const withRem: FoodItem = { ...item, qty: remMap.get(item.id) ?? item.qty };

    const relRes = await supabase
      .from("food_items")
      .select("*")
      .eq("approval", "approved")
      .eq("available", true)
      .neq("id", item.id)
      .order("name")
      .limit(8);
    const relAll = (relRes.data ?? []) as FoodItem[];
    const sameCat = item.category_id ? relAll.filter((r) => r.category_id === item.category_id) : [];
    const related = (sameCat.length ? sameCat : relAll).slice(0, 4).map((r) => ({ ...r, qty: remMap.get(r.id) ?? r.qty }));
    return { item: withRem, related };
  }, [id, loaded, stockDay], ["food_items"]);

  const item = data?.item ?? null;
  const inCart = item ? (cart.lines[item.id] ?? 0) : 0;
  const [n, setN] = useState(1);
  useEffect(() => {
    setN(Math.max(1, inCart || 1));
  }, [id, inCart]);

  if (loading) {
    return (
      <div className="space-y-6 py-2">
        <Skeleton className="h-6 w-32" />
        <div className="grid gap-8 md:grid-cols-2">
          <Skeleton className="aspect-[4/3] rounded-3xl" />
          <div className="space-y-4">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!item) {
    return (
      <Empty emoji="🍽️" title="Dish not found" hint="This item may no longer be available.">
        <Link to="/"><Button>{T.cart.browse}</Button></Link>
      </Empty>
    );
  }

  const orderState = orderingState(settings);
  const canOrder = orderState.open && slots.some((s) => s.active && s.kind !== "hotel");
  const sold = !item.available || item.qty <= 0;
  const catName = categories.find((c) => c.id === item.category_id)?.name;

  const share = async () => {
    try {
      const text = `${dishName(item)} (${inr(item.price)}) on ${T.app.name}`;
      if (navigator.share) await navigator.share({ title: dishName(item), text, url: window.location.href });
      else await navigator.clipboard?.writeText(window.location.href);
    } catch { /* cancelled */ }
  };

  return (
    <div className="space-y-8 pb-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => nav(-1)}
          className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.04] px-3.5 py-1.5 text-sm font-semibold text-ink transition hover:bg-black/[0.08]"
        >
          <ArrowLeft size={16} />
          {T.common.back}
        </button>
        <Link to="/cart" className="inline-flex items-center gap-1.5 text-sm font-bold text-brand hover:underline">
          <ShoppingBag size={16} />
          {T.nav.cart}
        </Link>
      </div>

      <div className="grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="relative overflow-hidden rounded-3xl border border-black/[0.06] bg-white shadow-card">
          <ItemPhoto url={item.photo_url} tag={item.tag} className="aspect-[4/3] w-full" />
          <div className="absolute right-4 top-4 flex items-center gap-2">
            <HeartButton id={item.id} className="h-10 w-10 bg-white/95 shadow-card" />
            <button
              type="button"
              onClick={share}
              aria-label="Share"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-ink shadow-card hover:bg-white"
            >
              <Share2 size={17} />
            </button>
          </div>
        </div>

        <div className="space-y-5 rounded-3xl border border-black/[0.06] bg-white p-6 shadow-card">
          <div className="flex flex-wrap items-center gap-2">
            {catName && (
              <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand">{catName}</span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.04] px-3 py-1 text-xs font-semibold text-ink">
              <TagDot tag={item.tag} />
              {T.tag[item.tag]}
            </span>
            {sold ? (
              <Badge tone="red">{T.menu.soldOut}</Badge>
            ) : (
              item.qty <= 5 && <Badge tone="orange">{T.menu.fewLeft(item.qty)}</Badge>
            )}
          </div>

          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink md:text-3xl">{dishName(item)}</h1>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-normal text-ink">{inr(item.price)}</span>
              <span className="text-sm text-muted">· {T.menu.perUnit(T.unit[item.unit])}</span>
            </div>
          </div>

          {item.description && (
            <p className="border-t border-black/[0.06] pt-4 text-sm leading-relaxed text-muted">
              {item.description}
            </p>
          )}

          <div className="space-y-3 border-t border-black/[0.06] pt-4">
            {sold ? (
              <Button className="w-full" size="lg" disabled>{T.menu.soldOut}</Button>
            ) : !canOrder ? (
              <Button className="w-full" size="lg" disabled>{T.menu.outsideHours}</Button>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <QtyStepper qty={n} max={item.qty} onChange={(v) => setN(Math.max(1, v))} />
                <Button
                  size="lg"
                  className="flex-1"
                  onClick={() => {
                    cart.set(item.id, n);
                  }}
                >
                  {inCart ? T.menu.updateCart : T.menu.addToCart} · {inr(item.price * n)}
                </Button>
              </div>
            )}

            {inCart > 0 && !sold && (
              <div className="flex items-center justify-between pt-1 text-sm">
                <Link to="/cart" className="font-bold text-brand hover:underline">
                  View in Cart →
                </Link>
                <button
                  type="button"
                  className="font-semibold text-red-700 hover:underline"
                  onClick={() => cart.set(item.id, 0)}
                >
                  {T.menu.removeFromCart}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {!!data?.related.length && (
        <section className="space-y-3">
          <h2 className="text-lg font-extrabold text-ink">More snacks you may like</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
            {data.related.map((r) => (
              <DishCard
                key={r.id}
                item={r}
                inCart={cart.lines[r.id] ?? 0}
                canOrder={canOrder}
                onOpen={() => nav(`/item/${r.id}`)}
                onSet={(qty) => cart.set(r.id, qty)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
