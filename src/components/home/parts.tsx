import { useEffect, useRef, useState } from "react";
import { ChevronDown, Heart, Search, SlidersHorizontal, X } from "lucide-react";
import { BellLink } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { HeartButton } from "@/components/HeartButton";
import { ItemPhoto } from "@/components/ItemPhoto";
import { QtyStepper } from "@/components/QtyStepper";
import { inr } from "@/lib/format";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { FoodItem, Tag } from "@/lib/types";

/** Top bar: "Delivery address ▾" on the left, search + bell on the right. */
export function AddressBar({ line, onAddress, searchOpen, onSearch }: { line: string; onAddress: () => void; searchOpen: boolean; onSearch: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <button type="button" onClick={onAddress} className="min-w-0 text-left" aria-label={T.home.chooseAddress}>
        <span className="block text-xs font-medium text-muted">{T.home.address}</span>
        <span className="flex items-center gap-1 text-[15px] font-extrabold"><span className="truncate">{line}</span><ChevronDown size={16} className="shrink-0" /></span>
      </button>
      <div className="flex shrink-0 items-center gap-2">
        <button type="button" onClick={onSearch} aria-label={searchOpen ? T.home.closeSearch : T.home.openSearch} aria-expanded={searchOpen}
          className={cn("flex h-10 w-10 items-center justify-center rounded-full transition", searchOpen ? "bg-brand text-white" : "bg-black/[0.06] hover:bg-black/10")}>
          {searchOpen ? <X size={20} /> : <Search size={20} />}
        </button>
        <BellLink className="bg-black/[0.06]" />
      </div>
    </div>
  );
}

const DIET: { key: "all" | Tag; icon: string }[] = [{ key: "all", icon: "🍽️" }, { key: "veg", icon: "🥬" }, { key: "egg", icon: "🥚" }, { key: "non_veg", icon: "🍗" }];
export function DietTiles({ value, onChange }: { value: "all" | Tag; onChange: (v: "all" | Tag) => void }) {
  return (
    <div className="grid grid-cols-4 gap-3" role="radiogroup" aria-label="Diet">
      {DIET.map((d) => {
        const on = value === d.key;
        return (
          <button key={d.key} type="button" role="radio" aria-checked={on} onClick={() => onChange(d.key)} className="flex flex-col items-center gap-1.5">
            <span className={cn("flex aspect-square w-full max-w-[104px] items-center justify-center rounded-2xl text-[34px] transition", on ? "bg-brand-50 ring-2 ring-brand" : "bg-black/[0.05]")}>{d.icon}</span>
            <span className={cn("text-xs font-bold", on ? "text-brand" : "text-ink")}>{T.home.tiles[d.key]}</span>
          </button>
        );
      })}
    </div>
  );
}

export function FilterChips({ favs, onFavs, cap, onCap, sortActive, onOpenFilters, favCount }: { favs: boolean; onFavs: () => void; cap: number; onCap: (n: number) => void; sortActive: boolean; onOpenFilters: () => void; favCount: number }) {
  const chip = (on: boolean) => cn("flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition", on ? "bg-brand text-white" : "bg-black/[0.06] text-ink hover:bg-black/10");
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
      <button type="button" onClick={onOpenFilters} aria-label={T.home.filters} className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/[0.06] hover:bg-black/10">
        <SlidersHorizontal size={19} />{sortActive && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-brand ring-2 ring-white" />}
      </button>
      <button type="button" aria-pressed={favs} onClick={onFavs} className={chip(favs)}><Heart size={16} className={favs ? "fill-white" : "fill-red-500 text-red-500"} />{T.home.chipFavs}{favCount > 0 && <span className={cn("text-xs", favs ? "text-white/90" : "text-muted")}>{favCount}</span>}</button>
      {[30, 60].map((n) => <button key={n} type="button" aria-pressed={cap === n} onClick={() => onCap(cap === n ? 0 : n)} className={chip(cap === n)}>{T.home.under(n)}</button>)}
    </div>
  );
}

export function SectionHead({ title, onSeeAll }: { title: string; onSeeAll?: () => void }) {
  return (
    <div className="mb-3 flex items-baseline justify-between">
      <h2 className="text-xl font-extrabold tracking-tight">{title}</h2>
      {onSeeAll && <button type="button" onClick={onSeeAll} className="text-sm font-bold text-brand">{T.home.seeAll}</button>}
    </div>
  );
}

// ---------- hero carousel ----------
export interface Slide { key: string; kicker: string; title: string; sub: string; badge: string; cta: string; onCta: () => void; photo: { url: string | null; tag: Tag } }

export function HeroCarousel({ slides }: { slides: Slide[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (slides.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      const el = ref.current; if (!el || paused.current) return;
      el.scrollTo({ left: ((Math.round(el.scrollLeft / el.clientWidth) + 1) % slides.length) * el.clientWidth, behavior: "smooth" });
    }, 5000);
    return () => clearInterval(t);
  }, [slides.length]);
  return (
    <section aria-roledescription="carousel" aria-label="Highlights">
      <div ref={ref} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto scroll-smooth rounded-3xl"
        onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        onPointerDown={() => { paused.current = true; setTimeout(() => { paused.current = false; }, 9000); }}>
        {slides.map((s) => (
          <div key={s.key} className="relative h-[11.5rem] min-w-full snap-center overflow-hidden rounded-3xl bg-gradient-to-r from-[#b3400a] via-[#cf4f0b] to-[#f06a12] p-5 text-white">
            <div className="relative z-10 max-w-[58%]">
              <p className="text-sm font-semibold italic text-white/90">{s.kicker}</p>
              <h2 className="mt-0.5 text-[26px] font-extrabold leading-[1.05] tracking-tight">{s.title}</h2>
              <p className="mt-1.5 line-clamp-2 text-xs font-medium text-white/90">{s.sub}</p>
              <button type="button" onClick={s.onCta} className="mt-3 rounded-full bg-ink px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-white shadow-sm active:scale-95">{s.cta}</button>
            </div>
            <div className="absolute -right-7 top-1/2 h-[10.5rem] w-[10.5rem] -translate-y-1/2 overflow-hidden rounded-full shadow-float ring-4 ring-white/90"><ItemPhoto url={s.photo.url} tag={s.photo.tag} className="h-full w-full" /></div>
            <span className="absolute right-3 top-3 z-10 flex h-14 w-14 rotate-12 items-center justify-center rounded-full bg-white px-1 text-center text-[10px] font-extrabold leading-tight text-brand shadow-sm">{s.badge}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-center gap-1.5" aria-hidden>
        {slides.map((s, k) => <span key={s.key} className={cn("h-1.5 rounded-full transition-all", k === i ? "w-6 bg-brand" : "w-1.5 bg-black/20")} />)}
      </div>
    </section>
  );
}

// ---------- categories ----------
export function CategoryCircle({ name, item, active, onClick, size = 64 }: { name: string; item?: FoodItem; active?: boolean; onClick: () => void; size?: number }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className="flex w-[72px] shrink-0 flex-col items-center gap-1.5">
      <span style={{ width: size, height: size }} className={cn("overflow-hidden rounded-full bg-black/[0.05] ring-offset-2 transition", active ? "ring-2 ring-brand" : "ring-1 ring-black/10")}>
        {item ? <ItemPhoto url={item.photo_url} tag={item.tag} className="h-full w-full" /> : <span className="flex h-full w-full items-center justify-center text-2xl">🍽️</span>}
      </span>
      <span className={cn("line-clamp-2 text-center text-xs font-semibold leading-tight", active && "text-brand")}>{name}</span>
    </button>
  );
}

// ---------- today's special ----------
export function SpecialCard({ item, inCart, canOrder, onOpen, onSet }: { item: FoodItem; inCart: number; canOrder: boolean; onOpen: () => void; onSet: (n: number) => void }) {
  const few = item.qty > 0 && item.qty <= 5;
  return (
    <div className="w-[220px] shrink-0 snap-start">
      <div className="relative">
        <button type="button" onClick={onOpen} aria-label={item.name} className="block w-full"><ItemPhoto url={item.photo_url} tag={item.tag} className="aspect-[4/3] w-full rounded-2xl" /></button>
        <HeartButton id={item.id} className="absolute right-2 top-2" />
        <span className="absolute bottom-2 left-2 rounded-lg bg-brand px-2.5 py-1 text-sm font-extrabold text-white shadow-sm">{inr(item.price)}</span>
        {few && <span className="absolute bottom-2 right-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">{T.menu.fewLeft(item.qty)}</span>}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="min-w-0"><p className="truncate font-bold">{item.name}</p><p className="text-xs text-muted">{T.menu.perUnit(T.unit[item.unit])}</p></div>
        {!canOrder || item.qty <= 0 ? null : inCart > 0 ? <QtyStepper size="sm" qty={inCart} max={item.qty} onChange={onSet} />
          : <Button size="sm" variant="outline" className="border-brand font-bold text-brand hover:bg-brand-50" onClick={() => { navigator.vibrate?.(8); onSet(1); }}>{T.menu.add}</Button>}
      </div>
    </div>
  );
}
