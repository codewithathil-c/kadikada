import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Banknote, CalendarClock, CheckCircle2, Info, MapPin, MessageCircle, Phone, Plus, QrCode, Smartphone, StickyNote, User } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { setSelectedAddress, useSelectedAddress } from "@/lib/address";
import { useShop } from "@/lib/shop";
import { cleanPhone, inr, PHONE_RE, showPhone } from "@/lib/format";
import { dayName, deliveryChoices, fmtLeft, nextDelivery, slotWindow, t12, todayAt, waLink, ymdIST } from "@/lib/schedule";
import { saveOrder } from "@/lib/myorders";
import { Empty, Field, Input, Loading, Select, Textarea, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AddressForm } from "@/components/AddressForm";
import { MapPin as PinPicker, type LatLng } from "@/components/MapPin";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { QtyStepper } from "@/components/QtyStepper";
import { StickyBar } from "@/components/StickyBar";
import { UpiPay } from "@/components/UpiPay";
import { T, dishName } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Address, FoodItem, PayMethod } from "@/lib/types";

function Section({ icon: Icon, title, children, action }: { icon: typeof MapPin; title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-base font-extrabold"><Icon size={18} className="text-brand" />{title}</h2>{action}</div>
      {children}
    </section>
  );
}

const GUEST_KEY = "kadiveetta.guest";
type Guest = { name: string; phone: string; house: string; street: string; landmark: string; area_id: string };
const loadGuest = (): Guest => { try { return { name: "", phone: "", house: "", street: "", landmark: "", area_id: "", ...JSON.parse(localStorage.getItem(GUEST_KEY) || "{}") }; } catch { return { name: "", phone: "", house: "", street: "", landmark: "", area_id: "" }; } };
interface Placed { id: string; order_no: number; total: number; token: string; delivery_date: string; when: string }
const labels = () => ({ today: T.today.today, tomorrow: T.today.tomorrow });

export default function Cart() {
  useTick(30000);
  const { session, profile } = useAuth();
  const guest = !session;
  const { lines, set, clear } = useCart();
  const { settings, slots, areas } = useShop();
  const [picked, setPicked] = useState<string | null>(null);
  const stored = useSelectedAddress();
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState("");
  const [g, setG] = useState<Guest>(loadGuest);
  const [pin, setPin] = useState<LatLng | null>(null);
  const [pay, setPay] = useState<PayMethod>("cod");
  const [choice, setChoice] = useState<string | null>(null);   // "date|slotId"
  const [done, setDone] = useState<Placed | null>(null);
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

  const addrId = picked ?? addrs.data?.find((a) => a.id === stored)?.id ?? addrs.data?.[0]?.id ?? null;
  const setAddrId = (id: string) => { setPicked(id); setSelectedAddress(id); };

  if (done) return <Success p={done} pay={pay} />;
  if (items.loading || addrs.loading) return <Loading />;
  if (!ids.length) return <Empty emoji="🛒" title={T.cart.emptyTitle} hint={T.cart.emptyHint}><Link to="/"><Button size="lg">{T.cart.browse}</Button></Link></Empty>;

  const rows = (items.data ?? []).filter((i) => lines[i.id]);
  const subtotal = rows.reduce((s, i) => s + i.price * lines[i.id], 0);
  const count = rows.reduce((s, i) => s + lines[i.id], 0);
  const addr = addrs.data?.find((a) => a.id === addrId);
  const gArea = areas.find((a) => a.id === g.area_id && a.active);
  const charge = guest ? gArea?.charge ?? 0 : addr?.delivery_areas?.charge ?? 0;
  const hasAddr = guest ? !!gArea : !!addr;
  const problem = rows.find((i) => !i.available || i.approval !== "approved" || i.qty < lines[i.id]);
  const short = settings ? Math.max(0, settings.min_order - subtotal) : 0;
  const reason = !settings?.is_open ? (settings?.closed_message || T.menuPre.paused) : profile?.blocked ? T.cart.reasonBlocked : problem ? T.cart.fixItems : !sel ? T.checkout.reasonSlot
    : guest && (g.name.trim().length < 2 || !PHONE_RE.test(g.phone)) ? T.checkout.reasonName : guest && (!g.house.trim() || !gArea) ? T.checkout.reasonHouse
    : !guest && !addr ? T.cart.reasonAddress : short > 0 ? T.cart.reasonMin(inr(short)) : null;
  const canPlace = !reason && rows.length === ids.length;
  const upiOk = !!settings?.upi_id;

  const place = () => run(async () => {
    const p_items = ids.map((id) => ({ item_id: id, qty: lines[id] }));
    const r = (guest
      ? unwrap(await supabase.rpc("place_guest_order", { p_items, p_name: g.name.trim(), p_phone: g.phone, p_house: g.house.trim(), p_street: g.street.trim() || null,
          p_landmark: g.landmark.trim() || null, p_area: g.area_id, p_lat: pin?.[0] ?? null, p_lng: pin?.[1] ?? null, p_note: note || null, p_date: sel!.date, p_slot: sel!.slot.id, p_payment: pay }))
      : unwrap(await supabase.rpc("place_order", { p_items, p_address_id: addrId, p_note: note || null, p_date: sel!.date, p_slot: sel!.slot.id, p_payment: pay }))) as Omit<Placed, "when">;
    if (guest) saveOrder({ token: r.token, order_no: r.order_no, at: new Date().toISOString() });
    clear();
    setDone({ ...r, when: `${dayName(sel!.date, labels())}, ${slotWindow(sel!.slot)}` });
    window.scrollTo(0, 0);
  });
  const gset = (k: keyof Guest) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setG({ ...g, [k]: k === "phone" ? cleanPhone(e.target.value) : e.target.value });

  // group the choices by day for the picker
  const days = [...new Set(choices.map((c) => c.date))];
  return (
    <div className="space-y-6 pb-32">
      <div className="flex items-end justify-between"><h1 className="text-2xl font-extrabold tracking-tight">{T.cart.title}</h1><span className="text-sm font-medium text-muted">{T.menu.count(count)}</span></div>

      <Card className="divide-y divide-black/[0.06]">
        {rows.map((i) => {
          const bad = i.qty < lines[i.id] || !i.available;
          return (
            <div key={i.id} className="flex gap-3 p-3">
              <ItemPhoto url={i.photo_url} tag={i.tag} className="h-[68px] w-[68px] shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-1.5"><span className="mt-0.5"><TagDot tag={i.tag} /></span><p className="line-clamp-2 font-bold leading-snug">{dishName(i)}</p></div>
                <p className="text-sm text-muted">{inr(i.price)} · {T.menu.perUnit(T.unit[i.unit])}</p>
                {bad && <p className="text-xs font-semibold text-red-700">{i.qty <= 0 || !i.available ? T.menu.soldOut : T.menu.fewLeft(i.qty)}</p>}
                <div className="mt-2 flex items-center justify-between">
                  <QtyStepper size="sm" qty={lines[i.id]} max={Math.max(i.qty, 0)} onChange={(n) => set(i.id, n)} />
                  <span className="font-extrabold">{inr(i.price * lines[i.id])}</span>
                </div>
              </div>
            </div>
          );
        })}
        <Link to="/" className="flex items-center justify-center gap-1.5 p-3 text-sm font-bold text-brand hover:bg-brand-50"><Plus size={16} strokeWidth={3} />{T.cart.addMore}</Link>
      </Card>

      <Section icon={CalendarClock} title={T.checkout.when}>
        <div className="space-y-3">
          {days.map((d) => (
            <div key={d}>
              <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">{dayName(d, labels())}</p>
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
                {choices.filter((c) => c.date === d).map((c) => {
                  const k = `${c.date}|${c.slot.id}`, on = k === key;
                  const left = c.date === ymdIST() ? todayAt(c.slot.cutoff_time).getTime() - Date.now() : null;
                  return (
                    <button key={k} role="radio" aria-checked={on} onClick={() => setChoice(k)}
                      className={cn("flex items-center gap-3 rounded-2xl border-2 bg-white p-3 text-left transition", on ? "border-brand bg-brand-50" : "border-black/[0.07] shadow-card")}>
                      <span className={cn("h-5 w-5 shrink-0 rounded-full border-2", on ? "border-brand bg-brand ring-4 ring-brand/15" : "border-black/25")} />
                      <span className="min-w-0 flex-1"><span className="block font-bold">{slotWindow(c.slot)}</span>
                        <span className={cn("block text-xs", left != null && left < 3600000 ? "font-bold text-amber-800" : "text-muted")}>
                          {left != null ? T.checkout.slotLeft(fmtLeft(left)) : T.checkout.cutoffNote(t12(c.slot.cutoff_time))}</span></span>
                    </button>
                  );
                })}
              </div>
            </div>
          )).slice(0, 3)}
          {days.length > 3 && (
            <Select aria-label={T.checkout.change} value={days.indexOf(date) >= 3 ? key ?? "" : ""} onChange={(e) => e.target.value && setChoice(e.target.value)}>
              <option value="">{T.checkout.change}: …</option>
              {choices.filter((c) => days.indexOf(c.date) >= 3).map((c) => <option key={`${c.date}|${c.slot.id}`} value={`${c.date}|${c.slot.id}`}>{dayName(c.date, labels())} · {slotWindow(c.slot)}</option>)}
            </Select>
          )}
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
        </Section>
      ) : (
        <>
          <Section icon={MapPin} title={T.cart.deliverTo}>
            {!addrs.data?.length && (
              <Card className="flex flex-col items-center gap-1 p-5 text-center"><span className="text-3xl">📍</span><p className="font-bold">{T.cart.needAddress}</p><p className="text-sm text-muted">{T.cart.needAddressHint}</p></Card>
            )}
            {addrs.data?.map((a) => {
              const on = addrId === a.id;
              return (
                <button key={a.id} onClick={() => setAddrId(a.id)} role="radio" aria-checked={on}
                  className={cn("flex w-full items-start gap-3 rounded-2xl border-2 bg-white p-3.5 text-left transition", on ? "border-brand bg-brand-50" : "border-black/[0.07] shadow-card")}>
                  <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2", on ? "border-brand bg-brand" : "border-black/30")}>{on && <span className="h-2 w-2 rounded-full bg-white" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 font-bold">{a.label || a.house}{a.label && <span className="rounded-md bg-black/5 px-1.5 py-0.5 text-[11px] font-semibold text-muted">{a.delivery_areas?.name}</span>}</span>
                    <span className="block text-sm text-muted">{[a.house, a.street, a.landmark].filter(Boolean).join(", ")}</span>
                  </span>
                  <span className="shrink-0 text-sm font-bold">{inr(a.delivery_areas?.charge)}</span>
                </button>
              );
            })}
            <Button variant="outline" className="w-full border-dashed" onClick={() => setAdding(true)}><Plus size={16} />{T.addr.add}</Button>
          </Section>
          <Section icon={Phone} title={T.cart.phone} action={<Link to="/profile" className="text-sm font-bold text-brand">{T.common.edit}</Link>}>
            <Card className="p-3.5 font-semibold">{showPhone(profile?.phone)}</Card>
          </Section>
        </>
      )}

      <Section icon={StickyNote} title={T.cart.note}>
        <Textarea rows={2} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={T.cart.notePh} />
      </Section>

      <Section icon={Banknote} title={T.checkout.pay}>
        <div className="space-y-2" role="radiogroup">
          {(["cod", "upi_later", "upi_now"] as PayMethod[]).filter((m) => m === "cod" || upiOk).map((m) => {
            const on = pay === m, Icon = m === "cod" ? Banknote : m === "upi_later" ? QrCode : Smartphone;
            return (
              <button key={m} role="radio" aria-checked={on} onClick={() => setPay(m)}
                className={cn("flex w-full items-center gap-3 rounded-2xl border-2 bg-white p-3.5 text-left", on ? "border-brand bg-brand-50" : "border-black/[0.07] shadow-card")}>
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", on ? "bg-brand text-white" : "bg-black/5")}><Icon size={20} /></span>
                <span className="flex-1"><span className="block font-bold">{T.checkout.payOpts[m][0]}</span><span className="block text-xs text-muted">{T.checkout.payOpts[m][1]}</span></span>
                <span className={cn("h-5 w-5 shrink-0 rounded-full border-2", on ? "border-brand bg-brand ring-4 ring-brand/15" : "border-black/25")} />
              </button>
            );
          })}
        </div>
      </Section>

      <Section icon={Info} title={T.cart.bill}>
        <Card className="space-y-2.5 p-4 text-[15px]">
          <div className="flex justify-between"><span className="text-muted">{T.cart.itemTotal}</span><span className="font-semibold">{inr(subtotal)}</span></div>
          <div className="flex justify-between"><span className="text-muted">{T.cart.deliveryFee}</span><span className="font-semibold">{hasAddr ? (charge ? inr(charge) : T.cart.free) : "—"}</span></div>
          <div className="flex justify-between border-t border-dashed border-black/15 pt-3 text-lg font-extrabold"><span>{T.cart.toPay}</span><span>{inr(subtotal + charge)}</span></div>
        </Card>
        <p className="px-1 text-xs text-muted">{T.cart.priceNote}</p>
      </Section>

      <StickyBar>
        <div className="rounded-2xl border border-black/[0.06] bg-white p-3 shadow-float">
          {reason ? <p className="mb-2 flex items-start gap-1.5 text-xs font-semibold text-amber-900"><Info size={14} className="mt-px shrink-0" />{reason}</p>
            : sel && <p className="mb-2 text-xs font-semibold text-muted">{T.checkout.orderFor}: <span className="text-ink">{dayName(sel.date, labels())}, {slotWindow(sel.slot)}</span></p>}
          <div className="flex items-center gap-3">
            <div className="pl-1"><p className="text-xs text-muted">{T.cart.total}</p><p className="text-xl font-extrabold leading-none">{inr(subtotal + charge)}</p></div>
            <Button size="lg" className="flex-1" disabled={!canPlace || busy} onClick={place}>{busy ? T.cart.placing : T.cart.place}</Button>
          </div>
        </div>
      </StickyBar>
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
      {pay === "upi_now" && settings?.upi_id && (<><UpiPay upiId={settings.upi_id} name={settings.upi_name} amount={Number(p.total)} note={`kadiveetta order ${p.order_no}`} /><p className="text-xs text-muted">{T.checkout.payLater}</p></>)}
      {!session && <p className="text-xs text-muted">{T.orders.saveLink}</p>}
    </div>
  );
}
