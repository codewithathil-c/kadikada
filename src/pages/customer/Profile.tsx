import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { cleanPhone, inr, PHONE_RE } from "@/lib/format";
import { Field, Input, Loading, PageHead, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AddressForm } from "@/components/AddressForm";
import { T } from "@/lib/strings";
import type { Address } from "@/lib/types";

export default function Profile() {
  const { profile, session, refresh, signOut } = useAuth();
  const [name, setName] = useState(profile?.name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [editing, setEditing] = useState<Address | null | "new">(null);
  const { run, busy } = useAction();
  const addrs = useData(async () =>
    unwrap(await supabase.from("addresses").select("*, delivery_areas(name, charge)").eq("user_id", session!.user.id).order("created_at")) as Address[], [session?.user.id]);

  return (
    <div className="space-y-5">
      <PageHead title={T.profile.title} />
      <Card className="space-y-3 p-4">
        <Field label={T.common.name}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={T.common.phone}><div className="flex gap-2"><span className="flex items-center rounded-lg bg-black/5 px-3">+91</span><Input inputMode="numeric" value={phone} onChange={(e) => setPhone(cleanPhone(e.target.value))} /></div></Field>
        <p className="text-xs text-black/50">{profile?.email}</p>
        <Button className="w-full" disabled={busy || name.trim().length < 2 || !PHONE_RE.test(phone)}
          onClick={() => run(async () => { const { error } = await supabase.from("profiles").update({ name: name.trim(), phone }).eq("id", session!.user.id); if (error) throw error; await refresh(); }, T.common.saved)}>{T.common.save}</Button>
      </Card>

      <section className="space-y-2">
        <div className="flex items-center justify-between"><h2 className="font-bold">{T.profile.addresses}</h2><Button size="sm" onClick={() => setEditing("new")}><Plus size={16} />{T.common.add}</Button></div>
        {addrs.loading ? <Loading /> : !addrs.data?.length ? <p className="text-sm text-black/60">{T.profile.noAddresses}</p> :
          addrs.data.map((a) => (
            <Card key={a.id} className="flex items-start justify-between gap-2 p-3">
              <div className="text-sm"><p className="font-semibold">{a.label || a.house}</p><p className="text-black/70">{[a.house, a.street, a.landmark].filter(Boolean).join(", ")}</p>
                <p className="text-xs text-black/50">{a.delivery_areas?.name} · {inr(a.delivery_areas?.charge)} {a.lat != null && "· 📍"}</p></div>
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" onClick={() => setEditing(a)} aria-label={T.common.edit}><Pencil size={16} /></Button>
                <Button size="icon" variant="ghost" aria-label={T.common.delete} onClick={() => confirm(T.common.sure) && run(async () => { const { error } = await supabase.from("addresses").delete().eq("id", a.id); if (error) throw error; addrs.reload(); })}><Trash2 size={16} /></Button>
              </div>
            </Card>
          ))}
      </section>
      <Button variant="outline" className="w-full" onClick={signOut}>{T.common.signOut}</Button>
      {editing && <AddressForm key={editing === "new" ? "new" : editing.id} open onClose={() => setEditing(null)} initial={editing === "new" ? null : editing} onSaved={() => addrs.reload()} />}
    </div>
  );
}
