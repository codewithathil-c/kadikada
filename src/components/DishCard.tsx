import { Plus } from "lucide-react";
import { inr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { T } from "@/lib/strings";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { QtyStepper } from "@/components/QtyStepper";
import { HeartButton } from "@/components/HeartButton";
import type { FoodItem } from "@/lib/types";

export function DishCard({ item, inCart, canOrder, onOpen, onSet }: { item: FoodItem; inCart: number; canOrder: boolean; onOpen: () => void; onSet: (n: number) => void }) {
  const sold = item.qty <= 0;
  const few = !sold && item.qty <= 5;
  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="relative">
        <button type="button" onClick={onOpen} aria-label={item.name} className="block w-full text-left">
          <ItemPhoto url={item.photo_url} tag={item.tag} className={cn("aspect-[4/3] w-full", sold && "opacity-50 grayscale")} />
        </button>
        <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-white/95 p-[3px] shadow-sm"><TagDot tag={item.tag} /></span>
        <HeartButton id={item.id} className="absolute right-2 top-2 h-8 w-8" />
        {few && <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 shadow-sm">{T.menu.fewLeft(item.qty)}</span>}
        {sold && <span className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="rounded-full bg-ink/85 px-3 py-1 text-xs font-bold text-white">{T.menu.soldOut}</span></span>}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <button type="button" onClick={onOpen} className="text-left">
          <h3 className="line-clamp-2 text-[15px] font-bold leading-snug">{item.name}</h3>
          {item.description && <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">{item.description}</p>}
        </button>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div><p className="text-lg font-extrabold leading-none">{inr(item.price)}</p><p className="mt-1 text-[11px] text-muted">{T.menu.perUnit(T.unit[item.unit])}</p></div>
          {sold || !canOrder ? null : inCart > 0 ? (
            <QtyStepper size="sm" qty={inCart} max={item.qty} onChange={onSet} />
          ) : (
            <Button variant="outline" size="sm" onClick={() => { navigator.vibrate?.(8); onSet(1); }} className="min-w-[4.5rem] border-brand font-bold text-brand hover:bg-brand-50">
              <Plus size={15} strokeWidth={3} />{T.menu.add}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

export function DishSkeletons({ n = 6 }: { n?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3" aria-busy="true" aria-label={T.common.loading}>
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white">
          <div className="skeleton aspect-[4/3] w-full rounded-none" />
          <div className="space-y-2 p-3"><div className="skeleton h-4 w-3/4" /><div className="skeleton h-3 w-full" /><div className="flex justify-between pt-2"><div className="skeleton h-6 w-14" /><div className="skeleton h-8 w-20" /></div></div>
        </div>
      ))}
    </div>
  );
}
