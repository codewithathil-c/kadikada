import { Plus } from "lucide-react";
import { inr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { T } from "@/lib/strings";
import { Card } from "@/components/ui/card";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { QtyStepper } from "@/components/QtyStepper";
import { HeartButton } from "@/components/HeartButton";
import type { FoodItem } from "@/lib/types";

export function DishCard({ item, inCart, canOrder, onOpen, onSet, featured }: { item: FoodItem; inCart: number; canOrder: boolean; onOpen: () => void; onSet: (n: number) => void; featured?: boolean }) {
  const sold = item.qty <= 0;
  const few = !sold && item.qty <= 5;
  return (
    <Card className={cn("flex flex-col overflow-hidden", featured && "rounded-3xl border-black/[0.06] shadow-card")}>
      <div className="relative">
        <button type="button" onClick={onOpen} aria-label={item.name} className="block w-full text-left">
          <ItemPhoto url={item.photo_url} tag={item.tag} className={cn(featured ? "aspect-[16/10]" : "aspect-[4/3]", "w-full", sold && "opacity-50 grayscale")} />
        </button>
        <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-md bg-white/95 p-[3px] shadow-sm"><TagDot tag={item.tag} /></span>
        <HeartButton id={item.id} className="absolute right-2.5 top-2.5 h-8 w-8" />
        {featured && !sold && (
          <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-lg bg-[#0d8a4b] px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
            {few ? T.menu.fewLeft(item.qty) : `${T.tag[item.tag]} · ${T.menu.perUnit(T.unit[item.unit])}`}
          </span>
        )}
        {!featured && few && <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 shadow-sm">{T.menu.fewLeft(item.qty)}</span>}
        {sold && <span className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="rounded-full bg-ink/85 px-3 py-1 text-xs font-bold text-white">{T.menu.soldOut}</span></span>}
      </div>
      <div className={cn("flex flex-1 flex-col", featured ? "p-3.5" : "p-3")}>
        <div className="flex items-start justify-between gap-2">
          <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
            <h3 className={cn("line-clamp-2 font-extrabold leading-snug", featured ? "text-base" : "text-[15px] font-bold")}>{item.name}</h3>
            {item.description && <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">{item.description}</p>}
          </button>
          {featured && <p className="shrink-0 text-base font-extrabold">{inr(item.price)}</p>}
        </div>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          {!featured ? (
            <div><p className="text-lg font-extrabold leading-none">{inr(item.price)}</p><p className="mt-1 text-[11px] text-muted">{T.menu.perUnit(T.unit[item.unit])}</p></div>
          ) : (
            <p className="text-xs font-medium text-muted">{T.menu.perUnit(T.unit[item.unit])}</p>
          )}
          {sold || !canOrder ? null : inCart > 0 ? (
            <QtyStepper size="sm" qty={inCart} max={item.qty} onChange={onSet} />
          ) : (
            <button
              type="button"
              aria-label={`${T.menu.add} ${item.name}`}
              onClick={() => { navigator.vibrate?.(8); onSet(1); }}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand text-white shadow-sm transition hover:bg-brand-hover active:scale-90"
            >
              <Plus size={18} strokeWidth={3} />
            </button>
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
