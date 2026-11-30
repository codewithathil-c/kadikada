import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, Clock, Plus, ShoppingBag } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { useShop } from "@/lib/shop";
import { useCart } from "@/lib/cart";
import { useFavs } from "@/lib/favs";
import { setSelectedAddress, useSelectedAddress } from "@/lib/address";
import { inr, orderingState, to12h } from "@/lib/format";
import { Empty, ErrorBox, Input, Sheet, Skeleton } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { DishCard, DishSkeletons } from "@/components/DishCard";
import { ItemSheet } from "@/components/ItemSheet";
import { AddressForm } from "@/components/AddressForm";
import { StickyBar } from "@/components/StickyBar";
import { AddressBar, CategoryCircle, DietTiles, FilterChips, HeroCarousel, SectionHead, SpecialCard, type Slide } from "@/components/home/parts";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Address, FoodItem, Tag } from "@/lib/types";

type Sort = "rec" | "low" | "high";

export default function Menu() {
  useTick(30000);
  const nav = useNavigate();
  const { settings, categories } = useShop();
  const cart = useCart();
  const favs = useFavs();
  const [q, setQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [diet, setDiet] = useState<"all" | Tag>("all");
  const [cat, setCat] = useState("all");
  const [favsOnly, setFavsOnly] = useState(false);
  const [cap, setCap] = useState(0);
  const [sort, setSort] = useState<Sort>("rec");
  const [sheet, setSheet] = useState<null | "filters" | "address" | "cats" | "special">(null);
  const [addingAddr, setAddingAddr] = useState(false);
  const [open, setOpen] = useState<FoodItem | null>(null);

  const { data, loading, error, reload } = useData(
    async () => unwrap(await supabase.from("food_items").select("*").eq("approval", "approved").eq("available", true).order("name")) as FoodItem[],
    [], ["food_items"]);
  const addrs = useData(async () => unwrap(await supabase.from("addresses").select("*, delivery_areas(name, charge)").order("created_at")) as Address[], []);
  const selId = useSelectedAddress();
  const addr = addrs.data?.find((a) => a.id === selId) ?? addrs.data?.[0];
  const addrLine = addr ? `${addr.label || addr.house}, ${addr.delivery_areas?.name ?? ""}`.replace(/, $/, "") : T.home.addAddress;
  const state = orderingState(settings);

  const query = q.trim().toLowerCase();
  const filtersActive = !!query || diet !== "all" || cat !== "all" || favsOnly || cap > 0 || sort !== "rec";
  const filtered = useMemo(() => {
    let r = (data ?? []).filter((i) => (diet === "all" || i.tag === diet) && (cat === "all" || i.category_id === cat) && (!favsOnly || favs.has(i.id)) && (!cap || i.price <= cap)
      && (!query || i.name.toLowerCase().includes(query) || (i.description ?? "").toLowerCase().includes(query)));
    if (sort === "low") r = [...r].sort((a, b) => a.price - b.price); else if (sort === "high") r = [...r].sort((a, b) => b.price - a.price);
    return r;
  }, [data, diet, cat, favsOnly, cap, sort, query, favs]);

  const specials = useMemo(() => [...(data ?? [])].filter((i) => i.qty > 0)
    .sort((a, b) => (a.qty <= 5 ? 0 : 1) - (b.qty <= 5 ? 0 : 1) || +new Date(b.created_at ?? 0) - +new Date(a.created_at ?? 0)).slice(0, 8), [data]);
  const photoOf = (catId: string) => (data ?? []).find((i) => i.category_id === catId && i.photo_url) ?? (data ?? []).find((i) => i.category_id === catId);
  const sections = useMemo(() => categories.map((c) => ({ id: c.id, name: c.name, items: (data ?? []).filter((i) => i.category_id === c.id) })).filter((s) => s.items.length), [categories, data]);

  const goMenu = () => document.getElementById("all-snacks")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const minCharge = Math.min(...(addrs.data?.map((a) => a.delivery_areas?.charge ?? Infinity) ?? [Infinity]));
  const slides: Slide[] = [];
  const first = specials[0] ?? data?.[0];
  if (settings && first) slides.push({ key: "shop", kicker: T.home.kickerToday, title: T.home.heroOpenTitle,
    sub: state.open ? T.home.heroOpenSub(to12h(settings.close_time)) : state.reason === "closed" ? settings.closed_message : T.home.heroClosedSub(to12h(settings.open_time)),
    badge: state.open ? T.home.heroOpenBadge : T.home.heroClosedBadge, cta: state.open ? T.home.heroOrder : T.home.heroBrowse, onCta: goMenu, photo: { url: first.photo_url, tag: first.tag } });
  const feat = specials[1];
  if (feat) slides.push({ key: "dish", kicker: T.home.heroDishKicker, title: feat.name, sub: feat.qty <= 5 ? T.home.heroLeft(feat.qty) : feat.description ?? T.menu.perUnit(T.unit[feat.unit]), badge: inr(feat.price), cta: T.home.heroAdd, onCta: () => setOpen(feat), photo: { url: feat.photo_url, tag: feat.tag } });
  const third = specials[2] ?? first;
  if (third && Number.isFinite(minCharge)) slides.push({ key: "delivery", kicker: T.menu.tagline, title: T.home.heroDeliveryTitle, sub: T.home.heroDeliverySub(inr(minCharge)), badge: T.home.heroCod, cta: T.home.heroBrowse, onCta: goMenu, photo: { url: third.photo_url, tag: third.tag } });

  const inCart = (data ?? []).filter((i) => cart.lines[i.id]);
  const cartTotal = inCart.reduce((s, i) => s + i.price * cart.lines[i.id], 0);
  const cartCount = inCart.reduce((s, i) => s + cart.lines[i.id], 0);
  const clear = () => { setQ(""); setDiet("all"); setCat("all"); setFavsOnly(false); setCap(0); setSort("rec"); };
  const card = (i: FoodItem) => <DishCard key={i.id} item={i} inCart={cart.lines[i.id] ?? 0} canOrder={state.open} onOpen={() => setOpen(i)} onSet={(n) => cart.set(i.id, n)} />;

  return (
    <div className="space-y-5 pb-20 md:mx-auto md:max-w-3xl">
      <div className="sticky top-0 z-30 -mx-4 space-y-3 bg-white px-4 pb-2 pt-3 shadow-[0_6px_12px_-10px_rgb(35_26_20/0.25)] md:-mx-6 md:px-6">
        <AddressBar line={addrLine} onAddress={() => setSheet("address")} searchOpen={searchOpen} onSearch={() => { setSearchOpen(!searchOpen); if (searchOpen) setQ(""); }} />
        {searchOpen && <Input autoFocus type="search" enterKeyHint="search" placeholder={T.menu.search} value={q} onChange={(e) => setQ(e.target.value)} aria-label={T.menu.search} />}
      </div>

      <DietTiles value={diet} onChange={setDiet} />
      <FilterChips favs={favsOnly} onFavs={() => setFavsOnly(!favsOnly)} cap={cap} onCap={setCap} sortActive={sort !== "rec"} onOpenFilters={() => setSheet("filters")} favCount={favs.ids.length} />

      {!state.open && settings && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <span className="rounded-full bg-amber-100 p-2 text-amber-800"><Clock size={20} /></span>
          <div><p className="font-bold text-amber-950">{state.reason === "closed" ? settings.closed_message : T.menu.outsideHours}</p>
            <p className="text-sm text-amber-900/80">{state.reason === "closed" ? T.menu.opensAt(to12h(settings.open_time), to12h(settings.close_time)) : state.phase === "after" ? T.menu.closedTomorrowHint(to12h(settings.open_time)) : T.menu.closedHint(to12h(settings.open_time))}</p></div>
        </div>
      )}

      {loading ? <><Skeleton className="h-[11.5rem] rounded-3xl" /><DishSkeletons n={4} /></> : error ? <ErrorBox message={error} retry={reload} /> : filtersActive ? (
        <section>
          <div className="mb-3 flex items-center justify-between"><p className="font-bold">{T.home.results(filtered.length)}</p><button className="text-sm font-bold text-brand" onClick={clear}>{T.home.clearFilters}</button></div>
          {filtered.length === 0 ? <Empty emoji="🔍" title={T.home.noMatch} hint={T.menu.noMatchHint} /> : <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{filtered.map(card)}</div>}
        </section>
      ) : !data?.length ? <Empty emoji="🥜" title={T.menu.emptyTitle} hint={T.menu.emptyHint} /> : (
        <>
          {slides.length > 0 && <HeroCarousel slides={slides} />}

          {sections.length > 0 && (
            <section>
              <SectionHead title={T.home.categories} onSeeAll={() => setSheet("cats")} />
              <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-1">
                {sections.map((s) => <CategoryCircle key={s.id} name={s.name} item={photoOf(s.id)} active={cat === s.id} onClick={() => setCat(cat === s.id ? "all" : s.id)} />)}
              </div>
            </section>
          )}

          {specials.length > 0 && (
            <section>
              <SectionHead title={T.home.special} onSeeAll={() => setSheet("special")} />
              <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
                {specials.map((i) => <SpecialCard key={i.id} item={i} inCart={cart.lines[i.id] ?? 0} canOrder={state.open} onOpen={() => setOpen(i)} onSet={(n) => cart.set(i.id, n)} />)}
              </div>
            </section>
          )}

          <section id="all-snacks" className="scroll-mt-20 space-y-6">
            <SectionHead title={T.home.allSnacks} />
            {sections.map((s) => (
              <div key={s.id}>
                <div className="mb-3 flex items-baseline justify-between"><h3 className="text-base font-extrabold">{s.name}</h3><span className="text-xs font-medium text-muted">{T.menu.count(s.items.length)}</span></div>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{s.items.map(card)}</div>
              </div>
            ))}
          </section>
        </>
      )}

      {cartCount > 0 && (
        <StickyBar>
          <Link to="/cart" className="flex items-center justify-between rounded-2xl bg-brand px-4 py-3.5 text-white shadow-float transition active:scale-[0.99]">
            <span className="flex items-center gap-3"><ShoppingBag size={22} /><span><span className="block text-xs font-medium opacity-90">{T.menu.count(cartCount)}</span><span className="block text-base font-extrabold leading-tight">{inr(cartTotal)}</span></span></span>
            <span className="flex items-center gap-1 text-[15px] font-bold">{T.menu.viewCart}<ChevronRight size={20} /></span>
          </Link>
        </StickyBar>
      )}

      <ItemSheet item={open} canOrder={state.open} onClose={() => setOpen(null)} />

      <Sheet open={sheet === "filters"} onClose={() => setSheet(null)} title={T.home.filters}>
        <div className="space-y-5">
          <div><p className="mb-2 font-bold">{T.home.sortBy}</p><div className="space-y-2" role="radiogroup">
            {(["rec", "low", "high"] as Sort[]).map((s) => <button key={s} role="radio" aria-checked={sort === s} onClick={() => setSort(s)} className={cn("flex w-full items-center justify-between rounded-xl border-2 px-4 py-3 text-left font-semibold", sort === s ? "border-brand bg-brand-50" : "border-black/[0.07] bg-white")}>{T.home.sort[s]}<span className={cn("h-5 w-5 rounded-full border-2", sort === s ? "border-brand bg-brand ring-4 ring-brand/15" : "border-black/25")} /></button>)}
          </div></div>
          <div><p className="mb-2 font-bold">{T.home.price}</p><div className="flex flex-wrap gap-2">
            {[0, 30, 60, 100].map((n) => <button key={n} aria-pressed={cap === n} onClick={() => setCap(n)} className={cn("rounded-full px-4 py-2 text-sm font-semibold", cap === n ? "bg-brand text-white" : "bg-black/[0.06]")}>{n ? T.home.under(n) : T.home.any}</button>)}
          </div></div>
          <div className="grid grid-cols-2 gap-2"><Button variant="outline" size="lg" onClick={() => { setSort("rec"); setCap(0); }}>{T.home.reset}</Button><Button size="lg" onClick={() => setSheet(null)}>{T.home.done}</Button></div>
        </div>
      </Sheet>

      <Sheet open={sheet === "cats"} onClose={() => setSheet(null)} title={T.home.categories}>
        <div className="grid grid-cols-3 gap-y-5">
          {sections.map((s) => <div key={s.id} className="flex justify-center"><CategoryCircle name={s.name} item={photoOf(s.id)} active={cat === s.id} size={76} onClick={() => { setCat(cat === s.id ? "all" : s.id); setSheet(null); }} /></div>)}
        </div>
      </Sheet>

      <Sheet open={sheet === "special"} onClose={() => setSheet(null)} title={T.home.special}>
        <div className="grid grid-cols-2 gap-3">{specials.map(card)}</div>
      </Sheet>

      <Sheet open={sheet === "address"} onClose={() => setSheet(null)} title={T.home.address}>
        <div className="space-y-2.5" role="radiogroup">
          {addrs.data?.map((a) => {
            const sel = a.id === addr?.id;
            return (
              <button key={a.id} role="radio" aria-checked={sel} onClick={() => { setSelectedAddress(a.id); setSheet(null); }}
                className={cn("flex w-full items-start gap-3 rounded-2xl border-2 p-3.5 text-left", sel ? "border-brand bg-brand-50" : "border-black/[0.07] bg-white")}>
                <span className={cn("mt-0.5 h-5 w-5 shrink-0 rounded-full border-2", sel ? "border-brand bg-brand ring-4 ring-brand/15" : "border-black/25")} />
                <span className="min-w-0 flex-1"><span className="block font-bold">{a.label || a.house}</span><span className="block text-sm text-muted">{[a.house, a.street, a.landmark].filter(Boolean).join(", ")}</span></span>
                <span className="shrink-0 text-sm font-bold">{inr(a.delivery_areas?.charge)}</span>
              </button>
            );
          })}
          <Button variant="outline" className="w-full border-dashed" onClick={() => { setSheet(null); setAddingAddr(true); }}><Plus size={16} />{T.addr.add}</Button>
          {addrs.data?.length ? <Button size="lg" className="w-full" onClick={() => nav("/cart")}>{T.menu.viewCart}</Button> : null}
        </div>
      </Sheet>
      <AddressForm open={addingAddr} onClose={() => setAddingAddr(false)} onSaved={(id) => { addrs.reload(); setSelectedAddress(id); }} />
    </div>
  );
}
