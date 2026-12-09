import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Clock, MessageCircle, Timer } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { useShop } from "@/lib/shop";
import { useCart } from "@/lib/cart";
import { useFavs } from "@/lib/favs";
import { setGuestLocation, setSelectedAddress, useGuestLocation, useSelectedAddress } from "@/lib/address";
import { inr } from "@/lib/format";
import { dayName, fmtLeft, nextDelivery, slotWindow, t12, waLink } from "@/lib/schedule";
import { useAuth } from "@/lib/auth";
import { Empty, ErrorBox, Sheet, Skeleton } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { DishCard, DishSkeletons } from "@/components/DishCard";
import { ItemSheet } from "@/components/ItemSheet";
import { AddressForm } from "@/components/AddressForm";
import { LocationSheet } from "@/components/LocationSheet";
import type { LatLng } from "@/components/MapPin";
import { CategoryTiles, FilterChips, HomeHeader, OffersStrip, PopularFloatingCard, PromoCard, SectionHead } from "@/components/home/parts";
import { T, dishName } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Address, FoodItem, Tag } from "@/lib/types";

type Sort = "rec" | "low" | "high";
interface LastOrder { order_no: number; order_items: { item_id: string | null; name: string; qty: number }[] }

export default function Menu() {
  useTick(30000);
  const nav = useNavigate();
  const { settings, categories, slots, loaded } = useShop();
  const { session, profile } = useAuth();
  const next = nextDelivery(slots);
  const stockDay = next?.date ?? null;
  const cart = useCart();
  const favs = useFavs();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [diet, setDiet] = useState<"all" | Tag>("all");
  const [favsOnly, setFavsOnly] = useState(false);
  const [cap, setCap] = useState(0);
  const [sort, setSort] = useState<Sort>("rec");
  const [sheet, setSheet] = useState<null | "filters" | "address" | "popular">(null);
  const [addingAddr, setAddingAddr] = useState(false);
  const [defaultPin, setDefaultPin] = useState<LatLng | null>(null);
  const [open, setOpen] = useState<FoodItem | null>(null);

  // qty on each dish = how many are still left for the next delivery day (food_items.qty is the maker's max per day)
  const itemsRes = useData(async () => unwrap(await supabase.from("food_items").select("*").eq("approval", "approved").eq("available", true).order("name")) as FoodItem[], [], ["food_items"]);
  const remRes = useData(async () => loaded ? ((await supabase.rpc("menu_remaining", { p_date: stockDay })).data ?? []) as { item_id: string; remaining: number }[] : [], [loaded, stockDay]);
  const loading = itemsRes.loading;
  const error = itemsRes.error;
  const reload = () => { itemsRes.reload(); remRes.reload(); };
  const data = useMemo(() => {
    if (!itemsRes.data) return null;
    const left = new Map((remRes.data ?? []).map((r) => [r.item_id, r.remaining]));
    return itemsRes.data.map((i) => ({ ...i, name: dishName(i), qty: Math.max(0, left.get(i.id) ?? i.qty) }));
  }, [itemsRes.data, remRes.data]);
  const addrs = useData(async () => session ? unwrap(await supabase.from("addresses").select("*, delivery_areas(name, charge)").order("created_at")) as Address[] : [], [session?.user.id]);
  const pop = useData(async () => { const r = await supabase.rpc("popular_items", { p_days: 30 }); return r.error ? null : (r.data as { item_id: string; orders: number }[]); }, [session?.user.id]);   // null if not installed or guest
  const last = useData(async () => session ? (unwrap(await supabase.from("orders").select("order_no, order_items(item_id, name, qty)").eq("status", "delivered").order("created_at", { ascending: false }).limit(1)) as LastOrder[])[0] ?? null : null, [session?.user.id]);

  const selId = useSelectedAddress();
  const guestLoc = useGuestLocation();
  const addr = addrs.data?.find((a) => a.id === selId) ?? addrs.data?.[0];
  const locTitle = guestLoc?.title ?? (addr ? (addr.label || addr.delivery_areas?.name || addr.house) : undefined);
  const addrLine = guestLoc?.subtitle ?? (addr ? [addr.house, addr.street, addr.delivery_areas?.name].filter(Boolean).join(", ") : T.home.addAddress);
  const canOrder = !!settings?.is_open && !!next;
  const dayLabels = { today: T.today.today, tomorrow: T.today.tomorrow };

  const query = q.trim().toLowerCase();
  const filtersActive = diet !== "all" || favsOnly || cap > 0 || sort !== "rec";
  const browsing = !!query || cat !== "all" || filtersActive;
  const filtered = useMemo(() => {
    let r = (data ?? []).filter((i) => (diet === "all" || i.tag === diet) && (cat === "all" || i.category_id === cat) && (!favsOnly || favs.has(i.id)) && (!cap || i.price <= cap)
      && (!query || i.name.toLowerCase().includes(query) || (i.description ?? "").toLowerCase().includes(query)));
    if (sort === "low") r = [...r].sort((a, b) => a.price - b.price); else if (sort === "high") r = [...r].sort((a, b) => b.price - a.price);
    return r;
  }, [data, diet, cat, favsOnly, cap, sort, query, favs]);

  const byId = useMemo(() => new Map((data ?? []).map((i) => [i.id, i])), [data]);
  const popular = useMemo(() => {
    const ranked = (pop.data ?? []).map((p) => byId.get(p.item_id)).filter((i): i is FoodItem => !!i && i.qty > 0);
    if (ranked.length >= 3) return { items: ranked.slice(0, 8), real: true };
    const fresh = [...(data ?? [])].filter((i) => i.qty > 0).sort((a, b) => (a.qty <= 5 ? 0 : 1) - (b.qty <= 5 ? 0 : 1) || +new Date(b.created_at ?? 0) - +new Date(a.created_at ?? 0)).slice(0, 8);
    return { items: fresh, real: false };
  }, [pop.data, byId, data]);

  const photoOf = (catId: string) => (data ?? []).find((i) => i.category_id === catId && i.photo_url) ?? (data ?? []).find((i) => i.category_id === catId);
  const sections = useMemo(() => categories.map((c) => ({ id: c.id, name: c.name, items: (data ?? []).filter((i) => i.category_id === c.id) })).filter((s) => s.items.length), [categories, data]);
  const tiles = [{ id: "all", name: T.common.all }, ...sections.map((s) => ({ id: s.id, name: s.name, item: photoOf(s.id) }))];

  const goMenu = () => document.getElementById("all-snacks")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const p0 = popular.items[0] ?? data?.[0];
  const heroChip = !settings?.is_open ? settings?.closed_message ?? "" : next ? `${dayName(next.date, dayLabels)} · ${slotWindow(next.slot)}` : T.home.heroOpenBadge;
  const firstName = profile?.name?.trim().split(/\s+/)[0] ?? null;

  const clear = () => { setQ(""); setCat("all"); setDiet("all"); setFavsOnly(false); setCap(0); setSort("rec"); };
  const openDish = (i: FoodItem) => {
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches) {
      setSheet(null);
      nav(`/item/${i.id}`);
    } else {
      setOpen(i);
    }
  };
  const card = (i: FoodItem) => <DishCard key={i.id} item={i} inCart={cart.lines[i.id] ?? 0} canOrder={canOrder} onOpen={() => openDish(i)} onSet={(n) => cart.set(i.id, n)} />;
  const featuredCard = (i: FoodItem) => <DishCard key={i.id} featured item={i} inCart={cart.lines[i.id] ?? 0} canOrder={canOrder} onOpen={() => openDish(i)} onSet={(n) => cart.set(i.id, n)} />;
  const renderFeed = (items: FoodItem[]) => (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{items.slice(0, 4).map(card)}</div>
      {items.length > 4 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{items.slice(4).map(featuredCard)}</div>
      )}
    </div>
  );
  const reorder = () => {
    const l: Record<string, number> = {};
    last.data?.order_items.forEach((i) => { const it = i.item_id ? byId.get(i.item_id) : undefined; if (it && it.qty > 0) l[it.id] = Math.min(i.qty, it.qty); });
    cart.replace(l); nav("/cart");
  };
  const catName = tiles.find((t) => t.id === cat)?.name;

  return (
    <div className="space-y-6">
      <HomeHeader
        title={locTitle}
        line={addrLine}
        onAddress={() => setSheet("address")}
        q={q}
        onQ={setQ}
        onFilters={() => setSheet("filters")}
        filtersActive={filtersActive}
        firstName={firstName}
      />

      {loading ? <><Skeleton className="-mt-16 h-36 rounded-3xl" /><DishSkeletons n={4} /></> : error ? <ErrorBox message={error} retry={reload} /> : !data?.length ? <Empty image="/avatars/empty-menu.webp" imageClassName="mb-2 h-44 sm:h-52" title={T.menu.emptyTitle} hint={T.menu.emptyHint} /> : (
        <>
          {!browsing && (
            <PopularFloatingCard
              items={popular.items}
              title={popular.real ? T.home.popular : T.home.fresh}
              cartLines={cart.lines}
              canOrder={canOrder}
              onSeeAll={() => setSheet("popular")}
              onOpen={openDish}
              onAdd={(id, qty) => cart.set(id, qty)}
            />
          )}

          {settings && !settings.is_open ? (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <span className="rounded-full bg-amber-100 p-2 text-amber-800"><Clock size={20} /></span>
              <div><p className="font-bold text-amber-950">{T.menuPre.paused}</p><p className="text-sm text-amber-900/80">{settings.closed_message}</p></div>
            </div>
          ) : next && (
            <div className={cn("flex items-center gap-3 rounded-2xl p-3.5", next.cutoffLeftMs != null ? "bg-ink text-white" : "border border-amber-200 bg-amber-50 text-amber-950")}>
              <span className={cn("rounded-full p-2", next.cutoffLeftMs != null ? "bg-white/15" : "bg-amber-100 text-amber-800")}><Timer size={20} /></span>
              <p className="text-sm font-semibold leading-snug">{next.cutoffLeftMs != null
                ? T.menuPre.cutoff(next.slot.name, fmtLeft(next.cutoffLeftMs), t12(next.slot.cutoff_time))
                : T.menuPre.tomorrow(slotWindow(next.slot))}</p>
            </div>
          )}
          {settings?.banner && <div className="rounded-2xl bg-brand-50 p-3.5 text-sm font-semibold text-brand-hover">{settings.banner}</div>}

          {!browsing && settings && p0 && (
            <OffersStrip
              chip={heroChip}
              title={T.home.heroLines.join(" ")}
              sub={T.home.heroSub}
              cta={canOrder ? T.home.heroOrder : T.home.heroBrowse}
              onCta={goMenu}
              photo={{ url: p0.photo_url || "/food-photos/thali.jpg", tag: p0.tag }}
              onBrowse={goMenu}
            />
          )}

          <FilterChips
            onFilters={() => setSheet("filters")}
            filtersActive={filtersActive}
            diet={diet}
            onDiet={setDiet}
            favsOnly={favsOnly}
            onFavsOnly={() => setFavsOnly(!favsOnly)}
            sortLabel={sort === "rec" ? T.home.filters : T.home.sort[sort]}
          />
          <CategoryTiles tiles={tiles} active={cat} onPick={(id) => setCat(cat === id ? "all" : id)} />

          {browsing ? (
            <section>
              <div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-extrabold tracking-tight">{query ? T.home.results(filtered.length) : `${catName && cat !== "all" ? catName : T.home.allSnacks} · ${filtered.length}`}</h2><button className="text-sm font-bold text-brand" onClick={clear}>{T.home.clearFilters}</button></div>
              {filtered.length === 0 ? <Empty emoji="🔍" title={T.home.noMatch} hint={T.menu.noMatchHint} /> : renderFeed(filtered)}
            </section>
          ) : (
            <>
              {last.data && last.data.order_items.some((i) => i.item_id && byId.has(i.item_id)) ? (
                <PromoCard title={T.home.reorderTitle} text={last.data.order_items.map((i) => `${i.qty}× ${i.name}`).join(", ")} cta={T.home.reorder} onCta={reorder} />
              ) : <PromoCard title={T.home.saveTitle} text={T.home.saveText} cta={T.home.saveCta} onCta={() => nav("/favourites")} />}
              <section id="all-snacks" className="scroll-mt-4 space-y-4">
                <SectionHead title={T.home.allSnacks} />
                {renderFeed(data)}
              </section>
            </>
          )}
        </>
      )}

      {(settings?.whatsapp || settings?.fssai) && (
        <footer className="space-y-3 pt-2 text-center">
          {settings.whatsapp && <a href={waLink(settings.whatsapp, "Hi! I'd like to order.")} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[#25D366] px-5 py-2.5 text-sm font-bold text-white shadow-card"><MessageCircle size={18} />{T.menuPre.whatsapp}</a>}
          {settings.fssai && <p className="text-xs text-muted">{T.menuPre.fssai(settings.fssai)}</p>}
        </footer>
      )}

      <ItemSheet item={open} canOrder={canOrder} onClose={() => setOpen(null)} />

      <Sheet open={sheet === "filters"} onClose={() => setSheet(null)} title={T.home.filters}>
        <div className="space-y-5">
          <div><p className="mb-2 font-bold">{T.home.diet}</p><div className="flex flex-wrap gap-2">
            {(["all", "veg", "egg", "non_veg"] as const).map((d) => <button key={d} aria-pressed={diet === d} onClick={() => setDiet(d)} className={cn("rounded-full px-4 py-2 text-sm font-semibold", diet === d ? "bg-brand text-white" : "bg-black/[0.06]")}>{T.home.tiles[d]}</button>)}
            <button aria-pressed={favsOnly} onClick={() => setFavsOnly(!favsOnly)} className={cn("rounded-full px-4 py-2 text-sm font-semibold", favsOnly ? "bg-brand text-white" : "bg-black/[0.06]")}>♥ {T.home.chipFavs}</button>
          </div></div>
          <div><p className="mb-2 font-bold">{T.home.sortBy}</p><div className="space-y-2" role="radiogroup">
            {(["rec", "low", "high"] as Sort[]).map((s) => <button key={s} role="radio" aria-checked={sort === s} onClick={() => setSort(s)} className={cn("flex w-full items-center justify-between rounded-xl border-2 px-4 py-3 text-left font-semibold", sort === s ? "border-brand bg-brand-50" : "border-black/[0.07] bg-white")}>{T.home.sort[s]}<span className={cn("h-5 w-5 rounded-full border-2", sort === s ? "border-brand bg-brand ring-4 ring-brand/15" : "border-black/25")} /></button>)}
          </div></div>
          <div><p className="mb-2 font-bold">{T.home.price}</p><div className="flex flex-wrap gap-2">
            {[0, 30, 60, 100].map((n) => <button key={n} aria-pressed={cap === n} onClick={() => setCap(n)} className={cn("rounded-full px-4 py-2 text-sm font-semibold", cap === n ? "bg-brand text-white" : "bg-black/[0.06]")}>{n ? T.home.under(n) : T.home.any}</button>)}
          </div></div>
          <div className="grid grid-cols-2 gap-2"><Button variant="outline" size="lg" onClick={() => { setSort("rec"); setCap(0); setDiet("all"); setFavsOnly(false); }}>{T.home.reset}</Button><Button size="lg" onClick={() => setSheet(null)}>{T.home.done}</Button></div>
        </div>
      </Sheet>

      <Sheet open={sheet === "popular"} onClose={() => setSheet(null)} title={popular.real ? T.home.popular : T.home.fresh} wide>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">{popular.items.map(card)}</div>
      </Sheet>

      <LocationSheet
        open={sheet === "address"}
        onClose={() => setSheet(null)}
        addresses={addrs.data ?? []}
        selectedId={addr?.id}
        onAddNew={(pin) => { setDefaultPin(pin ?? null); setAddingAddr(true); }}
      />
      <AddressForm
        key={defaultPin ? `${defaultPin[0]},${defaultPin[1]}` : "new"}
        open={addingAddr}
        onClose={() => setAddingAddr(false)}
        defaultPin={defaultPin}
        onSaved={(id) => { addrs.reload(); setGuestLocation(null); setSelectedAddress(id); }}
      />
    </div>
  );
}
