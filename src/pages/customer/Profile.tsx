import { useState } from "react";
import { Bell, CheckCircle2, ChevronRight, Download, Heart, LogOut, MapPin, Pencil, Plus, ReceiptText, Trash2 } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { isIOS, isStandalone } from "@/lib/push";
import { useInstall } from "@/lib/pwa";
import { cleanPhone, inr, PHONE_RE, showPhone } from "@/lib/format";
import { Avatar, Field, Input, Skeleton, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AddressForm } from "@/components/AddressForm";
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
      <InstallCard />
      <LangSwitch />
    </div>
  );
  return <MyProfile />;
}

function InstallCard() {
  const { canInstall, install } = useInstall();
  const [hint, setHint] = useState(false);
  if (isStandalone()) return null;
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand"><Download size={19} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{T.pwa.installTitle}</p>
          <p className="text-xs text-muted">{canInstall ? T.pwa.installText : isIOS() ? T.pwa.iosInstallText : "Open in Chrome/Edge or Safari to install"}</p>
        </div>
        {canInstall ? (
          <Button size="sm" onClick={install}>{T.pwa.installButton}</Button>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setHint(!hint)}>How?</Button>
        )}
      </div>
      {hint && !canInstall && (
        <p className="mt-2.5 rounded-xl bg-black/[0.04] p-2.5 text-xs text-muted">
          {isIOS()
            ? T.pwa.iosInstallText
            : "In Chrome/Edge: click the Install icon in the address bar (or ⋮ menu → Cast, save, and share → Install لُقْمَة). If it says Uninstall, the app is already installed!"}
        </p>
      )}
    </Card>
  );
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

  const authPhone = cleanPhone(session?.user.phone ?? "");
  const phoneVerified = !!profile?.phone && authPhone === profile.phone;

  return (
    <div className="space-y-5 pb-4 md:mx-auto md:max-w-3xl">
      <Card className="p-5">
        <div className="flex items-center gap-4">
          <Avatar name={profile?.name} className="h-14 w-14 bg-brand text-xl text-white" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-extrabold">{profile?.name}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium text-muted">{showPhone(profile?.phone)}</p>
              {phoneVerified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                  <CheckCircle2 size={12} />{T.onboarding.verified}
                </span>
              )}
            </div>
            {profile?.email && <p className="truncate text-xs text-muted">{profile.email}</p>}
          </div>
          <button type="button" onClick={() => document.getElementById("profile-details")?.scrollIntoView({ behavior: "smooth" })} aria-label={T.common.edit}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-black/[0.08] text-muted hover:bg-black/5">
            <Pencil size={16} />
          </button>
        </div>
      </Card>

      {/* Clean account menu rows matching the mockup */}
      <Card className="divide-y divide-black/[0.06] overflow-hidden">
        <Link to="/orders" className="flex items-center gap-3 px-4 py-3.5 text-sm font-bold hover:bg-black/[0.02]">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand"><ReceiptText size={18} /></span>
          <span className="flex-1">{T.nav.orders}</span>
          <ChevronRight size={18} className="text-muted" />
        </Link>
        <Link to="/favourites" className="flex items-center gap-3 px-4 py-3.5 text-sm font-bold hover:bg-black/[0.02]">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand"><Heart size={18} /></span>
          <span className="flex-1">{T.nav.saved}</span>
          <ChevronRight size={18} className="text-muted" />
        </Link>
        <button type="button" onClick={() => document.getElementById("saved-addresses")?.scrollIntoView({ behavior: "smooth" })} className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-bold hover:bg-black/[0.02]">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand"><MapPin size={18} /></span>
          <span className="flex-1">{T.profile.addresses}</span>
          <ChevronRight size={18} className="text-muted" />
        </button>
        <Link to="/notifications" className="flex items-center gap-3 px-4 py-3.5 text-sm font-bold hover:bg-black/[0.02]">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand"><Bell size={18} /></span>
          <span className="flex-1">{T.notif.title}</span>
          <ChevronRight size={18} className="text-muted" />
        </Link>
      </Card>

      <section id="profile-details" className="space-y-2.5">
        <h2 className="text-base font-extrabold">{T.profile.details}</h2>
        <Card className="space-y-3 p-4">
          <Field label={T.common.name}><Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
          <Field label={T.common.phone}><div className="flex gap-2"><span className="flex items-center rounded-xl bg-black/5 px-3.5 font-semibold">+91</span><Input inputMode="numeric" value={phone} onChange={(e) => setPhone(cleanPhone(e.target.value))} autoComplete="tel-national" /></div></Field>
          <Button className="w-full" disabled={busy || !dirty || name.trim().length < 2 || !PHONE_RE.test(phone)}
            onClick={() => run(async () => { const { error } = await supabase.from("profiles").update({ name: name.trim(), phone }).eq("id", session!.user.id); if (error) throw error; await refresh(); }, T.common.saved)}>{T.common.save}</Button>
        </Card>
      </section>

      <section id="saved-addresses" className="space-y-2.5">
        <div className="flex items-center justify-between"><h2 className="text-base font-extrabold">{T.profile.addresses}</h2><Button size="sm" variant="soft" onClick={() => setEditing("new")}><Plus size={16} strokeWidth={3} />{T.common.add}</Button></div>
        {addrs.loading ? <Skeleton className="h-20" /> : !addrs.data?.length ? (
          <Card className="flex flex-col items-center gap-1 p-6 text-center"><img src="/avatars/empty-address.webp" alt="" className="-mb-6 h-48 w-auto object-contain select-none sm:-mb-8 sm:h-56" draggable={false} /><p className="font-bold">{T.profile.noAddresses}</p><p className="text-sm text-muted">{T.profile.noAddressesHint}</p></Card>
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

      <InstallCard />
      <LangSwitch />
      <Button variant="outline" size="lg" className="w-full" onClick={signOut}><LogOut size={18} />{T.common.signOut}</Button>
      {editing && <AddressForm key={editing === "new" ? "new" : editing.id} open onClose={() => setEditing(null)} initial={editing === "new" ? null : editing} onSaved={() => addrs.reload()} />}
    </div>
  );
}
