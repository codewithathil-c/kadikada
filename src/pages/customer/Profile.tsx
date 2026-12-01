import { useState } from "react";
import { LogOut, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { cleanPhone, inr, PHONE_RE, showPhone } from "@/lib/format";
import { Avatar, Field, Input, Skeleton, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AddressForm } from "@/components/AddressForm";
import { AlertsCard } from "@/components/AlertsCard";
import { LangSwitch } from "@/components/LangSwitch";
import { Link } from "react-router-dom";
import { T } from "@/lib/strings";
import type { Address } from "@/lib/types";

export default function Profile() {
  const { session } = useAuth();
  if (!session) return (
    <div className="space-y-5 pb-4">
      <Card className="flex flex-col items-center gap-2 bg-gradient-to-br from-brand-50 to-white p-6 text-center">
        <span className="text-4xl">👋</span><h1 className="text-xl font-extrabold">{T.auth.headline}</h1><p className="text-sm text-muted">{T.checkout.guestNote}</p>
        <Link to="/login" className="mt-2 w-full"><Button size="lg" className="w-full">{T.auth.tabLogin} / {T.auth.tabSignup}</Button></Link>
      </Card>
      <LangSwitch />
    </div>
  );
  return <MyProfile />;
}

function MyProfile() {
  const { profile, session, refresh, signOut } = useAuth();
  const [name, setName] = useState(profile?.name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [editing, setEditing] = useState<Address | null | "new">(null);
  const { run, busy } = useAction();
  const addrs = useData(async () =>
    unwrap(await supabase.from("addresses").select("*, delivery_areas(name, charge)").eq("user_id", session!.user.id).order("created_at")) as Address[], [session?.user.id]);
  const dirty = name.trim() !== (profile?.name ?? "") || phone !== (profile?.phone ?? "");

  return (
    <div className="space-y-6 pb-4">
      <Card className="flex items-center gap-4 bg-gradient-to-br from-brand-50 to-white p-5">
        <Avatar name={profile?.name} className="h-16 w-16 text-2xl" />
        <div className="min-w-0"><h1 className="truncate text-xl font-extrabold">{profile?.name}</h1><p className="text-sm font-medium">{showPhone(profile?.phone)}</p><p className="truncate text-xs text-muted">{profile?.email}</p></div>
      </Card>

      <section className="space-y-2.5">
        <h2 className="text-base font-extrabold">{T.profile.details}</h2>
        <Card className="space-y-3 p-4">
          <Field label={T.common.name}><Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
          <Field label={T.common.phone}><div className="flex gap-2"><span className="flex items-center rounded-xl bg-black/5 px-3.5 font-semibold">+91</span><Input inputMode="numeric" value={phone} onChange={(e) => setPhone(cleanPhone(e.target.value))} autoComplete="tel-national" /></div></Field>
          <Button className="w-full" disabled={busy || !dirty || name.trim().length < 2 || !PHONE_RE.test(phone)}
            onClick={() => run(async () => { const { error } = await supabase.from("profiles").update({ name: name.trim(), phone }).eq("id", session!.user.id); if (error) throw error; await refresh(); }, T.common.saved)}>{T.common.save}</Button>
        </Card>
      </section>

      <section className="space-y-2.5">
        <div className="flex items-center justify-between"><h2 className="text-base font-extrabold">{T.profile.addresses}</h2><Button size="sm" variant="soft" onClick={() => setEditing("new")}><Plus size={16} strokeWidth={3} />{T.common.add}</Button></div>
        {addrs.loading ? <Skeleton className="h-20" /> : !addrs.data?.length ? (
          <Card className="flex flex-col items-center gap-1 p-6 text-center"><span className="text-3xl">🏠</span><p className="font-bold">{T.profile.noAddresses}</p><p className="text-sm text-muted">{T.profile.noAddressesHint}</p></Card>
        ) : addrs.data.map((a) => (
          <Card key={a.id} className="flex items-start gap-3 p-3.5">
            <span className="mt-0.5 rounded-full bg-brand-50 p-2 text-brand"><MapPin size={18} /></span>
            <div className="min-w-0 flex-1 text-sm"><p className="font-bold">{a.label || a.house}</p><p className="text-muted">{[a.house, a.street, a.landmark].filter(Boolean).join(", ")}</p>
              <p className="mt-0.5 text-xs text-muted">{a.delivery_areas?.name} · {T.common.delivery} {inr(a.delivery_areas?.charge)}{a.lat != null && " · Map pin saved"}</p></div>
            <div className="flex">
              <Button size="icon" variant="ghost" onClick={() => setEditing(a)} aria-label={T.common.edit}><Pencil size={17} /></Button>
              <Button size="icon" variant="ghost" aria-label={T.common.delete} onClick={() => confirm(T.common.sure) && run(async () => { const { error } = await supabase.from("addresses").delete().eq("id", a.id); if (error) throw error; addrs.reload(); })}><Trash2 size={17} /></Button>
            </div>
          </Card>
        ))}
      </section>

      <LangSwitch />
      <AlertsCard />
      <Button variant="outline" size="lg" className="w-full" onClick={signOut}><LogOut size={18} />{T.common.signOut}</Button>
      {editing && <AddressForm key={editing === "new" ? "new" : editing.id} open onClose={() => setEditing(null)} initial={editing === "new" ? null : editing} onSaved={() => addrs.reload()} />}
    </div>
  );
}
