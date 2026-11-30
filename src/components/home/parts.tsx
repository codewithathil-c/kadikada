import { useEffect, useRef, useState } from "react";
import { ChevronDown, MapPin, Plus, Search, SlidersHorizontal, UserRound, X } from "lucide-react";
import { Link } from "react-router-dom";
import { BellLink, Logo } from "@/components/Layout";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { QtyStepper } from "@/components/QtyStepper";
import { inr } from "@/lib/format";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { FoodItem, Tag } from "@/lib/types";

/** Logo on the left, bell + profile on the right. */
export function HomeHeader() {
  return (
    <div className="flex items-center justify-between">
      <Logo />
      <div className="flex items-center gap-2">
        <BellLink className="bg-white shadow-card" />
        <Link to="/profile" aria-label={T.nav.profile} className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-card hover:bg-black/5"><UserRound size={21} /></Link>
      </div>
    </div>
  );
}

/** "Deliver to <address> ▾" with the filter and search buttons inside the same card. */
export function DeliverCard({ line, onAddress, searchOpen, onSearch, onFilters, filtersActive }: { line: string; onAddress: () => void; searchOpen: boolean; onSearch: () => void; onFilters: () => void; filtersActive: boolean }) {
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-white p-2.5 shadow-card">
      <button type="button" onClick={onAddress} aria-label={T.home.chooseAddress} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1.5 py-0.5 text-left">
        <MapPin size={22} className="shrink-0 text-brand" />
        <span className="min-w-0"><span className="block text-xs font-medium text-muted">{T.home.deliverTo}</span>
          <span className="flex items-center gap-1 text-[15px] font-extrabold"><span className="truncate">{line}</span><ChevronDown size={16} className="shrink-0" /></span></span>
      </button>
      <button type="button" onClick={onFilters} aria-label={T.home.filters} className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl hover:bg-black/5">
        <SlidersHorizontal size={20} />{filtersActive && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-brand ring-2 ring-white" />}
      </button>
      <button type="button" onClick={onSearch} aria-label={searchOpen ? T.home.closeSearch : T.home.openSearch} aria-expanded={searchOpen}
        className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition", searchOpen ? "bg-brand text-white" : "hover:bg-black/5")}>
        {searchOpen ? <X size={20} /> : <Search size={20} />}
      </button>
    </div>
  );
}

export function SectionHead({ title, onSeeAll }: { title: string; onSeeAll?: () => void }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-xl font-extrabold tracking-tight">{title}</h2>
      {onSeeAll && <button type="button" onClick={onSeeAll} className="flex items-center gap-0.5 text-sm font-bold text-brand">{T.home.viewAll}<span aria-hidden>›</span></button>}
    </div>
  );
}

// ---------- hero carousel ----------
export interface Slide { key: string; chip: string; lines: readonly string[]; sub: string; cta: string; onCta: () => void; photo: { url: string | null; tag: Tag } }

export function HeroCarousel({ slides }: { slides: Slide[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (slides.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      const el = ref.current; if (!el || paused.current) return;
      el.scrollTo({ left: ((Math.round(el.scrollLeft / el.clientWidth) + 1) % slides.length) * el.clientWidth, behavior: "smooth" });
    }, 5500);
    return () => clearInterval(t);
  }, [slides.length]);
  return (
    <section aria-roledescription="carousel" aria-label="Highlights">
      <div ref={ref} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto scroll-smooth rounded-3xl shadow-float"
        onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        onPointerDown={() => { paused.current = true; setTimeout(() => { paused.current = false; }, 9000); }}>
        {slides.map((s) => (
          <div key={s.key} className="relative h-[13rem] min-w-full snap-center overflow-hidden bg-gradient-to-br from-[#a93a07] via-[#c4470a] to-[#e15a0e] p-5 text-white">
            <div className="relative z-10 max-w-[56%]">
              <span className="inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">{s.chip}</span>
              <h2 className="mt-2 text-[27px] font-black uppercase leading-[0.98] tracking-tight">{s.lines.map((l) => <span key={l} className="block">{l}</span>)}</h2>
              <p className="mt-2 line-clamp-2 text-[11px] font-medium leading-snug text-white/90">{s.sub}</p>
              <button type="button" onClick={s.onCta} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-extrabold text-ink shadow-sm active:scale-95">{s.cta}<span aria-hidden>→</span></button>
            </div>
            <div className="absolute -right-3 top-1/2 h-[9.5rem] w-[9.5rem] -translate-y-1/2 rotate-[5deg] overflow-hidden rounded-[2rem] shadow-float ring-4 ring-white/90"><ItemPhoto url={s.photo.url} tag={s.photo.tag} className="h-full w-full" /></div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-center gap-1.5" aria-hidden>
        {slides.map((s, k) => <span key={s.key} className={cn("h-1.5 rounded-full transition-all", k === i ? "w-6 bg-brand" : "w-1.5 bg-black/20")} />)}
      </div>
    </section>
  );
}

// ---------- category tiles ----------
export function CategoryTiles({ tiles, active, onPick }: { tiles: { id: string; name: string; item?: FoodItem }[]; active: string; onPick: (id: string) => void }) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Categories">
      {tiles.map((t) => {
        const on = active === t.id;
        return (
          <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => onPick(t.id)} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
            <span className={cn("block h-[62px] w-[62px] overflow-hidden rounded-2xl bg-white shadow-card transition", on ? "ring-2 ring-brand ring-offset-2 ring-offset-cream" : "ring-1 ring-black/[0.06]")}>
              {t.item ? <ItemPhoto url={t.item.photo_url} tag={t.item.tag} className="h-full w-full" /> : <span className="flex h-full w-full items-center justify-center text-3xl">🍽️</span>}
            </span>
            <span className={cn("line-clamp-2 text-center text-[11.5px] font-bold leading-tight", on ? "text-brand" : "text-ink")}>{t.name}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------- popular picks ----------
export function PopularCard({ item, inCart, canOrder, onOpen, onSet }: { item: FoodItem; inCart: number; canOrder: boolean; onOpen: () => void; onSet: (n: number) => void }) {
  const sold = item.qty <= 0;
  return (
    <div className="w-[118px] shrink-0 snap-start rounded-2xl bg-white p-2 shadow-card">
      <button type="button" onClick={onOpen} aria-label={item.name} className="relative block w-full">
        <ItemPhoto url={item.photo_url} tag={item.tag} className={cn("aspect-square w-full rounded-xl", sold && "opacity-50 grayscale")} />
        <span className="absolute left-1.5 top-1.5 rounded bg-white/95 p-[2px] shadow-sm"><TagDot tag={item.tag} /></span>
        {sold && <span className="absolute inset-0 flex items-center justify-center"><span className="rounded-full bg-ink/85 px-2 py-0.5 text-[10px] font-bold text-white">{T.menu.soldOut}</span></span>}
      </button>
      <p className="mt-2 line-clamp-2 min-h-[2.4em] text-[13px] font-bold leading-tight">{item.name}</p>
      <div className="mt-1.5 flex items-center justify-between gap-1">
        <span className="text-[15px] font-extrabold">{inr(item.price)}</span>
        {sold || !canOrder ? null : inCart > 0 ? null : (
          <button type="button" aria-label={`${T.menu.add} ${item.name}`} onClick={() => { navigator.vibrate?.(8); onSet(1); }} className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-white shadow-sm active:scale-90"><Plus size={18} strokeWidth={3} /></button>
        )}
      </div>
      {inCart > 0 && !sold && canOrder && <QtyStepper size="sm" className="mt-1.5 w-full justify-between" qty={inCart} max={item.qty} onChange={onSet} />}
    </div>
  );
}

// ---------- promo card (real: reorder / saved) ----------
export function PromoCard({ title, text, cta, onCta }: { title: string; text: string; cta: string; onCta: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-card">
      <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand text-3xl shadow-sm">🍠</span>
      <div className="min-w-0 flex-1"><p className="font-extrabold leading-tight">{title}</p><p className="mt-0.5 line-clamp-2 text-xs text-muted">{text}</p></div>
      <button type="button" onClick={onCta} className="shrink-0 rounded-full bg-brand px-4 py-2.5 text-xs font-extrabold text-white shadow-sm active:scale-95">{cta}</button>
    </div>
  );
}
