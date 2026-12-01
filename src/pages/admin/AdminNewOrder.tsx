import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useShop } from "@/lib/shop";
import { cleanPhone, inr, PHONE_RE } from "@/lib/format";
import { dayName, deliveryChoices, slotWindow } from "@/lib/schedule";
import { Alert, Field, Input, PageHead, SectionCard, Select, Textarea, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { QtyStepper } from "@/components/QtyStepper";
import { StickyBar } from "@/components/StickyBar";
import { TagDot } from "@/components/ItemPhoto";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { FoodItem, PayMethod } from "@/lib/types";

/** The admin types in an order that came by phone or WhatsApp. Staff may pick hotel slots and order after the cutoff. */
export default function AdminNewOrder() {
  const nav = useNavigate();
  const { settings, slots, areas } = useShop();
  const { run, busy } = useAction();
  const [source, setSource] = useState<"phone" | "whatsapp">("phone");
  const [c, setC] = useState({ name: "", phone: "", house: "", street: "", landmark: "", area: "" });
  const [pay, setPay] = useState<PayMethod>("cod");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Record<string, number>>({});
  const [q, setQ] = useState("");
  const choices = useMemo(() => deliveryChoices(slots, settings, true), [slots, settings]);
  const [choice, setChoice] = useState("");
  const sel = choices.find((x) => `${x.date}|${x.slot.id}` === choice) ?? choices.find((x) => !x.closed) ?? choices[0];
  const date = sel?.date;

  const items = useData(async () => {
    if (!date) return [];
    const [it, rem] = await Promise.all([supabase.from("food_items").select("*").eq("approval", "approved").eq("available", true).order("name"), supabase.rpc("menu_remaining", { p_date: date })]);
    const left = new Map(((rem.data ?? []) as { item_id: string; remaining: number }[]).map((r) => [r.item_id, r.remaining]));
    return (unwrap(it) as FoodItem[]).map((i) => ({ ...i, qty: Math.max(0, left.get(i.id) ?? i.qty) }));
  }, [date]);

  const area = areas.find((a) => a.id === c.area);
  const rows = (items.data ?? []).filter((i) => !q || i.name.toLowerCase().includes(q.toLowerCase()));
  const picked = (items.data ?? []).filter((i) => lines[i.id]);
  const sub = picked.reduce((s, i) => s + i.price * lines[i.id], 0);
  const ok = c.name.trim().length > 1 && PHONE_RE.test(c.phone) && c.house.trim() && area && sel && picked.length > 0;
  const set = (k: keyof typeof c) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setC({ ...c, [k]: k === "phone" ? cleanPhone(e.target.value) : e.target.value });

  const save = () => run(async () => {
    const r = unwrap(await supabase.rpc("admin_create_order", { p_name: c.name.trim(), p_phone: c.phone, p_house: c.house.trim(), p_street: c.street.trim() || null, p_landmark: c.landmark.trim() || null,
      p_area: c.area, p_items: picked.map((i) => ({ item_id: i.id, qty: lines[i.id] })), p_note: note || null, p_date: sel!.date, p_slot: sel!.slot.id, p_payment: pay, p_source: source })) as { id: string; order_no: number };
    nav(`/admin/orders/${r.id}`);
  }, T.common.saved);

  return (
    <div className="space-y-4 pb-32 md:mx-auto md:max-w-3xl">
      <PageHead title={T.newOrder.title} />
      <div className="flex rounded-xl bg-black/5 p-1" role="radiogroup" aria-label={T.newOrder.source}>
        {(["phone", "whatsapp"] as const).map((k) => <button key={k} role="radio" aria-checked={source === k} onClick={() => setSource(k)}
          className={cn("flex-1 rounded-lg py-2 text-sm font-bold", source === k ? "bg-white text-brand shadow-sm" : "text-muted")}>{k === "phone" ? T.newOrder.phone : T.newOrder.whatsapp}</button>)}
      </div>

      <SectionCard title={T.newOrder.customer}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={T.common.name}><Input value={c.name} onChange={set("name")} /></Field>
          <Field label={T.common.phone}><Input inputMode="numeric" value={c.phone} onChange={set("phone")} /></Field>
          <Field label={T.checkout.house}><Input value={c.house} onChange={set("house")} /></Field>
          <Field label={T.checkout.street}><Input value={c.street} onChange={set("street")} /></Field>
          <Field label={T.checkout.landmark}><Input value={c.landmark} onChange={set("landmark")} /></Field>
          <Field label={T.checkout.area}><Select value={c.area} onChange={set("area")}><option value="">{T.addr.chooseArea}</option>{areas.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name} — {inr(a.charge)}</option>)}</Select></Field>
        </div>
      </SectionCard>

      <SectionCard title={T.checkout.when}>
        <Select value={sel ? `${sel.date}|${sel.slot.id}` : ""} onChange={(e) => { setChoice(e.target.value); setLines({}); }}>
          {choices.map((x) => <option key={`${x.date}|${x.slot.id}`} value={`${x.date}|${x.slot.id}`}>{dayName(x.date, { today: T.today.today, tomorrow: T.today.tomorrow })} · {x.slot.name} · {slotWindow(x.slot)}{x.closed ? " ⏰" : ""}</option>)}
        </Select>
        {sel?.closed && <div className="mt-2"><Alert tone="info">{T.newOrder.after}</Alert></div>}
      </SectionCard>

      <SectionCard title={T.newOrder.items}>
        <div className="relative mb-2"><Search className="pointer-events-none absolute left-3.5 top-3.5 text-black/55" size={18} /><Input className="pl-10" placeholder={T.menu.search} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="divide-y divide-black/[0.06]">
          {rows.map((i) => (
            <div key={i.id} className="flex items-center gap-3 py-2">
              <TagDot tag={i.tag} />
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{i.name}</p><p className={cn("text-xs", i.qty <= 0 ? "font-bold text-red-700" : "text-muted")}>{inr(i.price)} · {i.qty <= 0 ? T.menu.soldOut : T.menu.fewLeft(i.qty)}</p></div>
              <QtyStepper size="sm" qty={lines[i.id] ?? 0} max={i.qty} onChange={(n) => setLines((l) => { const x = { ...l }; if (n <= 0) delete x[i.id]; else x[i.id] = n; return x; })} />
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title={T.checkout.pay}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select value={pay} onChange={(e) => setPay(e.target.value as PayMethod)}>{(["cod", "upi_later", "upi_now"] as PayMethod[]).map((m) => <option key={m} value={m}>{T.pay.method[m]}</option>)}</Select>
          <Textarea rows={1} placeholder={T.common.note} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </div>
      </SectionCard>

      <StickyBar>
        <div className="flex items-center gap-3 rounded-2xl border border-black/[0.06] bg-white p-3 shadow-float">
          <div className="pl-1"><p className="text-xs text-muted">{T.cart.total}</p><p className="text-xl font-extrabold leading-none">{inr(sub + (area?.charge ?? 0))}</p></div>
          <Button size="lg" className="flex-1" disabled={!ok || busy} onClick={save}>{T.newOrder.place}</Button>
        </div>
      </StickyBar>
    </div>
  );
}
