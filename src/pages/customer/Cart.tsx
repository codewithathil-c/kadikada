import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Banknote, Clock, Info, MapPin, Phone, Plus, StickyNote } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData, useTick } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { setSelectedAddress, useSelectedAddress } from "@/lib/address";
import { useShop } from "@/lib/shop";
import { inr, orderingState, to12h, showPhone } from "@/lib/format";
import { Empty, Loading, Textarea, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AddressForm } from "@/components/AddressForm";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { QtyStepper } from "@/components/QtyStepper";
import { StickyBar } from "@/components/StickyBar";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Address, FoodItem } from "@/lib/types";

function Section({ icon: Icon, title, children, action }: { icon: typeof MapPin; title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-base font-extrabold"><Icon size={18} className="text-brand" />{title}</h2>{action}</div>
      {children}
    </section>
  );
}

export default function Cart() {
  useTick(30000);
  const nav = useNavigate();
  const { session, profile } = useAuth();
  const { lines, set, clear } = useCart();
  const { settings } = useShop();
  const [picked, setPicked] = useState<string | null>(null);
  const stored = useSelectedAddress();
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState("");
  const { run, busy } = useAction();
  const ids = Object.keys(lines);

  const items = useData(async () => ids.length
    ? (unwrap(await supabase.from("food_items").select("*").in("id", ids)) as FoodItem[]) : [], [ids.join(",")], ["food_items"]);
  const addrs = useData(async () =>
    unwrap(await supabase.from("addresses").select("*, delivery_areas(name, charge)").eq("user_id", session!.user.id).order("created_at")) as Address[], [session?.user.id]);

  const addrId = picked ?? addrs.data?.find((a) => a.id === stored)?.id ?? addrs.data?.[0]?.id ?? null;
  const setAddrId = (id: string) => { setPicked(id); setSelectedAddress(id); };

  if (items.loading || addrs.loading) return <Loading />;
  if (!ids.length) return <Empty emoji="🛒" title={T.cart.emptyTitle} hint={T.cart.emptyHint}><Link to="/"><Button size="lg">{T.cart.browse}</Button></Link></Empty>;

  const rows = (items.data ?? []).filter((i) => lines[i.id]);
  const subtotal = rows.reduce((s, i) => s + i.price * lines[i.id], 0);
  const count = rows.reduce((s, i) => s + lines[i.id], 0);
  const addr = addrs.data?.find((a) => a.id === addrId);
  const charge = addr?.delivery_areas?.charge ?? 0;
  const state = orderingState(settings);
  const problem = rows.find((i) => !i.available || i.approval !== "approved" || i.qty < lines[i.id]);
  const short = settings ? Math.max(0, settings.min_order - subtotal) : 0;
  const reason = profile?.blocked ? T.cart.reasonBlocked : !state.open ? T.cart.reasonClosed : problem ? T.cart.fixItems : !addr ? T.cart.reasonAddress : short > 0 ? T.cart.reasonMin(inr(short)) : null;
  const canPlace = !reason && rows.length === ids.length;

  const place = () => run(async () => {
    const r = unwrap(await supabase.rpc("place_order", { p_items: ids.map((id) => ({ item_id: id, qty: lines[id] })), p_address_id: addrId, p_note: note || null })) as { id: string };
    clear();
    nav(`/orders/${r.id}`, { replace: true });
  });

  return (
    <div className="space-y-6 pb-32">
      <div className="flex items-end justify-between"><h1 className="text-2xl font-extrabold tracking-tight">{T.cart.title}</h1><span className="text-sm font-medium text-muted">{T.menu.count(count)}</span></div>

      {!state.open && settings && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
          <Clock size={20} className="mt-0.5 shrink-0" />
          <div><p className="font-bold">{state.reason === "closed" ? settings.closed_message : T.menu.outsideHours}</p><p className="text-sm text-amber-900/80">{T.menu.opensAt(to12h(settings.open_time), to12h(settings.close_time))}</p></div>
        </div>
      )}

      <Card className="divide-y divide-black/[0.06]">
        {rows.map((i) => {
          const bad = i.qty < lines[i.id] || !i.available;
          return (
            <div key={i.id} className="flex gap-3 p-3">
              <ItemPhoto url={i.photo_url} tag={i.tag} className="h-[68px] w-[68px] shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-1.5"><span className="mt-0.5"><TagDot tag={i.tag} /></span><p className="line-clamp-2 font-bold leading-snug">{i.name}</p></div>
                <p className="text-sm text-muted">{inr(i.price)} · {T.menu.perUnit(T.unit[i.unit])}</p>
                {bad && <p className="text-xs font-semibold text-red-700">{i.qty <= 0 || !i.available ? T.menu.soldOut : T.menu.fewLeft(i.qty)}</p>}
                <div className="mt-2 flex items-center justify-between">
                  <QtyStepper size="sm" qty={lines[i.id]} max={i.qty} onChange={(n) => set(i.id, n)} />
                  <span className="font-extrabold">{inr(i.price * lines[i.id])}</span>
                </div>
              </div>
            </div>
          );
        })}
        <Link to="/" className="flex items-center justify-center gap-1.5 p-3 text-sm font-bold text-brand hover:bg-brand-50"><Plus size={16} strokeWidth={3} />{T.cart.addMore}</Link>
      </Card>

      <Section icon={MapPin} title={T.cart.deliverTo}>
        {!addrs.data?.length && (
          <Card className="flex flex-col items-center gap-1 p-5 text-center"><span className="text-3xl">📍</span><p className="font-bold">{T.cart.needAddress}</p><p className="text-sm text-muted">{T.cart.needAddressHint}</p></Card>
        )}
        {addrs.data?.map((a) => {
          const sel = addrId === a.id;
          return (
            <button key={a.id} onClick={() => setAddrId(a.id)} role="radio" aria-checked={sel}
              className={cn("flex w-full items-start gap-3 rounded-2xl border-2 bg-white p-3.5 text-left transition", sel ? "border-brand bg-brand-50" : "border-black/[0.07] shadow-card")}>
              <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2", sel ? "border-brand bg-brand" : "border-black/30")}>{sel && <span className="h-2 w-2 rounded-full bg-white" />}</span>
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

      <Section icon={StickyNote} title={T.cart.note}>
        <Textarea rows={2} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={T.cart.notePh} />
      </Section>

      <Section icon={Banknote} title={T.cart.bill}>
        <Card className="space-y-2.5 p-4 text-[15px]">
          <div className="flex justify-between"><span className="text-muted">{T.cart.itemTotal}</span><span className="font-semibold">{inr(subtotal)}</span></div>
          <div className="flex justify-between"><span className="text-muted">{T.cart.deliveryFee}</span><span className="font-semibold">{addr ? (charge ? inr(charge) : T.cart.free) : "—"}</span></div>
          <div className="flex justify-between border-t border-dashed border-black/15 pt-3 text-lg font-extrabold"><span>{T.cart.toPay}</span><span>{inr(subtotal + charge)}</span></div>
          <div className="flex items-center gap-2 rounded-xl bg-leaf-50 p-3 text-sm font-semibold text-leaf"><Banknote size={18} />{T.cart.cod} <span className="font-normal text-green-900/70">· {T.cart.codHint}</span></div>
        </Card>
        <p className="px-1 text-xs text-muted">{T.cart.priceNote}</p>
      </Section>

      <StickyBar>
        <div className="rounded-2xl border border-black/[0.06] bg-white p-3 shadow-float">
          {reason && <p className="mb-2 flex items-start gap-1.5 text-xs font-semibold text-amber-900"><Info size={14} className="mt-px shrink-0" />{reason}</p>}
          <div className="flex items-center gap-3">
            <div className="pl-1"><p className="text-xs text-muted">{T.cart.total}</p><p className="text-xl font-extrabold leading-none">{inr(subtotal + charge)}</p></div>
            <Button size="lg" className="flex-1" disabled={!canPlace || busy} onClick={place}>{busy ? T.cart.placing : T.cart.place}</Button>
          </div>
        </div>
      </StickyBar>
      <AddressForm open={adding} onClose={() => setAdding(false)} onSaved={(id) => { addrs.reload(); setAddrId(id); }} />
    </div>
  );
}
