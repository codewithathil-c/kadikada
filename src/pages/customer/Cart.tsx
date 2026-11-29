import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { useShop } from "@/lib/shop";
import { inr, orderingState, to12h, showPhone } from "@/lib/format";
import { Empty, Loading, PageHead, Textarea, useAction, Field } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AddressForm } from "@/components/AddressForm";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Address, FoodItem } from "@/lib/types";

export default function Cart() {
  const nav = useNavigate();
  const { session, profile } = useAuth();
  const { lines, set, clear } = useCart();
  const { settings } = useShop();
  const [addrId, setAddrId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState("");
  const { run, busy } = useAction();
  const ids = Object.keys(lines);

  const items = useData(async () => ids.length
    ? (unwrap(await supabase.from("food_items").select("*").in("id", ids)) as FoodItem[]) : [], [ids.join(",")], ["food_items"]);
  const addrs = useData(async () =>
    unwrap(await supabase.from("addresses").select("*, delivery_areas(name, charge)").eq("user_id", session!.user.id).order("created_at")) as Address[], [session?.user.id]);

  useEffect(() => { if (!addrId && addrs.data?.length) setAddrId(addrs.data[0].id); }, [addrs.data, addrId]);

  if (items.loading || addrs.loading) return <Loading />;
  if (!ids.length) return <Empty emoji="🛒" title={T.cart.emptyTitle} hint={T.cart.emptyHint}><Link to="/"><Button>{T.cart.browse}</Button></Link></Empty>;

  const rows = (items.data ?? []).filter((i) => lines[i.id]);
  const subtotal = rows.reduce((s, i) => s + i.price * lines[i.id], 0);
  const addr = addrs.data?.find((a) => a.id === addrId);
  const charge = addr?.delivery_areas?.charge ?? 0;
  const state = orderingState(settings);
  const problem = rows.find((i) => !i.available || i.approval !== "approved" || i.qty < lines[i.id]);
  const belowMin = settings && subtotal < settings.min_order;
  const canPlace = state.open && !!addr && !problem && !belowMin && rows.length === ids.length;

  const place = () => run(async () => {
    const r = unwrap(await supabase.rpc("place_order", { p_items: ids.map((id) => ({ item_id: id, qty: lines[id] })), p_address_id: addrId, p_note: note || null })) as { id: string };
    clear();
    nav(`/orders/${r.id}`, { replace: true });
  });

  return (
    <div className="space-y-4">
      <PageHead title={T.cart.title} />
      {!state.open && settings && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-900">{state.reason === "closed" ? settings.closed_message : T.menu.outsideHours} — {T.menu.opensAt(to12h(settings.open_time), to12h(settings.close_time))}</div>}
      {profile?.blocked && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-900">{T.cart.blocked}</div>}

      <Card className="divide-y divide-black/10">
        {rows.map((i) => (
          <div key={i.id} className="flex items-center gap-3 p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{i.name}</p>
              <p className="text-sm text-black/60">{inr(i.price)} / {T.unit[i.unit]}</p>
              {(i.qty < lines[i.id] || !i.available) && <p className="text-xs text-red-700">{i.qty <= 0 || !i.available ? T.menu.soldOut : T.menu.fewLeft(i.qty)}</p>}
            </div>
            <div className="flex items-center gap-2">
              <Button size="icon" variant="outline" onClick={() => set(i.id, lines[i.id] - 1)}><Minus size={16} /></Button>
              <span className="w-5 text-center font-bold">{lines[i.id]}</span>
              <Button size="icon" variant="outline" disabled={lines[i.id] >= i.qty} onClick={() => set(i.id, lines[i.id] + 1)}><Plus size={16} /></Button>
            </div>
            <p className="w-16 text-right font-semibold">{inr(i.price * lines[i.id])}</p>
          </div>
        ))}
      </Card>

      <section className="space-y-2">
        <h2 className="font-bold">{T.cart.deliverTo}</h2>
        {addrs.data?.map((a) => (
          <button key={a.id} onClick={() => setAddrId(a.id)} className={cn("block w-full rounded-xl border-2 bg-white p-3 text-left", addrId === a.id ? "border-brand" : "border-transparent shadow-sm")}>
            <p className="font-semibold">{a.label || a.house} <span className="text-xs font-normal text-black/50">· {a.delivery_areas?.name} ({inr(a.delivery_areas?.charge)})</span></p>
            <p className="text-sm text-black/70">{[a.house, a.street, a.landmark].filter(Boolean).join(", ")}</p>
          </button>
        ))}
        <Button variant="outline" className="w-full" onClick={() => setAdding(true)}><Plus size={16} />{T.addr.add}</Button>
      </section>

      <p className="text-sm text-black/70">{T.cart.phone}: <b>{showPhone(profile?.phone)}</b> <Link to="/profile" className="text-brand underline">{T.common.edit}</Link></p>
      <Field label={T.cart.note}><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={T.cart.notePh} /></Field>

      <Card className="space-y-2 p-4">
        <div className="flex justify-between"><span>{T.common.subtotal}</span><span>{inr(subtotal)}</span></div>
        <div className="flex justify-between"><span>{T.common.delivery}</span><span>{addr ? inr(charge) : "—"}</span></div>
        <div className="flex justify-between border-t border-black/10 pt-2 text-lg font-bold"><span>{T.common.total}</span><span>{inr(subtotal + charge)}</span></div>
        <p className="flex items-center gap-2 pt-1 text-sm text-black/70"><ShoppingBag size={16} />{T.cart.cod}</p>
        {belowMin && <p className="text-sm text-red-700">{T.cart.minOrder(inr(settings!.min_order))}</p>}
        {problem && <p className="text-sm text-red-700">{T.cart.fixItems}</p>}
        <p className="text-xs text-black/50">{T.cart.priceNote}</p>
      </Card>

      <Button className="h-14 w-full text-lg" disabled={!canPlace || busy} onClick={place}>{T.cart.place} · {inr(subtotal + charge)}</Button>
      <AddressForm open={adding} onClose={() => setAdding(false)} onSaved={(id) => { addrs.reload(); setAddrId(id); }} />
    </div>
  );
}
