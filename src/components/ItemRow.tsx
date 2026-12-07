import { useState } from "react";
import { Minus, Pencil, Plus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { inr } from "@/lib/format";
import { Badge, Switch, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { T } from "@/lib/strings";
import type { FoodItem } from "@/lib/types";

/** Compact item card with quantity + availability controls (maker and admin). */
export function ItemRow({ item, onChanged, onEdit, extra }: { item: FoodItem; onChanged: () => void; onEdit: () => void; extra?: React.ReactNode }) {
  const [qty, setQty] = useState(String(item.qty));
  const { run, busy } = useAction();
  const saveQty = (n: number) => run(async () => {
    const v = Math.max(0, n); setQty(String(v));
    const { error } = await supabase.from("food_items").update({ qty: v }).eq("id", item.id); if (error) throw error; onChanged();
  });
  const tone = item.approval === "approved" ? "green" : item.approval === "pending" ? "yellow" : "red";
  return (
    <Card className="min-w-0 space-y-3 overflow-hidden p-3">
      <div className="flex gap-3">
        <ItemPhoto url={item.photo_url} tag={item.tag} className="h-20 w-20 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5"><TagDot tag={item.tag} /><p className="truncate font-semibold">{item.name}</p></div>
          <p className="text-sm text-black/60">{inr(item.price)} / {T.unit[item.unit]}{item.profiles?.name ? ` · ${item.profiles.name}` : ""}</p>
          <div className="mt-1 flex flex-wrap gap-1.5"><Badge tone={tone}>{T.approval[item.approval]}</Badge>{item.qty <= 0 && <Badge tone="red">{T.menu.soldOut}</Badge>}</div>
        </div>
        <Button size="icon" variant="ghost" onClick={onEdit} aria-label={T.common.edit}><Pencil size={18} /></Button>
      </div>
      {item.admin_note && <p className="rounded-lg bg-black/5 p-2 text-sm"><b>{T.items.adminNote}:</b> {item.admin_note}</p>}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button size="icon" variant="outline" disabled={busy} onClick={() => saveQty(item.qty - 1)}><Minus size={16} /></Button>
          <input inputMode="numeric" className="h-8 w-14 rounded-lg border border-black/15 text-center" value={qty}
            onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))} onBlur={() => Number(qty) !== item.qty && saveQty(Number(qty) || 0)} />
          <Button size="icon" variant="outline" disabled={busy} onClick={() => saveQty(item.qty + 1)}><Plus size={16} /></Button>
          <span className="ml-1 text-xs text-black/60">{T.items.left}</span>
        </div>
        <Switch checked={item.available} disabled={busy} label={item.available ? T.items.on : T.items.off}
          onChange={(v) => run(async () => { const { error } = await supabase.from("food_items").update({ available: v }).eq("id", item.id); if (error) throw error; onChanged(); })} />
      </div>
      {extra}
    </Card>
  );
}
