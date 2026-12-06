import { useEffect, useRef, useState } from "react";
import { ArrowRight, Bell, ChevronDown, Flame, MapPin, Plus, Search, ShoppingCart, SlidersHorizontal, X } from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { QtyStepper } from "@/components/QtyStepper";
import { useCart } from "@/lib/cart";
import { useNotifications } from "@/lib/notifications";
import { useAuth } from "@/lib/auth";
import { inr } from "@/lib/format";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { FoodItem, Tag } from "@/lib/types";

function GlassBadge({ count, to, label, children }: { count: number; to: string; label: string; children: React.ReactNode }) {
  return (
    <Link to={to} aria-label={label} className="relative grid h-11 w-11 place-items-center rounded-2xl bg-white/20 text-white backdrop-blur transition-transform hover:scale-110 active:scale-95">
      {children}
      {count > 0 && (
        <span className="animate-pop absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-white px-1 text-[10px] font-bold text-brand">
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}

/** Curved red hero header matching red-pepper-meal-run: nav, location, cart+bell, greeting, search + filters. */
export function HomeHeader({
  title, line, onAddress, q, onQ, onFilters, filtersActive, firstName,
}: {
  title?: string; line: string; onAddress: () => void; q: string; onQ: (v: string) => void;
  onFilters: () => void; filtersActive: boolean; firstName?: string | null;
}) {
  const { count } = useCart();
  const { unread } = useNotifications();
  const { session } = useAuth();
  const desktopLinks = [
    { to: "/", label: T.nav.home, end: true },
    { to: "/orders", label: T.nav.orders },
    { to: "/favourites", label: T.nav.saved },
    { to: "/cart", label: T.nav.cart },
    { to: "/profile", label: T.nav.profile },
  ];

  return (
    <header className="relative -mx-4 -mt-4 overflow-hidden rounded-b-[2.5rem] bg-brand pb-24 text-white md:-mx-8 md:pb-28">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <span className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10" />
        <span className="absolute -left-10 bottom-6 h-32 w-32 rounded-full bg-white/10" />
        <span className="animate-drift absolute right-[12%] top-[46%] text-3xl opacity-40">🍟</span>
        <span className="animate-drift absolute left-[55%] top-6 text-2xl opacity-30 [animation-delay:1.5s]">🌶️</span>
        <span className="animate-drift absolute bottom-10 left-[38%] text-2xl opacity-30 [animation-delay:3s]">🍅</span>
      </div>

      <div className="relative mx-auto max-w-6xl px-5 pt-6 md:px-8 md:pt-8">
        <nav className="mb-6 hidden items-center justify-between md:flex" aria-label="Primary">
          <Link to="/" aria-label={T.app.name} className="flex items-center">
            <img src="/logo.png" alt={T.app.name} className="h-10 w-10 rounded-xl bg-white object-contain p-0.5 shadow-xs" />
          </Link>
          <div className="flex gap-8">
            {desktopLinks.map((t) => (
              <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) =>
                cn("relative pb-1 text-sm font-medium transition-opacity after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:rounded-full after:bg-current after:transition-transform",
                  isActive ? "opacity-100 after:scale-x-100" : "opacity-80 hover:opacity-100 after:scale-x-0")}>
                {t.label}
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="animate-rise grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <button type="button" onClick={onAddress} aria-label={T.home.chooseAddress} className="min-w-0 rounded-2xl text-left">
            <p className="text-xs uppercase tracking-widest opacity-80">{T.home.deliverTo}</p>
            <p className="mt-1 flex items-center gap-1.5 text-base font-semibold md:text-xl">
              <MapPin className="animate-bounce-soft h-5 w-5 shrink-0 fill-white text-brand" />
              <span className="truncate">{title || line || T.home.addAddress}</span>
              <ChevronDown className="h-4 w-4 shrink-0 opacity-80" />
            </p>
          </button>
          <div className="flex shrink-0 gap-2">
            <GlassBadge count={count} to="/cart" label={T.nav.cart}><ShoppingCart className="h-5 w-5" /></GlassBadge>
            <GlassBadge count={unread} to={session ? "/notifications" : "/login"} label={T.notif.title}><Bell className="animate-wiggle h-5 w-5" /></GlassBadge>
          </div>
        </div>

        <h1 className="animate-rise mt-6 text-3xl font-bold leading-tight [animation-delay:0.08s] md:text-5xl">
          Hungry{firstName ? `, ${firstName}` : ""}? <span className="inline-block origin-bottom-right animate-wiggle">👋</span>
          <span className="block text-lg font-medium opacity-90 md:text-2xl">{T.app.tagline}</span>
        </h1>

        <div className="animate-rise mt-5 flex gap-3 [animation-delay:0.16s]">
          <label className="flex flex-1 items-center gap-3 rounded-2xl bg-white px-4 py-3.5 text-ink shadow-soft transition-shadow focus-within:ring-3 focus-within:ring-white/50">
            <Search className="h-5 w-5 shrink-0 text-brand" />
            <input
              type="search"
              enterKeyHint="search"
              value={q}
              onChange={(e) => onQ(e.target.value)}
              placeholder={T.menu.search}
              aria-label={T.menu.search}
              className="w-full min-w-0 bg-transparent text-sm font-medium outline-none placeholder:text-muted"
            />
            {q && (
              <button type="button" onClick={() => onQ("")} aria-label={T.home.closeSearch} className="rounded-full p-0.5 text-muted hover:bg-black/5">
                <X size={16} />
              </button>
            )}
          </label>
          <button
            type="button"
            onClick={onFilters}
            aria-label={T.home.filters}
            className="relative grid w-14 shrink-0 place-items-center rounded-2xl bg-white/20 text-white backdrop-blur transition-transform hover:rotate-90 active:scale-90"
          >
            <SlidersHorizontal className="h-5 w-5" />
            {filtersActive && <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-white ring-2 ring-brand" />}
          </button>
        </div>
      </div>
    </header>
  );
}

/** Floating "Popular right now" card overlapping the curved red header. */
export function PopularFloatingCard({
  items, title, cartLines, canOrder, onSeeAll, onOpen, onAdd,
}: {
  items: FoodItem[]; title: string; cartLines: Record<string, number>; canOrder: boolean;
  onSeeAll: () => void; onOpen: (item: FoodItem) => void; onAdd: (id: string, qty: number) => void;
}) {
  if (!items.length) return null;
  return (
    <section className="animate-rise relative z-10 -mt-16 rounded-3xl bg-white p-4 shadow-soft [animation-delay:0.2s] md:p-6">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-semibold md:text-xl">
          <Flame className="h-5 w-5 text-brand" />{title}
        </h2>
        <button type="button" onClick={onSeeAll} className="text-sm font-medium text-brand hover:underline">
          {T.home.viewAll}
        </button>
      </div>
      <div className="no-scrollbar -mx-4 mt-3 flex snap-x gap-3 overflow-x-auto scroll-px-4 px-4 pb-1 md:mx-0 md:grid md:grid-cols-4 md:px-0">
        {items.slice(0, 4).map((m, i) => {
          const inCart = cartLines[m.id] ?? 0;
          const sold = m.qty <= 0;
          return (
            <article key={m.id} className="animate-pop group grid w-60 shrink-0 snap-start grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-2xl bg-black/[0.03] p-2 pr-3 transition-colors hover:bg-black/[0.06] md:w-auto" style={{ animationDelay: `${0.3 + i * 0.08}s` }}>
              <button type="button" onClick={() => onOpen(m)} className="relative h-16 w-16 overflow-hidden rounded-xl">
                <ItemPhoto url={m.photo_url} tag={m.tag} className={cn("h-full w-full transition-transform duration-500 group-hover:scale-110", sold && "opacity-50 grayscale")} />
                <span className="absolute left-1 top-1 rounded-md bg-brand px-1 text-[10px] font-bold text-white">#{i + 1}</span>
              </button>
              <div className="min-w-0">
                <button type="button" onClick={() => onOpen(m)} className="w-full text-left">
                  <p className="truncate text-sm font-semibold">{m.name}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-muted"><TagDot tag={m.tag} className="h-3.5 w-3.5" />{T.tag[m.tag]}</p>
                </button>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-sm font-bold text-brand">{inr(m.price)}</span>
                  {sold || !canOrder ? null : inCart > 0 ? (
                    <QtyStepper size="sm" qty={inCart} max={m.qty} onChange={(n) => onAdd(m.id, n)} />
                  ) : (
                    <button type="button" aria-label={`${T.menu.add} ${m.name}`} onClick={() => { navigator.vibrate?.(8); onAdd(m.id, 1); }}
                      className="grid h-7 w-7 place-items-center rounded-lg bg-brand text-white transition-transform hover:scale-110 active:scale-75">
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

/** 2-column offers strip matching red-pepper-meal-run (shimmer promo card + dark delivery card). */
export function OffersStrip({
  chip, title, sub, cta, onCta, photo, onBrowse,
}: {
  chip: string; title: string; sub: string; cta: string; onCta: () => void; photo: { url: string | null; tag: Tag }; onBrowse: () => void;
}) {
  return (
    <section className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-[2fr_1fr] md:px-0" aria-label="Highlights">
      <article className="bg-promo shadow-soft animate-rise relative grid w-[88%] shrink-0 snap-start grid-cols-[minmax(0,1fr)_40%] items-center overflow-hidden rounded-3xl p-5 text-white [animation-delay:0.35s] md:w-auto md:p-8">
        <span aria-hidden className="animate-shine pointer-events-none absolute inset-y-0 left-0 w-1/4 bg-white/20" />
        <div className="relative min-w-0">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide">
            <Flame className="h-3.5 w-3.5" />{chip}
          </span>
          <h2 className="mt-2 text-3xl font-bold leading-none md:text-5xl">{title}</h2>
          <p className="mt-2 line-clamp-2 text-sm opacity-95 md:text-base">{sub}</p>
          <button type="button" onClick={onCta} className="mt-4 inline-flex items-center gap-1 rounded-full bg-white px-5 py-2 text-sm font-semibold text-brand transition-transform hover:scale-105 active:scale-95">
            {cta} <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        <div className="relative">
          <span aria-hidden className="animate-spin-slow absolute -inset-2 rounded-full border-2 border-dashed border-white/50" />
          <ItemPhoto url={photo.url} tag={photo.tag} className="animate-floaty shadow-soft relative aspect-square w-full rounded-full" />
        </div>
      </article>

      <article className="animate-rise relative flex w-[70%] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-3xl bg-ink p-5 text-white shadow-soft [animation-delay:0.45s] md:w-auto md:p-8">
        <span aria-hidden className="animate-drift absolute -bottom-6 -right-4 text-8xl">🛵</span>
        <div className="relative">
          <p className="text-xs uppercase tracking-widest opacity-70">{T.home.heroCod}</p>
          <h2 className="mt-1 text-2xl font-bold md:text-3xl">{T.home.heroDeliveryLines.join(" ")}</h2>
        </div>
        <button type="button" onClick={onBrowse} className="relative mt-6 inline-flex w-fit items-center gap-1 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white transition-transform hover:scale-105">
          {T.home.heroBrowse} <ArrowRight className="h-4 w-4" />
        </button>
      </article>
    </section>
  );
}

/** Pill filter & sort chips. */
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
      <h2 className="text-xl font-semibold tracking-tight md:text-2xl">{title}</h2>
      {onSeeAll && <button type="button" onClick={onSeeAll} className="text-sm font-medium text-brand hover:underline">{T.home.viewAll}</button>}
    </div>
  );
}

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
      <div ref={ref} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto scroll-smooth rounded-3xl shadow-soft"
        onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        onPointerDown={() => { paused.current = true; setTimeout(() => { paused.current = false; }, 9000); }}>
        {slides.map((s) => (
          <div key={s.key} className="bg-promo relative h-[11.5rem] min-w-full snap-center overflow-hidden p-5 text-white">
            <div className="relative z-10 max-w-[58%]">
              <span className="inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">{s.chip}</span>
              <h2 className="mt-1.5 text-[24px] font-black leading-[1.04] tracking-tight">{s.lines.map((l) => <span key={l} className="block">{l}</span>)}</h2>
              <p className="mt-1.5 line-clamp-2 text-[11.5px] font-medium leading-snug text-white/90">{s.sub}</p>
              <button type="button" onClick={s.onCta} className="mt-3 inline-flex items-center gap-1 rounded-full bg-white px-4 py-1.5 text-xs font-extrabold text-brand shadow-sm active:scale-95">{s.cta}</button>
            </div>
            <div className="absolute right-3 top-1/2 h-[8.25rem] w-[8.25rem] -translate-y-1/2 overflow-hidden rounded-2xl shadow-float ring-2 ring-white/80"><ItemPhoto url={s.photo.url} tag={s.photo.tag} className="h-full w-full" /></div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-center gap-1.5" aria-hidden>
        {slides.map((s, k) => <span key={s.key} className={cn("h-1.5 rounded-full transition-all", k === i ? "w-6 bg-brand" : "w-1.5 bg-black/20")} />)}
      </div>
    </section>
  );
}

export function CategoryTiles({ tiles, active, onPick }: { tiles: { id: string; name: string; item?: FoodItem }[]; active: string; onPick: (id: string) => void }) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 pt-1 md:mx-0 md:px-0" role="tablist" aria-label="Categories">
      {tiles.map((t) => {
        const on = active === t.id;
        return (
          <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => onPick(t.id)} className="flex w-[64px] shrink-0 flex-col items-center gap-1.5">
            <span className={cn("block h-[58px] w-[58px] overflow-hidden rounded-full bg-white shadow-card transition", on ? "ring-2 ring-brand ring-offset-2 ring-offset-white" : "ring-1 ring-black/[0.06]")}>
              {t.item ? <ItemPhoto url={t.item.photo_url} tag={t.item.tag} className="h-full w-full" /> : <img src="/food-photos/dumplings.jpg" alt="" className="h-full w-full object-cover" />}
            </span>
            <span className={cn("line-clamp-2 text-center text-[11.5px] font-bold leading-tight", on ? "text-brand" : "text-ink")}>{t.name}</span>
          </button>
        );
      })}
    </div>
  );
}

export function PromoCard({ title, text, cta, onCta }: { title: string; text: string; cta: string; onCta: () => void }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-brand/15 bg-brand-50 p-4">
      <div className="min-w-0 flex-1"><p className="font-extrabold text-brand-hover">{title}</p><p className="mt-0.5 truncate text-sm text-muted">{text}</p></div>
      <button type="button" onClick={onCta} className="shrink-0 rounded-full bg-brand px-4 py-2 text-xs font-extrabold text-white shadow-sm active:scale-95">{cta}</button>
    </div>
  );
}
