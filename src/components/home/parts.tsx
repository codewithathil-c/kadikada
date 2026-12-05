import { useEffect, useRef, useState } from "react";
import { ChevronDown, MapPin, Plus, Search, ShoppingCart, SlidersHorizontal, UserRound, X } from "lucide-react";
import { Link } from "react-router-dom";
import { BellLink } from "@/components/Layout";
import { useCart } from "@/lib/cart";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { QtyStepper } from "@/components/QtyStepper";
import { inr } from "@/lib/format";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { FoodItem, Tag } from "@/lib/types";

/** Vermilion red-orange mobile header with Deliver to, Cart + Bell, search bar, and overlapping curve for categories. */
export function HomeHeader({
  title, line, onAddress, q, onQ,
}: {
  title?: string; line: string; onAddress: () => void; q: string; onQ: (v: string) => void;
}) {
  const { count } = useCart();
  return (
    <div className="-mx-4 -mt-4 space-y-3.5 bg-brand px-4 pb-11 pt-4 text-white md:mx-0 md:mt-0 md:flex md:items-center md:justify-between md:gap-4 md:space-y-0 md:bg-transparent md:p-0 md:text-ink">
      <div className="flex items-center justify-between gap-2 md:min-w-0">
        <button type="button" onClick={onAddress} aria-label={T.home.chooseAddress}
          className="flex min-w-0 items-center gap-2 text-left text-white md:text-ink">
          <MapPin size={19} className="shrink-0 text-white md:text-brand" />
          <span className="min-w-0">
            <span className="block text-[11px] font-medium text-white/85 md:hidden">{T.home.deliverTo}</span>
            <span className="flex items-center gap-1 text-sm font-extrabold">
              <span className="max-w-[12rem] truncate md:max-w-[14rem]">{title || line || T.home.deliverTo}</span>
              <ChevronDown size={15} className="shrink-0 opacity-80" />
            </span>
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1.5 md:hidden">
          <Link to="/cart" aria-label={T.nav.cart} className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25">
            <ShoppingCart size={20} />
            {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-white px-1 text-[10px] font-extrabold text-brand shadow">{count}</span>}
          </Link>
          <BellLink className="bg-white/15 text-white hover:bg-white/25" />
        </div>
      </div>

      <div className="relative md:max-w-md md:flex-1">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="search"
          enterKeyHint="search"
          value={q}
          onChange={(e) => onQ(e.target.value)}
          placeholder={T.menu.search}
          aria-label={T.menu.search}
          className="h-11 w-full rounded-full border border-black/[0.06] bg-white pl-11 pr-10 text-sm font-medium text-ink shadow-sm outline-none transition placeholder:text-muted focus:border-brand md:h-11"
        />
        {q && (
          <button type="button" onClick={() => onQ("")} aria-label={T.home.closeSearch} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted hover:bg-black/5">
            <X size={16} />
          </button>
        )}
      </div>

      <div className="hidden shrink-0 items-center gap-2 md:flex">
        <BellLink className="bg-white shadow-card" />
        <Link to="/profile" aria-label={T.nav.profile} className="flex h-10 w-10 items-center justify-center rounded-full bg-brand text-white shadow-sm hover:bg-brand-hover"><UserRound size={20} /></Link>
      </div>
    </div>
  );
}

/** Pill filter & sort chips matching the mockup ("All", "Veg", "Egg", "Non-Veg", "Saved", "Sort & Filter"). */
export function FilterChips({
  onFilters, filtersActive, diet, onDiet, favsOnly, onFavsOnly, sortLabel,
}: {
  onFilters: () => void; filtersActive: boolean;
  diet: "all" | Tag; onDiet: (d: "all" | Tag) => void; favsOnly: boolean; onFavsOnly: () => void; sortLabel: string;
}) {
  return (
    <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-0.5 md:mx-0 md:px-0">
      <button type="button" aria-pressed={diet === "all" && !favsOnly} onClick={() => { onDiet("all"); if (favsOnly) onFavsOnly(); }}
        className={cn("shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition", diet === "all" && !favsOnly ? "border-brand bg-brand text-white shadow-sm" : "border-black/[0.08] bg-white text-ink")}>
        {T.home.tiles.all}
      </button>
      {(["veg", "egg", "non_veg"] as const).map((d) => {
        const on = diet === d;
        return (
          <button key={d} type="button" aria-pressed={on} onClick={() => onDiet(on ? "all" : d)}
            className={cn("shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition", on ? "border-brand bg-brand text-white shadow-sm" : "border-black/[0.08] bg-white text-ink")}>
            {T.home.tiles[d]}
          </button>
        );
      })}
      <button type="button" aria-pressed={favsOnly} onClick={onFavsOnly}
        className={cn("shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition", favsOnly ? "border-brand bg-brand text-white shadow-sm" : "border-black/[0.08] bg-white text-ink")}>
        ♥ {T.home.chipFavs}
      </button>
      <button type="button" onClick={onFilters} className={cn("relative ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-white px-3.5 py-1.5 text-xs font-bold transition", filtersActive ? "border-brand text-brand" : "border-black/[0.08] text-ink")}>
        <SlidersHorizontal size={13} />{sortLabel}<ChevronDown size={13} />
        {filtersActive && <span className="h-2 w-2 rounded-full bg-brand" />}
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
          <div key={s.key} className="relative h-[13rem] min-w-full snap-center overflow-hidden bg-gradient-to-br from-[#cc3419] via-[#e84225] to-[#ff6242] p-5 text-white">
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

// ---------- category tiles (overlapping the bottom edge of the red header on mobile) ----------
export function CategoryTiles({ tiles, active, onPick }: { tiles: { id: string; name: string; item?: FoodItem }[]; active: string; onPick: (id: string) => void }) {
  return (
    <div className="no-scrollbar relative z-10 -mx-4 -mt-10 flex gap-3 overflow-x-auto px-4 pb-1 pt-1 md:mx-0 md:mt-0 md:px-0" role="tablist" aria-label="Categories">
      {tiles.map((t) => {
        const on = active === t.id;
        return (
          <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => onPick(t.id)} className="flex w-[66px] shrink-0 flex-col items-center gap-1.5">
            <span className={cn("block h-[60px] w-[60px] overflow-hidden rounded-full bg-white shadow-card transition", on ? "ring-3 ring-brand ring-offset-2 ring-offset-white" : "ring-4 ring-white")}>
              {t.item ? <ItemPhoto url={t.item.photo_url} tag={t.item.tag} className="h-full w-full" /> : <img src="/food-photos/dumplings.jpg" alt="" className="h-full w-full object-cover" />}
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
