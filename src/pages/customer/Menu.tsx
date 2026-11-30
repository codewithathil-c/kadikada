import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Clock, Search, ShoppingBag, X } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useShop } from "@/lib/shop";
import { useCart } from "@/lib/cart";
import { greetingKey, inr, orderingState, to12h } from "@/lib/format";
import { Empty, ErrorBox, Input } from "@/components/ui/kit";
import { DishCard, DishSkeletons } from "@/components/DishCard";
import { ItemSheet } from "@/components/ItemSheet";
import { StickyBar } from "@/components/StickyBar";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { FoodItem } from "@/lib/types";

function StatusPill({ state, s }: { state: ReturnType<typeof orderingState>; s: NonNullable<ReturnType<typeof useShop>["settings"]> }) {
  const open = state.open;
  const text = open ? T.menu.pillOpen(to12h(s.close_time)) : state.reason === "closed" ? s.closed_message : state.phase === "after" ? T.menu.pillTomorrow(to12h(s.open_time)) : T.menu.pillOpensAt(to12h(s.open_time));
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold", open ? "bg-leaf-50 text-leaf" : "bg-amber-100 text-amber-900")}>
      <span className={cn("h-2 w-2 rounded-full", open ? "bg-leaf" : "bg-amber-600")} />{text}
    </span>
  );
}

export default function Menu() {
  useTick(30000);
  const { settings, categories } = useShop();
  const { profile } = useAuth();
  const cart = useCart();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [open, setOpen] = useState<FoodItem | null>(null);
  const { data, loading, error, reload } = useData(
    async () => unwrap(await supabase.from("food_items").select("*").eq("approval", "approved").eq("available", true).order("name")) as FoodItem[],
    [], ["food_items"]);
  const state = orderingState(settings);
  const first = (profile?.name ?? "").trim().split(/\s+/)[0];

  const query = q.trim().toLowerCase();
  const filtered = useMemo(() => (data ?? []).filter((i) =>
    (cat === "all" || i.category_id === cat) && (!query || i.name.toLowerCase().includes(query) || (i.description ?? "").toLowerCase().includes(query))), [data, cat, query]);
  const sections = useMemo(() => {
    if (cat !== "all" || query) return [{ id: "flat", name: "", items: filtered }];
    const out = categories.map((c) => ({ id: c.id, name: c.name, items: filtered.filter((i) => i.category_id === c.id) }));
    const other = filtered.filter((i) => !categories.some((c) => c.id === i.category_id));
    if (other.length) out.push({ id: "other", name: T.menu.otherSection, items: other });
    return out.filter((s) => s.items.length);
  }, [filtered, categories, cat, query]);

  const inCart = (data ?? []).filter((i) => cart.lines[i.id]);
  const cartTotal = inCart.reduce((s, i) => s + i.price * cart.lines[i.id], 0);
  const cartCount = inCart.reduce((s, i) => s + cart.lines[i.id], 0);

  return (
    <div className="pb-20">
      <div className="mb-3">
        <h1 className="text-[22px] font-extrabold leading-tight tracking-tight">{T.menu.greeting[greetingKey()]}{first ? `, ${first}` : ""} <span aria-hidden>👋</span></h1>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          {settings && state.open && <StatusPill state={state} s={settings} />}
          <span className="text-sm text-muted">{T.menu.tagline}</span>
        </div>
      </div>

      {!state.open && settings && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <span className="rounded-full bg-amber-100 p-2 text-amber-800"><Clock size={20} /></span>
          <div>
            <p className="font-bold text-amber-950">{state.reason === "closed" ? settings.closed_message : T.menu.outsideHours}</p>
            <p className="text-sm text-amber-900/80">{state.reason === "closed" ? T.menu.opensAt(to12h(settings.open_time), to12h(settings.close_time)) : state.phase === "after" ? T.menu.closedTomorrowHint(to12h(settings.open_time)) : T.menu.closedHint(to12h(settings.open_time))}</p>
          </div>
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-3.5 text-black/55" size={20} />
        <Input className="pl-11 pr-10" type="search" enterKeyHint="search" placeholder={T.menu.search} value={q} onChange={(e) => setQ(e.target.value)} aria-label={T.menu.search} />
        {q && <button aria-label={T.menu.clear} onClick={() => setQ("")} className="absolute right-2 top-2 rounded-full p-1.5 text-black/60 hover:bg-black/5"><X size={18} /></button>}
      </div>
      <div className="sticky top-14 z-20 -mx-4 bg-cream/90 px-4 py-2.5 backdrop-blur-md md:-mx-6 md:px-6">
        <div className="no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto px-4 md:-mx-6 md:px-6" role="tablist" aria-label="Categories">
          {[{ id: "all", name: T.common.all }, ...categories].map((c) => (
            <button key={c.id} role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)}
              className={cn("shrink-0 snap-start rounded-full border px-4 py-2 text-sm font-semibold transition", cat === c.id ? "border-brand bg-brand text-white shadow-sm" : "border-black/12 bg-white text-ink hover:bg-black/[0.03]")}>{c.name}</button>
          ))}
        </div>
      </div>

      <div className="mt-1">
        {loading ? <DishSkeletons /> : error ? <ErrorBox message={error} retry={reload} /> : filtered.length === 0 ? (
          query || cat !== "all" ? <Empty emoji="🔍" title={T.menu.noMatchTitle} hint={T.menu.noMatchHint}><button className="text-sm font-semibold text-brand underline" onClick={() => { setQ(""); setCat("all"); }}>{T.menu.clear}</button></Empty>
            : <Empty emoji="🥜" title={T.menu.emptyTitle} hint={T.menu.emptyHint} />
        ) : (
          <div className="space-y-6">
            {query && <p className="text-sm text-muted">{T.menu.results(filtered.length)}</p>}
            {sections.map((s) => (
              <section key={s.id} aria-label={s.name || undefined}>
                {s.name && <div className="mb-3 flex items-baseline justify-between"><h2 className="text-lg font-extrabold">{s.name}</h2><span className="text-xs font-medium text-muted">{T.menu.count(s.items.length)}</span></div>}
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                  {s.items.map((i) => <DishCard key={i.id} item={i} inCart={cart.lines[i.id] ?? 0} canOrder={state.open} onOpen={() => setOpen(i)} onSet={(n) => cart.set(i.id, n)} />)}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {cartCount > 0 && (
        <StickyBar>
          <Link to="/cart" className="flex items-center justify-between rounded-2xl bg-brand px-4 py-3.5 text-white shadow-float transition active:scale-[0.99]">
            <span className="flex items-center gap-3"><ShoppingBag size={22} /><span><span className="block text-xs font-medium opacity-90">{T.menu.count(cartCount)}</span><span className="block text-base font-extrabold leading-tight">{inr(cartTotal)}</span></span></span>
            <span className="flex items-center gap-1 text-[15px] font-bold">{T.menu.viewCart}<ChevronRight size={20} /></span>
          </Link>
        </StickyBar>
      )}
      <ItemSheet item={open} canOrder={state.open} onClose={() => setOpen(null)} />
    </div>
  );
}
