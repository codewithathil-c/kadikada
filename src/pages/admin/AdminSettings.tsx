import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useShop } from "@/lib/shop";
import { hhmm } from "@/lib/format";
import { Field, Input, Loading, PageHead, Switch, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { T } from "@/lib/strings";
import type { Area, Category } from "@/lib/types";

export default function AdminSettings() {
  const { settings, areas, categories, reload } = useShop();
  const { run, busy } = useAction();
  const [f, setF] = useState({ is_open: true, closed_message: "", open_time: "15:00", close_time: "19:30", min_order: "0", require_item_approval: true });
  const [newArea, setNewArea] = useState({ name: "", charge: "" });
  const [newCat, setNewCat] = useState("");
  useEffect(() => { if (settings) setF({ ...settings, open_time: hhmm(settings.open_time), close_time: hhmm(settings.close_time), min_order: String(settings.min_order) }); }, [settings]);
  if (!settings) return <Loading />;
  const db = (fn: () => PromiseLike<{ error: { message: string } | null }>, ok?: string) =>
    run(async () => { const { error } = await fn(); if (error) throw new Error(error.message); reload(); }, ok);

  return (
    <div className="space-y-5">
      <PageHead title={T.admin.settings} />
      <Card className="space-y-4 p-4">
        <h2 className="font-bold">{T.settings.shop}</h2>
        <Switch checked={f.is_open} onChange={(v) => setF({ ...f, is_open: v })} label={f.is_open ? T.admin.shopOpen : T.admin.shopClosed} />
        <Field label={T.settings.closedMessage}><Input value={f.closed_message} onChange={(e) => setF({ ...f, closed_message: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={T.settings.opens}><Input type="time" value={f.open_time} onChange={(e) => setF({ ...f, open_time: e.target.value })} /></Field>
          <Field label={T.settings.closes}><Input type="time" value={f.close_time} onChange={(e) => setF({ ...f, close_time: e.target.value })} /></Field>
        </div>
        <Field label={T.settings.minOrder}><Input type="number" inputMode="decimal" min={0} value={f.min_order} onChange={(e) => setF({ ...f, min_order: e.target.value })} /></Field>
        <Switch checked={f.require_item_approval} onChange={(v) => setF({ ...f, require_item_approval: v })} label={T.settings.needApproval} />
        <Button className="w-full" disabled={busy || !f.open_time || !f.close_time}
          onClick={() => db(() => supabase.from("shop_settings").update({ ...f, min_order: Number(f.min_order) || 0 }).eq("id", 1), T.common.saved)}>{T.common.save}</Button>
      </Card>

      <Card className="space-y-3 p-4">
        <h2 className="font-bold">{T.settings.areas}</h2>
        {areas.map((a) => <AreaRow key={a.id} a={a} db={db} busy={busy} />)}
        <div className="flex gap-2">
          <Input placeholder={T.settings.areaName} value={newArea.name} onChange={(e) => setNewArea({ ...newArea, name: e.target.value })} />
          <Input className="w-28" type="number" inputMode="decimal" placeholder="₹" value={newArea.charge} onChange={(e) => setNewArea({ ...newArea, charge: e.target.value })} />
          <Button disabled={busy || !newArea.name.trim()} onClick={async () => { await db(() => supabase.from("delivery_areas").insert({ name: newArea.name.trim(), charge: Number(newArea.charge) || 0 })); setNewArea({ name: "", charge: "" }); }}>{T.common.add}</Button>
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <h2 className="font-bold">{T.settings.categories}</h2>
        {categories.map((c) => <CatRow key={c.id} c={c} db={db} busy={busy} />)}
        <div className="flex gap-2">
          <Input placeholder={T.settings.categoryName} value={newCat} onChange={(e) => setNewCat(e.target.value)} />
          <Button disabled={busy || !newCat.trim()} onClick={async () => { await db(() => supabase.from("categories").insert({ name: newCat.trim(), sort: categories.length + 1 })); setNewCat(""); }}>{T.common.add}</Button>
        </div>
      </Card>
    </div>
  );
}

type Db = (fn: () => PromiseLike<{ error: { message: string } | null }>, ok?: string) => Promise<unknown>;

function AreaRow({ a, db, busy }: { a: Area; db: Db; busy: boolean }) {
  const [name, setName] = useState(a.name);
  const [charge, setCharge] = useState(String(a.charge));
  const dirty = name !== a.name || Number(charge) !== a.charge;
  return (
    <div className="flex items-center gap-2">
      <Input value={name} onChange={(e) => setName(e.target.value)} />
      <Input className="w-24" type="number" inputMode="decimal" value={charge} onChange={(e) => setCharge(e.target.value)} />
      {dirty && <Button size="sm" disabled={busy} onClick={() => db(() => supabase.from("delivery_areas").update({ name: name.trim(), charge: Number(charge) || 0 }).eq("id", a.id), T.common.saved)}>{T.common.save}</Button>}
      <Switch checked={a.active} onChange={(v) => db(() => supabase.from("delivery_areas").update({ active: v }).eq("id", a.id))} />
    </div>
  );
}
function CatRow({ c, db, busy }: { c: Category; db: Db; busy: boolean }) {
  const [name, setName] = useState(c.name);
  return (
    <div className="flex items-center gap-2">
      <Input value={name} onChange={(e) => setName(e.target.value)} />
      {name !== c.name && <Button size="sm" disabled={busy} onClick={() => db(() => supabase.from("categories").update({ name: name.trim() }).eq("id", c.id), T.common.saved)}>{T.common.save}</Button>}
      <Button size="icon" variant="ghost" aria-label={T.common.delete} disabled={busy} onClick={() => confirm(T.common.sure) && db(() => supabase.from("categories").delete().eq("id", c.id))}><Trash2 size={16} /></Button>
    </div>
  );
}
