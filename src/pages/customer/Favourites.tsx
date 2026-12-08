import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Flame, Heart, Plus, ShoppingBag, ShoppingCart } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useShop } from "@/lib/shop";
import { useCart } from "@/lib/cart";
import { useFavs } from "@/lib/favs";
import { inr } from "@/lib/format";
import { nextDelivery } from "@/lib/schedule";
import { Empty, ErrorBox, Skeleton, useToast } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { HeartButton } from "@/components/HeartButton";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { ItemSheet } from "@/components/ItemSheet";
import { QtyStepper } from "@/components/QtyStepper";
import { T, dishName } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { FoodItem } from "@/lib/types";

type Filter = "all" | "trending" | "veg" | "non_veg";

export default function Favourites() {
  useTick(30000);
  const { session } = useAuth();
  const favs = useFavs();
  const cart = useCart();
  const toast = useToast();
  const { settings, slots } = useShop();
  const [open, setOpen] = useState<FoodItem | null>(null);
  const nav = useNavigate();
  const openDish = (item: FoodItem) => {
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches) {
      nav(`/item/${item.id}`);
    } else {
      setOpen(item);
    }
  };
  const [filter, setFilter] = useState<Filter>("all");
  const ids = favs.ids;

  const { data, loading, error, reload } = useData(async () => ids.length
    ? (unwrap(await supabase.from("food_items").select("*").in("id", ids).eq("approval", "approved").eq("available", true)) as FoodItem[]) : [], [ids.join(",")], ["food_items"]);

  const pop = useData(async () => {
    const r = await supabase.rpc("popular_items", { p_days: 30 });
    return r.error ? [] : (r.data as { item_id: string; orders: number }[]);
  }, [session?.user.id]);

  const trendingIds = useMemo(() => new Set((pop.data ?? []).map((p) => p.item_id)), [pop.data]);
  const items = data ?? [];
  const counts = useMemo(() => ({
    all: items.length,
    trending: items.filter((i) => trendingIds.has(i.id)).length,
    veg: items.filter((i) => i.tag === "veg").length,
    non_veg: items.filter((i) => i.tag !== "veg").length,
  }), [items, trendingIds]);

  const visible = useMemo(() => {
    if (filter === "trending") return items.filter((i) => trendingIds.has(i.id));
    if (filter === "veg") return items.filter((i) => i.tag === "veg");
    if (filter === "non_veg") return items.filter((i) => i.tag !== "veg");
    return items;
  }, [items, filter, trendingIds]);

  const canOrder = !!settings?.is_open && !!nextDelivery(slots);
  const addable = items.filter((i) => i.qty > 0);

  const addAll = () => {
    if (!canOrder || !addable.length) return;
    navigator.vibrate?.(10);
    for (const item of addable) {
      if ((cart.lines[item.id] ?? 0) < 1) cart.set(item.id, 1);
    }
    toast(`Added ${addable.length} ${addable.length === 1 ? "item" : "items"} to cart`);
  };

  return (
    <div className="space-y-4 pb-24 md:pb-6">
      <div className="flex items-center gap-3.5 pt-1">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand">
          <Heart size={22} />
        </span>
        <div>
          <h1 className="text-[24px] font-extrabold leading-tight tracking-tight text-ink">Saved snacks</h1>
          <p className="text-sm text-muted">Your favorite snacks, always at hand.</p>
        </div>
      </div>

      {!loading && !error && items.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {([
            { id: "all", label: `All (${counts.all})` },
            { id: "trending", label: `Trending (${counts.trending})` },
            { id: "veg", label: `Veg (${counts.veg})` },
            { id: "non_veg", label: `Non-Veg (${counts.non_veg})` },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                "shrink-0 rounded-full px-4 py-2 text-xs font-bold transition",
                filter === tab.id
                  ? "bg-brand text-white shadow-sm"
                  : "border border-black/[0.08] bg-white text-ink/80 hover:bg-black/[0.03]",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
        </div>
      ) : error ? (
        <ErrorBox message={error} retry={reload} />
      ) : !items.length ? (
        <Empty emoji="💛" title={T.fav.emptyTitle} hint={T.fav.emptyHint}>
          <Link to="/"><Button size="lg">{T.fav.browse}</Button></Link>
        </Empty>
      ) : !visible.length ? (
        <Empty emoji="🍽️" title="No matching snacks" hint="Try another filter to see your saved snacks.">
          <Button variant="outline" onClick={() => setFilter("all")}>Show all</Button>
        </Empty>
      ) : (
        <div className="space-y-3">
          {visible.map((item) => {
            const sold = item.qty <= 0;
            const inCart = cart.lines[item.id] ?? 0;
            const isTrending = trendingIds.has(item.id);
            return (
              <div key={item.id} className="flex items-center gap-3.5 rounded-2xl border border-black/[0.06] bg-white p-3 shadow-card">
                <button type="button" onClick={() => openDish(item)} aria-label={dishName(item)} className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl text-left">
                  <ItemPhoto url={item.photo_url} tag={item.tag} className={cn("h-full w-full", sold && "opacity-50 grayscale")} />
                  <span className="pointer-events-none absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-md bg-white/95 shadow-xs">
                    {isTrending ? <Flame size={14} className="fill-brand text-brand" /> : <TagDot tag={item.tag} />}
                  </span>
                  {sold && (
                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
                      <span className="rounded-full bg-ink/85 px-2 py-0.5 text-[10px] font-bold text-white">{T.menu.soldOut}</span>
                    </span>
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => openDish(item)} className="block w-full truncate text-left text-[15px] font-extrabold text-ink">
                    {dishName(item)}
                  </button>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                    <TagDot tag={item.tag} />
                    <span className="shrink-0">{T.tag[item.tag]}</span>
                    {item.description && <span className="truncate">· {item.description}</span>}
                  </div>
                  <p className="mt-2 text-lg font-normal leading-none text-brand">{inr(item.price)}</p>
                  <p className="mt-0.5 text-[11px] text-muted">{T.menu.perUnit(T.unit[item.unit])}</p>
                </div>

                <div className="flex shrink-0 flex-col items-end justify-between self-stretch">
                  <HeartButton id={item.id} className="h-8 w-8 bg-transparent shadow-none hover:bg-black/5" />
                  {!sold && canOrder && (
                    inCart > 0 ? (
                      <QtyStepper size="sm" qty={inCart} max={item.qty} onChange={(n) => cart.set(item.id, n)} className="rounded-full [&_button:first-child]:rounded-l-full [&_button:last-child]:rounded-r-full" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => { navigator.vibrate?.(8); cart.set(item.id, 1); }}
                        className="flex h-8 items-center gap-1 rounded-full bg-brand px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-hover active:scale-95"
                      >
                        <Plus size={14} strokeWidth={3} />
                        {T.menu.add}
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && !error && items.length > 0 && (
        <div className="fixed inset-x-0 bottom-[4.35rem] z-30 border-t border-black/[0.06] bg-white/95 px-4 py-3 backdrop-blur md:static md:mt-6 md:rounded-2xl md:border md:shadow-card">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand">
                <ShoppingBag size={18} />
              </span>
              <span className="text-sm font-bold text-ink">
                {items.length} {items.length === 1 ? "item" : "items"} saved
              </span>
            </div>
            <Button
              disabled={!canOrder || !addable.length}
              onClick={addAll}
              className="rounded-full px-5 font-bold"
            >
              <ShoppingCart size={16} />
              Add all to cart
            </Button>
          </div>
        </div>
      )}

      <ItemSheet item={open} canOrder={canOrder} onClose={() => setOpen(null)} />
    </div>
  );
}
