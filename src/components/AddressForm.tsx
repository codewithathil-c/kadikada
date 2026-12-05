import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useShop } from "@/lib/shop";
import { MapPin, type LatLng } from "@/components/MapPin";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Sheet, useAction } from "@/components/ui/kit";
import { inr } from "@/lib/format";
import { T } from "@/lib/strings";
import type { Address } from "@/lib/types";

export function AddressForm({ open, onClose, initial, defaultPin, onSaved }: { open: boolean; onClose: () => void; initial?: Address | null; defaultPin?: LatLng | null; onSaved: (id: string) => void }) {
  const { session } = useAuth();
  const { areas } = useShop();
  const [f, setF] = useState({ label: initial?.label ?? "", house: initial?.house ?? "", street: initial?.street ?? "", landmark: initial?.landmark ?? "", area_id: initial?.area_id ?? "" });
  const [pin, setPin] = useState<LatLng | null>(initial?.lat != null && initial?.lng != null ? [initial.lat, initial.lng] : defaultPin ?? null);
  const { run, busy } = useAction();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const active = areas.filter((a) => a.active || a.id === initial?.area_id);

  const save = () => run(async () => {
    const row = { user_id: session!.user.id, label: f.label.trim() || null, house: f.house.trim(), street: f.street.trim() || null,
      landmark: f.landmark.trim() || null, area_id: f.area_id, lat: pin?.[0] ?? null, lng: pin?.[1] ?? null };
    const q = initial ? supabase.from("addresses").update(row).eq("id", initial.id).select("id").single() : supabase.from("addresses").insert(row).select("id").single();
    const { data, error } = await q;
    if (error) throw error;
    onSaved(data!.id); onClose();
  });

  return (
    <Sheet open={open} onClose={onClose} title={initial ? T.addr.edit : T.addr.add}>
      <div className="space-y-3">
        <Field label={T.addr.label}><Input value={f.label} onChange={set("label")} placeholder={T.addr.labelPh} /></Field>
        <Field label={T.addr.house}><Input value={f.house} onChange={set("house")} /></Field>
        <Field label={T.addr.street}><Input value={f.street} onChange={set("street")} /></Field>
        <Field label={T.addr.landmark}><Input value={f.landmark} onChange={set("landmark")} /></Field>
        <Field label={T.addr.area}>
          <Select value={f.area_id} onChange={set("area_id")}>
            <option value="">{T.addr.chooseArea}</option>
            {active.map((a) => <option key={a.id} value={a.id}>{a.name} — {T.common.delivery} {inr(a.charge)}</option>)}
          </Select>
        </Field>
        <MapPin value={pin} onChange={setPin} />
        <Button className="h-12 w-full text-base" disabled={busy || !f.house.trim() || !f.area_id} onClick={save}>{T.common.save}</Button>
      </div>
    </Sheet>
  );
}
