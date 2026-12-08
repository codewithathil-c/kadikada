import { useState } from "react";
import { Camera } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useShop } from "@/lib/shop";
import { resizeImage } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Sheet, Switch, Textarea, useAction } from "@/components/ui/kit";
import { ItemPhoto } from "@/components/ItemPhoto";
import { T } from "@/lib/strings";
import type { FoodItem, Tag, Unit } from "@/lib/types";

export function ItemForm({ open, onClose, item, onSaved }: { open: boolean; onClose: () => void; item: FoodItem | null; onSaved: () => void }) {
  const { session } = useAuth();
  const { categories, settings } = useShop();
  const [f, setF] = useState({
    name: item?.name ?? "", name_ml: item?.name_ml ?? "", description: item?.description ?? "", price: item ? String(item.price) : "",
    category_id: item?.category_id ?? "", unit: (item?.unit ?? "plate") as Unit, tag: (item?.tag ?? "veg") as Tag,
    qty: item ? String(item.qty) : "0", available: item?.available ?? true,
  });
  const [photo, setPhoto] = useState<{ blob: Blob; preview: string } | null>(null);
  const { run, busy } = useAction();
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const willNeedApproval = settings?.require_item_approval && (!item || item.name !== f.name.trim() || String(item.price) !== f.price || !!photo);

  const pick = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) throw new Error("Please select an image file");
    if (file.size > 10 * 1024 * 1024) throw new Error("Image must be 10 MB or smaller");
    const blob = await resizeImage(file);
    setPhoto({ blob, preview: URL.createObjectURL(blob) });
  };

  const save = () => run(async () => {
    let photo_url = item?.photo_url ?? null;
    if (photo) {
      const path = `${session!.user.id}/${crypto.randomUUID()}.jpg`;
      const up = await supabase.storage.from("food-photos").upload(path, photo.blob, { contentType: "image/jpeg" });
      if (up.error) throw up.error;
      photo_url = supabase.storage.from("food-photos").getPublicUrl(path).data.publicUrl;
    }
    const row = { name: f.name.trim(), name_ml: f.name_ml.trim() || null, description: f.description.trim() || null, price: Number(f.price), category_id: f.category_id || null,
      unit: f.unit, tag: f.tag, qty: Math.max(0, parseInt(f.qty) || 0), available: f.available, photo_url };
    const { error } = item ? await supabase.from("food_items").update(row).eq("id", item.id) : await supabase.from("food_items").insert({ ...row, maker_id: session!.user.id });
    if (error) throw error;
    onSaved(); onClose();
  }, T.common.saved);

  return (
    <Sheet open={open} onClose={onClose} title={item ? T.items.edit : T.items.add}>
      <div className="space-y-3">
        <label className="relative block cursor-pointer overflow-hidden rounded-xl">
          {photo ? <img src={photo.preview} alt="" className="aspect-[4/3] w-full object-cover" /> : <ItemPhoto url={item?.photo_url ?? null} tag={f.tag} className="aspect-[4/3] w-full" />}
          <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-black/70 px-3 py-1.5 text-sm text-white"><Camera size={16} />{T.items.photo}</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) run(() => pick(f)); }} />
        </label>
        <Field label={T.common.name}><Input value={f.name} onChange={set("name")} /></Field>
        <Field label={T.items.nameMl}><Input value={f.name_ml} onChange={set("name_ml")} lang="ml" /></Field>
        <Field label={T.items.description}><Textarea value={f.description} onChange={set("description")} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`${T.common.price} (₹)`}><Input type="number" inputMode="decimal" min={0} value={f.price} onChange={set("price")} /></Field>
          <Field label={T.items.todayQty} hint={T.items.todayQtyHint}><Input type="number" inputMode="numeric" min={0} value={f.qty} onChange={set("qty")} /></Field>
          <Field label={T.items.category}><Select value={f.category_id} onChange={set("category_id")}><option value="">—</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label={T.items.unit}><Select value={f.unit} onChange={set("unit")}>{(["plate", "piece", "packet"] as Unit[]).map((u) => <option key={u} value={u}>{T.unit[u]}</option>)}</Select></Field>
          <Field label={T.items.tag}><Select value={f.tag} onChange={set("tag")}>{(["veg", "egg", "non_veg"] as Tag[]).map((u) => <option key={u} value={u}>{T.tag[u]}</option>)}</Select></Field>
        </div>
        <Switch checked={f.available} onChange={(v) => setF({ ...f, available: v })} label={T.items.availableToday} />
        {willNeedApproval && <p className="rounded-lg bg-yellow-50 p-3 text-sm text-yellow-900">{T.items.needsApproval}</p>}
        <Button className="h-12 w-full text-base" disabled={busy || !f.name.trim() || f.price === "" || Number(f.price) < 0} onClick={save}>{T.common.save}</Button>
      </div>
    </Sheet>
  );
}
