import { useMemo, useState } from "react";
import { Minus, Plus, Search } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useShop } from "@/lib/shop";
import { useCart } from "@/lib/cart";
import { inr, orderingState, to12h } from "@/lib/format";
import { Badge, Empty, ErrorBox, Input, Loading } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { FoodItem } from "@/lib/types";

export default function Menu() {
  const { settings, categories } = useShop();
  const cart = useCart();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const { data, loading, error, reload } = useData(
    async () => unwrap(await supabase.from("food_items").select("*").eq("approval", "approved").eq("available", true).order("name")) as FoodItem[],
    [], ["food_items"]);
  const state = orderingState(settings);

  const items = useMemo(() => (data ?? []).filter((i) =>
    (cat === "all" || i.category_id === cat) && i.name.toLowerCase().includes(q.trim().toLowerCase())), [data, cat, q]);

  return (
    <div>
      {!state.open && settings && (
        <div className="mb-4 rounded-xl bg-red-50 p-4 text-red-900">
          <p className="font-bold">{state.reason === "closed" ? settings.closed_message : T.menu.outsideHours}</p>
          <p className="text-sm">{T.menu.opensAt(to12h(settings.open_time), to12h(settings.close_time))}</p>
        </div>
      )}
      <div className="relative mb-3">
        <Search className="absolute left-3 top-3 text-black/40" size={20} />
        <Input className="pl-10" placeholder={T.menu.search} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {[{ id: "all", name: T.common.all }, ...categories].map((c) => (
          <button key={c.id} onClick={() => setCat(c.id)}
            className={cn("shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium", cat === c.id ? "border-brand bg-brand text-white" : "border-black/15 bg-white")}>{c.name}</button>
        ))}
      </div>

      {loading ? <Loading /> : error ? <ErrorBox message={error} retry={reload} /> : items.length === 0 ? (
        <Empty emoji="🥜" title={T.menu.emptyTitle} hint={T.menu.emptyHint} />
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {items.map((i) => {
            const inCart = cart.lines[i.id] ?? 0;
            const sold = i.qty <= 0;
            return (
              <Card key={i.id} className="overflow-hidden">
                <div className="relative">
                  <ItemPhoto url={i.photo_url} tag={i.tag} className={cn("aspect-[4/3] w-full", sold && "opacity-40")} />
                  {sold && <Badge tone="red" className="absolute left-2 top-2">{T.menu.soldOut}</Badge>}
                  {!sold && i.qty <= 5 && <Badge tone="orange" className="absolute left-2 top-2">{T.menu.fewLeft(i.qty)}</Badge>}
                </div>
                <div className="space-y-1 p-3">
                  <div className="flex items-start gap-1.5"><span className="mt-1"><TagDot tag={i.tag} /></span><h3 className="font-semibold leading-tight">{i.name}</h3></div>
                  {i.description && <p className="line-clamp-2 text-xs text-black/60">{i.description}</p>}
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-bold">{inr(i.price)}<span className="text-xs font-normal text-black/50"> / {T.unit[i.unit]}</span></span>
                  </div>
                  {sold || !state.open ? (
                    <Button className="w-full" size="sm" disabled>{sold ? T.menu.soldOut : T.menu.closed}</Button>
                  ) : inCart ? (
                    <div className="flex items-center justify-between">
                      <Button size="icon" variant="outline" onClick={() => cart.set(i.id, inCart - 1)}><Minus size={16} /></Button>
                      <span className="font-bold">{inCart}</span>
                      <Button size="icon" disabled={inCart >= i.qty} onClick={() => cart.set(i.id, inCart + 1)}><Plus size={16} /></Button>
                    </div>
                  ) : (
                    <Button className="w-full" size="sm" onClick={() => cart.set(i.id, 1)}>{T.menu.add}</Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
