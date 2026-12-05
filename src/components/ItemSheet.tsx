import { useEffect, useState } from "react";
import { ChevronLeft, Share2 } from "lucide-react";
import { inr } from "@/lib/format";
import { useCart } from "@/lib/cart";
import { T } from "@/lib/strings";
import { Badge, Sheet, useToast } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { HeartButton } from "@/components/HeartButton";
import { QtyStepper } from "@/components/QtyStepper";
import type { FoodItem } from "@/lib/types";

/** Bottom sheet with the full dish: full-bleed photo, curved white details card, quantity and add-to-cart action. */
export function ItemSheet({ item, canOrder, onClose }: { item: FoodItem | null; canOrder: boolean; onClose: () => void }) {
  const cart = useCart();
  const toast = useToast();
  const inCart = item ? cart.lines[item.id] ?? 0 : 0;
  const [n, setN] = useState(1);
  useEffect(() => { if (item) setN(Math.min(Math.max(1, cart.lines[item.id] ?? 1), Math.max(1, item.qty))); }, [item?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!item) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const sold = item.qty <= 0;

  const share = async () => {
    const text = `${item.name} (${inr(item.price)}) on ${T.app.name}`;
    try {
      if (navigator.share) await navigator.share({ title: item.name, text, url: window.location.href });
      else { await navigator.clipboard?.writeText(`${text} — ${window.location.href}`); toast("Link copied"); }
    } catch { /* cancelled */ }
  };

  return (
    <Sheet open onClose={onClose} title={item.name}>
      <div className="space-y-4">
        <div className="relative -mx-5 -mt-2 overflow-hidden">
          <ItemPhoto url={item.photo_url} tag={item.tag} className="aspect-[16/10] w-full" />
          <button type="button" onClick={onClose} aria-label={T.common.back}
            className="absolute left-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-ink shadow-card hover:bg-white">
            <ChevronLeft size={20} />
          </button>
          <div className="absolute right-3.5 top-3.5 flex items-center gap-2">
            <HeartButton id={item.id} className="h-9 w-9 bg-white/95 shadow-card" />
            <button type="button" onClick={share} aria-label="Share"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-ink shadow-card hover:bg-white">
              <Share2 size={17} />
            </button>
          </div>
        </div>

        <div className="relative -mt-7 rounded-t-[26px] bg-white pt-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-xl font-extrabold leading-snug">{item.name}</h2>
            <span className="shrink-0 rounded-full bg-brand px-3 py-1 text-sm font-extrabold text-white shadow-sm">{inr(item.price)}</span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <span className="inline-flex items-center gap-1.5 font-semibold"><TagDot tag={item.tag} />{T.tag[item.tag]}</span>
            <span className="text-xs text-muted">· {T.menu.perUnit(T.unit[item.unit])}</span>
            {sold ? <Badge tone="red">{T.menu.soldOut}</Badge> : item.qty <= 5 && <Badge tone="orange">{T.menu.fewLeft(item.qty)}</Badge>}
          </div>

          {item.description && <p className="mt-3 text-sm leading-relaxed text-muted">{item.description}</p>}

          <div className="mt-5">
            {sold ? <Button className="w-full" size="lg" disabled>{T.menu.soldOut}</Button> : !canOrder ? <Button className="w-full" size="lg" disabled>{T.menu.outsideHours}</Button> : (
              <div className="flex items-center gap-3">
                <QtyStepper qty={n} max={item.qty} onChange={(v) => setN(Math.max(1, v))} />
                <Button size="lg" className="flex-1" onClick={() => { cart.set(item.id, n); onClose(); }}>
                  {inCart ? T.menu.updateCart : T.menu.addToCart} · {inr(item.price * n)}
                </Button>
              </div>
            )}
            {inCart > 0 && !sold && <button className="mt-3 w-full text-center text-sm font-semibold text-red-700" onClick={() => { cart.set(item.id, 0); onClose(); }}>{T.menu.removeFromCart}</button>}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
