import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Banknote, Bike, Calendar, CalendarClock, CheckCircle2, ChevronRight, Clock, CreditCard, FileText, Info, MapPin, MessageCircle, Minus, Phone, Plus, QrCode, ShoppingBag, Smartphone, Trash2, User } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { setSelectedAddress, useSelectedAddress } from "@/lib/address";
import { useShop } from "@/lib/shop";
import { cleanPhone, inr, PHONE_RE, showPhone } from "@/lib/format";
import { dayName, deliveryChoices, fmtLeft, nextDelivery, slotWindow, t12, todayAt, waLink, ymdIST } from "@/lib/schedule";
import { saveOrder } from "@/lib/myorders";
import { Empty, ErrorBox, Field, Input, Loading, Select, Sheet, Textarea, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AddressForm } from "@/components/AddressForm";
import { MapPin as PinPicker, type LatLng } from "@/components/MapPin";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { StickyBar } from "@/components/StickyBar";
import { UpiPay } from "@/components/UpiPay";
import { T, dishName } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Address, FoodItem, PayMethod } from "@/lib/types";

function Section({ icon: Icon, title, children, action }: { icon: typeof MapPin; title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-[15px] font-extrabold text-ink"><Icon size={18} className="text-brand" />{title}</h2>{action}</div>
      {children}
    </section>
  );
}

const fmtShortDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

const fmtWeekday = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { weekday: "short" });
};

const GUEST_KEY = "kadiveetta.guest";
type Guest = { name: string; phone: string; house: string; street: string; landmark: string; area_id: string };
const loadGuest = (): Guest => { try { return { name: "", phone: "", house: "", street: "", landmark: "", area_id: "", ...JSON.parse(localStorage.getItem(GUEST_KEY) || "{}") }; } catch { return { name: "", phone: "", house: "", street: "", landmark: "", area_id: "" }; } };
interface Placed { id: string; order_no: number; total: number; token: string; delivery_date: string; when: string }
const labels = () => ({ today: T.today.today, tomorrow: T.today.tomorrow });

export default function Cart() {
  useTick(30000);
  const nav = useNavigate();
  const { session, profile } = useAuth();
  const guest = !session;
  const { lines, set, clear, replace } = useCart();
  const { settings, slots, areas } = useShop();
  const [picked, setPicked] = useState<string | null>(null);
  const [step, setStep] = useState<"review" | "checkout">("review");
  const stored = useSelectedAddress();
  const [adding, setAdding] = useState(false);
  const [addrSheet, setAddrSheet] = useState(false);
  const [dateSheet, setDateSheet] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  const [g, setG] = useState<Guest>(loadGuest);
  const [pin, setPin] = useState<LatLng | null>(null);
  const [pay, setPay] = useState<PayMethod>("cod");
  const [choice, setChoice] = useState<string | null>(null);   // "date|slotId"
  const [done, setDone] = useState<Placed | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const { run, busy } = useAction();
  const ids = Object.keys(lines);

  const choices = useMemo(() => deliveryChoices(slots, settings), [slots, settings, Math.floor(Date.now() / 60000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const first = nextDelivery(slots);
  const key = choice && choices.some((c) => `${c.date}|${c.slot.id}` === choice) ? choice : first ? `${first.date}|${first.slot.id}` : null;
  const sel = choices.find((c) => `${c.date}|${c.slot.id}` === key) ?? null;
  const date = sel?.date ?? ymdIST();

  const items = useData(async () => {
    if (!ids.length) return [];
    const [it, rem] = await Promise.all([supabase.from("food_items").select("*").in("id", ids), supabase.rpc("menu_remaining", { p_date: date })]);
    const left = new Map(((rem.data ?? []) as { item_id: string; remaining: number }[]).map((r) => [r.item_id, r.remaining]));
    return (unwrap(it) as FoodItem[]).map((i) => ({ ...i, qty: left.get(i.id) ?? i.qty }));   // qty = what is still left for that day
  }, [ids.join(","), date], ["food_items"]);
  const addrs = useData(async () => session
    ? unwrap(await supabase.from("addresses").select("*, delivery_areas(name, charge)").eq("user_id", session.user.id).order("created_at")) as Address[] : [], [session?.user.id]);
  useEffect(() => { if (guest) try { localStorage.setItem(GUEST_KEY, JSON.stringify(g)); } catch { /* private mode */ } }, [g, guest]);
  useEffect(() => {
    if (items.loading || items.error || !items.data || !ids.length) return;
    const valid = new Set(items.data.map((i) => i.id));
    if (ids.some((id) => !valid.has(id) || !(lines[id] > 0))) {
      const next: Record<string, number> = {};
      for (const id of ids) if (valid.has(id) && lines[id] > 0) next[id] = lines[id];
      replace(next);
    }
  }, [items.loading, items.error, items.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const addrId = picked ?? addrs.data?.find((a) => a.id === stored)?.id ?? addrs.data?.[0]?.id ?? null;
  const setAddrId = (id: string) => { setPicked(id); setSelectedAddress(id); };

  if (done) return <Success p={done} pay={pay} />;
  if (items.loading || addrs.loading) return <Loading />;
  if (items.error) return <ErrorBox message={items.error} retry={items.reload} />;
  const rows = (items.data ?? []).filter((i) => lines[i.id] > 0);
  if (!ids.length || !rows.length) return <Empty image="/avatars/empty-cart.webp" title={T.cart.emptyTitle} hint={T.cart.emptyHint}><Link to="/"><Button size="lg">{T.cart.browse}</Button></Link></Empty>;
  const subtotal = rows.reduce((s, i) => s + i.price * lines[i.id], 0);
  const count = rows.reduce((s, i) => s + lines[i.id], 0);
  const addr = addrs.data?.find((a) => a.id === addrId);
  const gArea = areas.find((a) => a.id === g.area_id && a.active);
  const charge = guest ? gArea?.charge ?? 0 : addr?.delivery_areas?.charge ?? 0;
  const hasAddr = guest ? !!gArea : !!addr;
  const problem = rows.find((i) => !i.available || i.approval !== "approved" || i.qty < lines[i.id]);
  const short = settings ? Math.max(0, settings.min_order - subtotal) : 0;
  const reviewReason = !settings?.is_open ? (settings?.closed_message || T.menuPre.paused) : profile?.blocked ? T.cart.reasonBlocked : problem ? T.cart.fixItems : short > 0 ? T.cart.reasonMin(inr(short)) : null;
  const canConfirm = !reviewReason && rows.length === ids.length;
  const reason = reviewReason
    ?? (!sel ? T.checkout.reasonSlot
    : guest && (g.name.trim().length < 2 || !PHONE_RE.test(g.phone)) ? T.checkout.reasonName : guest && (!g.house.trim() || !gArea) ? T.checkout.reasonHouse
    : !guest && !addr ? T.cart.reasonAddress : null);
  const canPlace = !reason && rows.length === ids.length;
  const upiOk = !!settings?.upi_id;

  const place = () => run(async () => {
    const p_items = ids.map((id) => ({ item_id: id, qty: lines[id] }));
    const call = (withKey: boolean) =>
      guest
        ? supabase.rpc("place_guest_order", {
            p_items, p_name: g.name.trim(), p_phone: g.phone, p_house: g.house.trim(),
            p_street: g.street.trim() || null, p_landmark: g.landmark.trim() || null,
            p_area: g.area_id, p_lat: pin?.[0] ?? null, p_lng: pin?.[1] ?? null,
            p_note: note || null, p_date: sel!.date, p_slot: sel!.slot.id, p_payment: pay,
            ...(withKey ? { p_idempotency_key: idempotencyKey } : {}),
          })
        : supabase.rpc("place_order", {
            p_items, p_address_id: addrId, p_note: note || null,
            p_date: sel!.date, p_slot: sel!.slot.id, p_payment: pay,
            ...(withKey ? { p_idempotency_key: idempotencyKey } : {}),
          });
    let res = await call(true);
    if (res.error?.message?.includes("p_idempotency_key")) res = await call(false);
    const r = unwrap(res) as Omit<Placed, "when">;
    if (guest) saveOrder({ token: r.token, order_no: r.order_no, at: new Date().toISOString() });
    clear();
    setIdempotencyKey(crypto.randomUUID());
    setDone({ ...r, when: `${dayName(sel!.date, labels())}, ${slotWindow(sel!.slot)}` });
    window.scrollTo(0, 0);
  });
  const gset = (k: keyof Guest) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setG({ ...g, [k]: k === "phone" ? cleanPhone(e.target.value) : e.target.value });

  // group the choices by day for the picker
  const days = [...new Set(choices.map((c) => c.date))];
  const dayChoices = choices.filter((c) => c.date === date);
  const selectDate = (d: string) => {
    const firstForDay = choices.find((c) => c.date === d);
    if (firstForDay) setChoice(`${firstForDay.date}|${firstForDay.slot.id}`);
  };

  return (
    <div className="space-y-5 pb-36">
      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => (step === "checkout" ? setStep("review") : nav(-1))}
            aria-label={T.common.back}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand transition hover:bg-brand-100"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="text-[22px] font-extrabold leading-tight tracking-tight text-ink">
              {step === "review" ? "Your Cart" : "Delivery & Checkout"}
            </h1>
            <p className="text-xs text-muted">
              {step === "review" ? "Review your items and confirm your order." : "Choose when to deliver, address & payment."}
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand">
          <ShoppingBag size={14} />
          {count} {count === 1 ? "item" : "items"}
        </span>
      </div>

      {step === "review" ? (
        <div className="space-y-3">
          {rows.map((i) => {
            const bad = i.qty < lines[i.id] || !i.available;
            const q = lines[i.id];
            return (
              <div key={i.id} className="flex items-center gap-3 rounded-2xl border border-black/[0.06] bg-white p-3 shadow-card">
                <ItemPhoto url={i.photo_url} tag={i.tag} className="h-20 w-20 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <TagDot tag={i.tag} />
                    <p className="truncate text-[15px] font-extrabold text-ink">{dishName(i)}</p>
                  </div>
                  <p className="mt-0.5 text-xs text-muted">{inr(i.price)} {T.menu.perUnit(T.unit[i.unit])}</p>
                  {bad && <p className="mt-0.5 text-xs font-semibold text-red-700">{i.qty <= 0 || !i.available ? T.menu.soldOut : T.menu.fewLeft(i.qty)}</p>}
                  <div className="mt-2 inline-flex items-center rounded-full bg-brand-50 px-1 py-0.5 text-brand">
                    <button
                      type="button"
                      aria-label={T.common.less}
                      onClick={() => { navigator.vibrate?.(8); set(i.id, q - 1); }}
                      className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-brand-100 active:scale-90"
                    >
                      <Minus size={14} strokeWidth={3} />
                    </button>
                    <span className="min-w-7 text-center text-sm font-extrabold text-ink">{q}</span>
                    <button
                      type="button"
                      aria-label={T.common.more1}
                      disabled={q >= Math.max(i.qty, 0)}
                      onClick={() => { navigator.vibrate?.(8); set(i.id, q + 1); }}
                      className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-brand-100 active:scale-90 disabled:opacity-40"
                    >
                      <Plus size={14} strokeWidth={3} />
                    </button>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end justify-between self-stretch">
                  <button
                    type="button"
                    aria-label={T.common.delete}
                    onClick={() => { navigator.vibrate?.(8); set(i.id, 0); }}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-500 transition hover:bg-red-100"
                  >
                    <Trash2 size={15} />
                  </button>
                  <span className="text-base font-normal text-ink">{inr(i.price * q)}</span>
                </div>
              </div>
            );
          })}

          <Link
            to="/"
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-brand-50 py-3 text-sm font-bold text-brand transition hover:bg-brand-100"
          >
            <Plus size={16} strokeWidth={3} />
            {T.cart.addMore}
          </Link>
        </div>
      ) : (
        <>

      <Section icon={CalendarClock} title={T.checkout.when}>
        <div className="grid grid-cols-4 gap-2">
          {days.slice(0, 3).map((d, idx) => {
            const on = d === date;
            const top = idx === 0 || idx === 1 ? dayName(d, labels()) : fmtWeekday(d);
            return (
              <button
                key={d}
                type="button"
                onClick={() => selectDate(d)}
                className={cn(
                  "rounded-2xl px-2 py-2.5 text-center transition",
                  on
                    ? "bg-gradient-to-br from-[#FF6D1F] to-[#E03D18] text-white shadow-sm"
                    : "border border-black/[0.07] bg-white text-ink hover:bg-black/[0.02]",
                )}
              >
                <span className="block text-xs font-extrabold">{top}</span>
                <span className={cn("block text-[11px]", on ? "text-white/90" : "text-muted")}>{fmtShortDate(d)}</span>
              </button>
            );
          })}
          {days.length > 3 && (
            <button
              type="button"
              onClick={() => setDateSheet(true)}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-2.5 text-center transition",
                days.indexOf(date) >= 3
                  ? "bg-gradient-to-br from-[#FF6D1F] to-[#E03D18] text-white shadow-sm"
                  : "border border-black/[0.07] bg-white text-ink hover:bg-black/[0.02]",
              )}
            >
              <Calendar size={14} />
              <span className="text-[11px] font-bold">{days.indexOf(date) >= 3 ? fmtShortDate(date) : "Pick date"}</span>
            </button>
          )}
        </div>

        <div className="space-y-2" role="radiogroup">
          {dayChoices.map((c) => {
            const k = `${c.date}|${c.slot.id}`, on = k === key;
            const left = c.date === ymdIST() ? todayAt(c.slot.cutoff_time).getTime() - Date.now() : null;
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setChoice(k)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-2xl border bg-white p-3.5 text-left transition",
                  on ? "border-brand shadow-sm" : "border-black/[0.07] shadow-card",
                )}
              >
                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", on ? "bg-brand-50 text-brand" : "bg-black/[0.04] text-muted")}>
                  <Clock size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-extrabold text-ink">{slotWindow(c.slot)}</span>
                  <span className={cn("block text-xs", left != null && left < 3600000 ? "font-bold text-amber-800" : "text-muted")}>
                    {left != null ? T.checkout.slotLeft(fmtLeft(left)) : T.checkout.cutoffNote(t12(c.slot.cutoff_time))}
                  </span>
                </span>
                <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2", on ? "border-brand" : "border-black/25")}>
                  {on && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
                </span>
              </button>
            );
          })}
        </div>
      </Section>

      {guest ? (
        <Section icon={User} title={T.checkout.you} action={<Link to="/login" className="text-sm font-bold text-brand">{T.auth.tabLogin}</Link>}>
          <Card className="space-y-3 p-4">
            <p className="text-sm text-muted">{T.checkout.guestNote}</p>
            <Field label={T.common.name}><Input value={g.name} onChange={gset("name")} autoComplete="name" maxLength={80} /></Field>
            <Field label={T.common.phone}><div className="flex gap-2"><span className="flex items-center rounded-xl bg-black/5 px-3.5 font-semibold">+91</span><Input inputMode="numeric" value={g.phone} onChange={gset("phone")} autoComplete="tel-national" /></div></Field>
            <Field label={T.checkout.house}><Input value={g.house} onChange={gset("house")} autoComplete="address-line1" maxLength={200} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={T.checkout.street}><Input value={g.street} onChange={gset("street")} maxLength={200} /></Field>
              <Field label={T.checkout.landmark}><Input value={g.landmark} onChange={gset("landmark")} maxLength={200} /></Field>
            </div>
            <Field label={T.checkout.area}>
              <Select value={g.area_id} onChange={gset("area_id")}>
                <option value="">{T.addr.chooseArea}</option>
                {areas.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name} — {T.common.delivery} {inr(a.charge)}</option>)}
              </Select>
            </Field>
            <PinPicker value={pin} onChange={setPin} />
          </Card>
          <Card className="p-3.5">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand"><FileText size={18} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-ink">{T.cart.note}</p>
                <Textarea rows={2} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={T.cart.notePh} className="mt-1.5" />
              </div>
            </div>
          </Card>
        </Section>
      ) : (
        <Section
          icon={MapPin}
          title={T.cart.deliverTo}
          action={
            <button type="button" onClick={() => setAdding(true)} className="text-xs font-bold text-brand hover:underline">
              {addr ? "Add new" : T.common.edit}
            </button>
          }
        >
          <Card className="divide-y divide-black/[0.06] overflow-hidden">
            {addr ? (
              <button
                type="button"
                onClick={() => setAddrSheet(true)}
                className="flex w-full items-center gap-3 p-3.5 text-left transition hover:bg-black/[0.02]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">
                  <MapPin size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-extrabold text-ink">{addr.label || addr.house}</span>
                    {addr.delivery_areas?.name && (
                      <span className="shrink-0 rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[11px] font-semibold text-muted">{addr.delivery_areas.name}</span>
                    )}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {[addr.house, addr.street, addr.landmark].filter(Boolean).join(", ")}
                  </span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-muted" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="flex w-full items-center gap-3 p-3.5 text-left transition hover:bg-black/[0.02]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">
                  <MapPin size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-ink">{T.cart.needAddress}</span>
                  <span className="block text-xs text-muted">{T.cart.needAddressHint}</span>
                </span>
                <span className="text-xs font-bold text-brand">+ {T.addr.add}</span>
              </button>
            )}

            <div className="flex items-center gap-3 p-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">
                <Phone size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold text-ink">Contact number</p>
                <p className="text-xs text-muted">{showPhone(profile?.phone)}</p>
              </div>
              <Link to="/profile" className="shrink-0 text-xs font-bold text-brand hover:underline">{T.common.edit}</Link>
            </div>

            <div className="p-3.5">
              <button
                type="button"
                onClick={() => setNoteOpen((o) => !o)}
                className="flex w-full items-center gap-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">
                  <FileText size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-extrabold text-ink">{T.cart.note}</span>
                  <span className="block truncate text-xs text-muted">{note || T.cart.notePh}</span>
                </span>
                <ChevronRight size={18} className={cn("shrink-0 text-muted transition-transform", noteOpen && "rotate-90")} />
              </button>
              {noteOpen && (
                <Textarea
                  rows={2}
                  value={note}
                  maxLength={200}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={T.cart.notePh}
                  className="mt-2.5"
                />
              )}
            </div>
          </Card>
        </Section>
      )}

      <Section icon={CreditCard} title={T.checkout.pay}>
        <div className="space-y-2" role="radiogroup">
          {([
            { id: "cod" as PayMethod, title: T.checkout.payOpts.cod[0], desc: T.checkout.payOpts.cod[1], Icon: Banknote },
          ]).map(({ id: m, title, desc, Icon }) => {
            const on = pay === m;
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPay(m)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-2xl border bg-white p-3.5 text-left transition",
                  on ? "border-brand shadow-sm" : "border-black/[0.07] shadow-card",
                )}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand"><Icon size={20} /></span>
                <span className="flex-1">
                  <span className="block text-sm font-extrabold text-ink">{title}</span>
                  <span className="block text-xs text-muted">{desc}</span>
                </span>
                <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2", on ? "border-brand" : "border-black/25")}>
                  {on && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
                </span>
              </button>
            );
          })}
        </div>
      </Section>
        </>
      )}

      <StickyBar>
        {step === "review" ? (
          <div className="rounded-2xl border border-black/[0.06] bg-white p-3 shadow-float">
            {reviewReason && (
              <p className="mb-2 flex items-start gap-1.5 text-xs font-semibold text-amber-900">
                <Info size={14} className="mt-px shrink-0" />
                {reviewReason}
              </p>
            )}
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-muted">Subtotal ({count} {count === 1 ? "item" : "items"})</p>
                <p className="text-xl font-extrabold leading-none text-ink">{inr(subtotal)}</p>
              </div>
              <Button
                disabled={!canConfirm}
                onClick={() => { setStep("checkout"); window.scrollTo(0, 0); }}
                className="rounded-full bg-gradient-to-r from-[#FF6D1F] to-[#E03D18] px-5 py-3 text-sm font-bold text-white shadow-md hover:opacity-95"
              >
                Confirm order
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-black/[0.06] bg-white p-3 shadow-float">
            {reason && (
              <p className="mb-2 flex items-start gap-1.5 text-xs font-semibold text-amber-900">
                <Info size={14} className="mt-px shrink-0" />
                {reason}
              </p>
            )}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div>
                  <p className="text-[11px] font-medium text-muted">{T.cart.total}</p>
                  <p className="text-xl font-extrabold leading-none text-ink">{inr(subtotal + charge)}</p>
                </div>
                <div className="border-l border-black/10 pl-3 text-[11px] leading-snug text-muted">
                  <p><span className="font-bold text-ink">{inr(subtotal)}</span> (Items)</p>
                  <p><span className="font-bold text-ink">{hasAddr ? (charge ? inr(charge) : T.cart.free) : "—"}</span> (Delivery fee)</p>
                </div>
              </div>
              <Button
                disabled={!canPlace || busy}
                onClick={place}
                className="rounded-full bg-gradient-to-r from-[#FF6D1F] to-[#E03D18] px-5 py-3 text-sm font-bold text-white shadow-md hover:opacity-95"
              >
                <Bike size={17} />
                {busy ? T.cart.placing : T.cart.place}
              </Button>
            </div>
          </div>
        )}
      </StickyBar>

      <Sheet open={dateSheet} onClose={() => setDateSheet(false)} title={T.checkout.when}>
        <div className="grid grid-cols-2 gap-2">
          {days.map((d) => {
            const on = d === date;
            return (
              <button
                key={d}
                type="button"
                onClick={() => { selectDate(d); setDateSheet(false); }}
                className={cn(
                  "rounded-2xl border p-3 text-left transition",
                  on ? "border-brand bg-brand-50 text-brand" : "border-black/[0.08] bg-white text-ink",
                )}
              >
                <span className="block text-sm font-extrabold">{dayName(d, labels())}</span>
                <span className="block text-xs text-muted">{fmtShortDate(d)}</span>
              </button>
            );
          })}
        </div>
      </Sheet>

      <Sheet open={addrSheet} onClose={() => setAddrSheet(false)} title={T.cart.deliverTo}>
        <div className="space-y-2.5">
          {addrs.data?.map((a) => {
            const on = addrId === a.id;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => { setAddrId(a.id); setAddrSheet(false); }}
                className={cn(
                  "flex w-full items-start gap-3 rounded-2xl border-2 bg-white p-3.5 text-left transition",
                  on ? "border-brand bg-brand-50" : "border-black/[0.07]",
                )}
              >
                <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2", on ? "border-brand bg-brand" : "border-black/30")}>
                  {on && <span className="h-2 w-2 rounded-full bg-white" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-bold">
                    {a.label || a.house}
                    {a.delivery_areas?.name && <span className="rounded-md bg-black/5 px-1.5 py-0.5 text-[11px] font-semibold text-muted">{a.delivery_areas.name}</span>}
                  </span>
                  <span className="block text-sm text-muted">{[a.house, a.street, a.landmark].filter(Boolean).join(", ")}</span>
                </span>
                <span className="shrink-0 text-sm font-bold">{inr(a.delivery_areas?.charge)}</span>
              </button>
            );
          })}
          <Button variant="outline" className="w-full border-dashed" onClick={() => { setAddrSheet(false); setAdding(true); }}>
            <Plus size={16} />{T.addr.add}
          </Button>
        </div>
      </Sheet>

      {!guest && <AddressForm open={adding} onClose={() => setAdding(false)} onSaved={(id) => { addrs.reload(); setAddrId(id); }} />}
    </div>
  );
}

function Success({ p, pay }: { p: Placed; pay: PayMethod }) {
  const { session } = useAuth();
  const { settings } = useShop();
  const link = session ? `/orders/${p.id}` : `/track/${p.token}`;
  const full = `${location.origin}/track/${p.token}`;
  return (
    <div className="mx-auto max-w-md space-y-4 pb-8 text-center">
      <div className="rounded-3xl bg-gradient-to-b from-brand to-brand-hover p-7 text-white shadow-float">
        <div className="anim-pop mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-white text-leaf shadow-sm">
          <CheckCircle2 size={52} strokeWidth={2.5} />
        </div>
        <h1 className="mt-5 text-2xl font-extrabold">{T.checkout.successTitle}</h1>
        <p className="mt-1 text-base font-bold text-white/95">{T.orders.number(p.order_no)} · {inr(p.total)}</p>
        <p className="mt-1 text-sm text-white/80">{T.orders.slot}: <b className="text-white">{p.when}</b></p>

        <div className="mt-6 space-y-2.5">
          {settings?.whatsapp && (
            <a className="block" target="_blank" rel="noreferrer" href={waLink(settings.whatsapp, `${T.checkout.waText(p.order_no, inr(p.total), p.when)}\n${full}`)}>
              <Button size="lg" variant="outline" className="w-full border-white/50 bg-transparent text-white hover:bg-white/10">
                <MessageCircle size={18} />{T.checkout.sendWa}
              </Button>
            </a>
          )}
          <Link to={link} className="block">
            <Button size="lg" variant="outline" className="w-full border-white/50 bg-transparent text-white hover:bg-white/10">
              {T.checkout.track}
            </Button>
          </Link>
          <Link to="/" className="block">
            <Button size="lg" className="w-full bg-white text-ink hover:bg-white/90">
              {T.cart.browse}
            </Button>
          </Link>
        </div>
      </div>
      {pay === "upi_now" && settings?.upi_id && (<><UpiPay upiId={settings.upi_id} name={settings.upi_name} amount={Number(p.total)} note={`لُقْمَة order ${p.order_no}`} /><p className="text-xs text-muted">{T.checkout.payLater}</p></>)}
      {!session && <p className="text-xs text-muted">{T.orders.saveLink}</p>}
    </div>
  );
}
