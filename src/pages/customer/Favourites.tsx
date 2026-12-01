import { Link } from "react-router-dom";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { useShop } from "@/lib/shop";
import { useCart } from "@/lib/cart";
import { useFavs } from "@/lib/favs";
import { nextDelivery } from "@/lib/schedule";
import { Empty, ErrorBox, PageHead } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { DishCard, DishSkeletons } from "@/components/DishCard";
import { ItemSheet } from "@/components/ItemSheet";
import { T } from "@/lib/strings";
import { useState } from "react";
import type { FoodItem } from "@/lib/types";

export default function Favourites() {
  useTick(30000);
  const favs = useFavs();
  const cart = useCart();
  const { settings, slots } = useShop();
  const [open, setOpen] = useState<FoodItem | null>(null);
  const ids = favs.ids;
  const { data, loading, error, reload } = useData(async () => ids.length
    ? (unwrap(await supabase.from("food_items").select("*").in("id", ids).eq("approval", "approved").eq("available", true)) as FoodItem[]) : [], [ids.join(",")], ["food_items"]);
  const canOrder = !!settings?.is_open && !!nextDelivery(slots);
  return (
    <div className="space-y-4 pb-6">
      <PageHead title={T.fav.title} />
      {loading ? <DishSkeletons n={4} /> : error ? <ErrorBox message={error} retry={reload} /> : !data?.length ? (
        <Empty emoji="💛" title={T.fav.emptyTitle} hint={T.fav.emptyHint}><Link to="/"><Button size="lg">{T.fav.browse}</Button></Link></Empty>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {data.map((i) => <DishCard key={i.id} item={i} inCart={cart.lines[i.id] ?? 0} canOrder={canOrder} onOpen={() => setOpen(i)} onSet={(n) => cart.set(i.id, n)} />)}
        </div>
      )}
      <ItemSheet item={open} canOrder={canOrder} onClose={() => setOpen(null)} />
    </div>
  );
}
