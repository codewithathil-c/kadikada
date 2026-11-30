import { useEffect, useState } from "react";
import { inr } from "@/lib/format";
import { useCart } from "@/lib/cart";
import { T } from "@/lib/strings";
import { Badge, Sheet } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { QtyStepper } from "@/components/QtyStepper";
import type { FoodItem } from "@/lib/types";

/** Bottom sheet with the full dish: big photo, full description, quantity and one clear action. */
export function ItemSheet({ item, canOrder, onClose }: { item: FoodItem | null; canOrder: boolean; onClose: () => void }) {
  const cart = useCart();
  const inCart = item ? cart.lines[item.id] ?? 0 : 0;
  const [n, setN] = useState(1);
  useEffect(() => { if (item) setN(Math.min(Math.max(1, cart.lines[item.id] ?? 1), Math.max(1, item.qty))); }, [item?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!item) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const sold = item.qty <= 0;
  return (
    <Sheet open onClose={onClose} title={item.name}>
      <div className="space-y-4">
        <div>
          <ItemPhoto url={item.photo_url} tag={item.tag} className="aspect-[16/10] w-full rounded-2xl" />
          {item.photo_url?.startsWith("/demo-photos/") && <a href="/photo-credits.html" className="mt-1 block text-right text-[11px] text-muted underline">{T.menu.photoCredit}</a>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="inline-flex items-center gap-1.5 font-medium"><TagDot tag={item.tag} />{T.tag[item.tag]}</span>
          {sold ? <Badge tone="red">{T.menu.soldOut}</Badge> : item.qty <= 5 && <Badge tone="orange">{T.menu.fewLeft(item.qty)}</Badge>}
        </div>
        {item.description && <p className="leading-relaxed text-ink/80">{item.description}</p>}
        <p className="text-2xl font-extrabold">{inr(item.price)} <span className="text-sm font-medium text-muted">{T.menu.perUnit(T.unit[item.unit])}</span></p>
        {sold ? <Button className="w-full" size="lg" disabled>{T.menu.soldOut}</Button> : !canOrder ? <Button className="w-full" size="lg" disabled>{T.menu.outsideHours}</Button> : (
          <div className="flex items-center gap-3">
            <QtyStepper qty={n} max={item.qty} onChange={(v) => setN(Math.max(1, v))} />
            <Button size="lg" className="flex-1" onClick={() => { cart.set(item.id, n); onClose(); }}>
              {inCart ? T.menu.updateCart : T.menu.addToCart} · {inr(item.price * n)}
            </Button>
          </div>
        )}
        {inCart > 0 && !sold && <button className="w-full text-center text-sm font-semibold text-red-700" onClick={() => { cart.set(item.id, 0); onClose(); }}>{T.menu.removeFromCart}</button>}
      </div>
    </Sheet>
  );
}
