import { useEffect, useState } from "react";
import { Clock, FolderTree, MapPin, Store, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useShop } from "@/lib/shop";
import { hhmm } from "@/lib/format";
import { Field, Input, PageHead, SectionCard, Skeleton, Switch, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { StickyBar } from "@/components/StickyBar";
import { T } from "@/lib/strings";
import type { Area, Category } from "@/lib/types";

type Db = (fn: () => PromiseLike<{ error: { message: string } | null }>, ok?: string) => Promise<unknown>;

export default function AdminSettings() {
  const { settings, areas, categories, reload } = useShop();
  const { run, busy } = useAction();
  const [f, setF] = useState({ is_open: true, closed_message: "", open_time: "15:00", close_time: "19:30", min_order: "0", require_item_approval: true });
  const [newArea, setNewArea] = useState({ name: "", charge: "" });
  const [newCat, setNewCat] = useState("");
  useEffect(() => { if (settings) setF({ ...settings, open_time: hhmm(settings.open_time), close_time: hhmm(settings.close_time), min_order: String(settings.min_order) }); }, [settings]);
  if (!settings) return <div className="space-y-3"><Skeleton className="h-9 w-40" /><Skeleton className="h-64" /></div>;
  const db: Db = (fn, ok) => run(async () => { const { error } = await fn(); if (error) throw new Error(error.message); reload(); }, ok);
  const dirty = f.is_open !== settings.is_open || f.closed_message !== settings.closed_message || f.open_time !== hhmm(settings.open_time) || f.close_time !== hhmm(settings.close_time)
    || Number(f.min_order) !== Number(settings.min_order) || f.require_item_approval !== settings.require_item_approval;
  const save = () => db(() => supabase.from("shop_settings").update({ ...f, min_order: Number(f.min_order) || 0 }).eq("id", 1), T.common.saved);

  return (
    <div className="space-y-4 pb-28">
      <PageHead title={T.admin.settings} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <SectionCard title={T.settings.shop} icon={Store}>
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl bg-black/[0.04] p-3"><div><p className="font-bold">{f.is_open ? T.admin.shopOpen : T.admin.shopClosed}</p><p className="text-xs text-muted">{T.settings.openHint}</p></div>
                <Switch checked={f.is_open} onChange={(v) => setF({ ...f, is_open: v })} /></div>
              <Field label={T.settings.closedMessage}><Input value={f.closed_message} onChange={(e) => setF({ ...f, closed_message: e.target.value })} /></Field>
              <Field label={T.settings.minOrder}><Input type="number" inputMode="decimal" min={0} value={f.min_order} onChange={(e) => setF({ ...f, min_order: e.target.value })} /></Field>
              <div className="flex items-start justify-between gap-3 rounded-xl bg-black/[0.04] p-3"><div><p className="font-bold">{T.settings.needApproval}</p><p className="text-xs text-muted">{T.settings.approvalHint}</p></div>
                <Switch checked={f.require_item_approval} onChange={(v) => setF({ ...f, require_item_approval: v })} /></div>
            </div>
          </SectionCard>

          <SectionCard title={T.settings.hours} icon={Clock}>
            <div className="grid grid-cols-2 gap-3">
              <Field label={T.settings.opens}><Input type="time" value={f.open_time} onChange={(e) => setF({ ...f, open_time: e.target.value })} /></Field>
              <Field label={T.settings.closes}><Input type="time" value={f.close_time} onChange={(e) => setF({ ...f, close_time: e.target.value })} /></Field>
            </div>
            <p className="mt-2 text-xs text-muted">{T.settings.hoursHint}</p>
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard title={T.settings.areas} icon={MapPin}>
            <div className="space-y-2.5">
              {areas.length === 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{T.settings.noAreas}</p>}
              {areas.map((a) => <AreaRow key={a.id} a={a} db={db} busy={busy} />)}
              <div className="flex gap-2 border-t border-dashed border-black/15 pt-3">
                <Input placeholder={T.settings.areaName} value={newArea.name} onChange={(e) => setNewArea({ ...newArea, name: e.target.value })} />
                <Input className="w-24" type="number" inputMode="decimal" placeholder="₹" aria-label="Delivery charge" value={newArea.charge} onChange={(e) => setNewArea({ ...newArea, charge: e.target.value })} />
                <Button disabled={busy || !newArea.name.trim()} onClick={async () => { await db(() => supabase.from("delivery_areas").insert({ name: newArea.name.trim(), charge: Number(newArea.charge) || 0 })); setNewArea({ name: "", charge: "" }); }}>{T.common.add}</Button>
              </div>
            </div>
          </SectionCard>

          <SectionCard title={T.settings.categories} icon={FolderTree}>
            <div className="space-y-2.5">
              {categories.map((c) => <CatRow key={c.id} c={c} db={db} busy={busy} />)}
              <div className="flex gap-2 border-t border-dashed border-black/15 pt-3">
                <Input placeholder={T.settings.categoryName} value={newCat} onChange={(e) => setNewCat(e.target.value)} />
                <Button disabled={busy || !newCat.trim()} onClick={async () => { await db(() => supabase.from("categories").insert({ name: newCat.trim(), sort: categories.length + 1 })); setNewCat(""); }}>{T.common.add}</Button>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      {dirty && (
        <StickyBar>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-white p-3 shadow-float">
            <p className="pl-1 text-sm font-bold">{T.settings.unsaved}</p>
            <div className="flex gap-2"><Button variant="ghost" onClick={() => setF({ ...settings, open_time: hhmm(settings.open_time), close_time: hhmm(settings.close_time), min_order: String(settings.min_order) })}>{T.settings.discard}</Button>
              <Button disabled={busy || !f.open_time || !f.close_time} onClick={save}>{T.common.save}</Button></div>
          </div>
        </StickyBar>
      )}
    </div>
  );
}

function AreaRow({ a, db, busy }: { a: Area; db: Db; busy: boolean }) {
  const [name, setName] = useState(a.name);
  const [charge, setCharge] = useState(String(a.charge));
  const dirty = name !== a.name || Number(charge) !== a.charge;
  return (
    <div className="flex items-center gap-2">
      <Input value={name} onChange={(e) => setName(e.target.value)} aria-label={T.settings.areaName} />
      <Input className="w-24" type="number" inputMode="decimal" value={charge} onChange={(e) => setCharge(e.target.value)} aria-label="Delivery charge" />
      {dirty && <Button size="sm" disabled={busy} onClick={() => db(() => supabase.from("delivery_areas").update({ name: name.trim(), charge: Number(charge) || 0 }).eq("id", a.id), T.common.saved)}>{T.common.save}</Button>}
      <Switch checked={a.active} onChange={(v) => db(() => supabase.from("delivery_areas").update({ active: v }).eq("id", a.id))} />
    </div>
  );
}
function CatRow({ c, db, busy }: { c: Category; db: Db; busy: boolean }) {
  const [name, setName] = useState(c.name);
  return (
    <div className="flex items-center gap-2">
      <Input value={name} onChange={(e) => setName(e.target.value)} aria-label={T.settings.categoryName} />
      {name !== c.name && <Button size="sm" disabled={busy} onClick={() => db(() => supabase.from("categories").update({ name: name.trim() }).eq("id", c.id), T.common.saved)}>{T.common.save}</Button>}
      <Button size="icon" variant="ghost" aria-label={T.common.delete} disabled={busy} onClick={() => confirm(T.common.sure) && db(() => supabase.from("categories").delete().eq("id", c.id))}><Trash2 size={16} /></Button>
    </div>
  );
}
