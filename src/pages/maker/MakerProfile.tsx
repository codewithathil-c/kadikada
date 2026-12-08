import { useState } from "react";
import { Link } from "react-router-dom";
import { Bell, ChevronRight, HelpCircle, LogOut, Package, Save } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useShop } from "@/lib/shop";
import { cleanPhone, istDate, PHONE_RE, showPhone } from "@/lib/format";
import { waLink } from "@/lib/schedule";
import { AlertsCard } from "@/components/AlertsCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, useAction, useToast } from "@/components/ui/kit";
import { T } from "@/lib/strings";
import type { EarnRow } from "./MakerEarnings";

export default function MakerProfile() {
  const { profile, session, refresh, signOut } = useAuth();
  const { settings } = useShop();
  const toast = useToast();
  const { run, busy } = useAction();

  const [name, setName] = useState(profile?.name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");

  const { data: stats, loading } = useData(async () => {
    const [itemsRes, soldRes] = await Promise.all([
      supabase.from("food_items").select("id", { count: "exact", head: true }).eq("maker_id", session!.user.id),
      supabase.rpc("earnings_daily", { p_days: 30 }),
    ]);
    const soldRows = (soldRes.data ?? []) as EarnRow[];
    const today = istDate();
    return {
      itemCount: itemsRes.count ?? 0,
      sold30d: soldRows.reduce((a, r) => a + Number(r.items), 0),
      soldToday: soldRows.filter((r) => r.day === today).reduce((a, r) => a + Number(r.items), 0),
    };
  }, [session?.user.id], ["food_items", "orders"]);

  const initial = (profile?.name?.trim()[0] || "M").toUpperCase();
  const dirty = name.trim() !== (profile?.name ?? "") || cleanPhone(phone) !== (profile?.phone ?? "");

  const saveProfile = () => {
    const trimmed = name.trim();
    const cleaned = cleanPhone(phone);
    if (!trimmed) return toast("Please enter your name");
    if (cleaned && !PHONE_RE.test(cleaned)) return toast("Enter a valid 10-digit phone number");
    run(async () => {
      unwrap(await supabase.from("profiles").update({ name: trimmed, phone: cleaned || null }).eq("id", session!.user.id));
      await refresh();
      toast("Profile updated");
    });
  };

  return (
    <div className="space-y-4 md:mx-auto md:max-w-xl">
      <h1 className="text-2xl font-extrabold tracking-tight">Profile</h1>

      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand to-[#E63946] p-5 text-white shadow-lg">
        <div aria-hidden className="pointer-events-none absolute -right-5 -top-5 h-32 w-32 rounded-full bg-white/10" />
        <div aria-hidden className="pointer-events-none absolute right-5 top-4 text-4xl">👩‍🍳</div>

        <div className="flex items-center gap-3.5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-2xl font-extrabold text-brand shadow-sm">
            {initial}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xl font-extrabold leading-tight">{profile?.name || "Maker"}</p>
            <p className="mt-0.5 text-sm text-white/90">{showPhone(profile?.phone) || profile?.email || "Home kitchen"}</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-white/15 px-2 py-3 text-center backdrop-blur-sm">
            <p className="text-lg font-extrabold leading-tight">{loading ? "…" : (stats?.itemCount ?? 0)}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-white/85">My items</p>
          </div>
          <div className="rounded-2xl bg-white/15 px-2 py-3 text-center backdrop-blur-sm">
            <p className="text-lg font-extrabold leading-tight">{loading ? "…" : (stats?.soldToday ?? 0)}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-white/85">Sold today</p>
          </div>
          <div className="rounded-2xl bg-white/15 px-2 py-3 text-center backdrop-blur-sm">
            <p className="text-lg font-extrabold leading-tight">{loading ? "…" : (stats?.sold30d ?? 0)}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-white/85">Sold (30d)</p>
          </div>
        </div>
      </div>

      <Card className="space-y-3 p-4">
        <p className="text-sm font-extrabold">Account details</p>
        <Field label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
        </Field>
        <Field label="Phone">
          <Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile number" />
        </Field>
        {profile?.email && (
          <Field label="Email">
            <Input value={profile.email} disabled className="bg-black/[0.03] text-muted" />
          </Field>
        )}
        {dirty && (
          <Button onClick={saveProfile} disabled={busy} className="w-full">
            <Save size={16} />
            Save changes
          </Button>
        )}
      </Card>

      <AlertsCard />

      <div className="space-y-2.5">
        <Link
          to="/maker/items"
          className="flex items-center gap-3.5 rounded-2xl border border-black/[0.06] bg-white p-4 shadow-card transition hover:bg-black/[0.015]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand">
            <Package size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-ink">{T.nav.myItems}</p>
            <p className="text-xs text-muted">Add dishes, update stock & availability</p>
          </div>
          <ChevronRight size={18} className="text-black/35" />
        </Link>

        <Link
          to="/notifications"
          className="flex items-center gap-3.5 rounded-2xl border border-black/[0.06] bg-white p-4 shadow-card transition hover:bg-black/[0.015]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand">
            <Bell size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-ink">{T.notif.title}</p>
            <p className="text-xs text-muted">Order & approval alerts</p>
          </div>
          <ChevronRight size={18} className="text-black/35" />
        </Link>

        {settings?.whatsapp ? (
          <a
            href={waLink(settings.whatsapp, `Hi, this is ${profile?.name ?? "a maker"} from the kitchen.`)}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3.5 rounded-2xl border border-black/[0.06] bg-white p-4 shadow-card transition hover:bg-black/[0.015]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand">
              <HelpCircle size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-ink">Help & support</p>
              <p className="text-xs text-muted">Chat with the shop team on WhatsApp</p>
            </div>
            <ChevronRight size={18} className="text-black/35" />
          </a>
        ) : null}
      </div>

      <button
        type="button"
        onClick={signOut}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-black/[0.08] bg-white py-3.5 text-sm font-bold text-ink shadow-card transition hover:bg-black/[0.03]"
      >
        <LogOut size={17} />
        {T.common.signOut}
      </button>
    </div>
  );
}
