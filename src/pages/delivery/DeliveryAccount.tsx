import { Link } from "react-router-dom";
import { Bell, ChevronRight, FileText, HelpCircle, LogOut } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { useShop } from "@/lib/shop";
import { inr, showPhone } from "@/lib/format";
import { waLink } from "@/lib/schedule";
import { Skeleton } from "@/components/ui/kit";
import { T } from "@/lib/strings";
import type { DayRow } from "./DeliverySummary";

export default function DeliveryAccount() {
  const { profile, signOut } = useAuth();
  const { settings } = useShop();
  const { data, loading } = useData(
    async () => unwrap(await supabase.rpc("delivery_daily", { p_days: 30 })) as DayRow[],
    [],
    ["orders"],
  );

  const rows = data ?? [];
  const totalDeliveries = rows.reduce((a, r) => a + Number(r.deliveries), 0);
  const totalCash = rows.reduce((a, r) => a + Number(r.cash), 0);
  const owed = rows.reduce((a, r) => a + Number(r.unsettled), 0);
  const initial = (profile?.name?.trim()[0] || "R").toUpperCase();

  return (
    <div className="space-y-4 md:mx-auto md:max-w-xl">
      <h1 className="text-2xl font-extrabold tracking-tight">Account</h1>

      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand to-[#E63946] p-5 text-white shadow-lg">
        <div aria-hidden className="pointer-events-none absolute -right-5 -top-5 h-32 w-32 rounded-full bg-white/10" />
        <div aria-hidden className="pointer-events-none absolute right-5 top-4 text-4xl">🛵</div>

        <div className="flex items-center gap-3.5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-2xl font-extrabold text-brand shadow-sm">
            {initial}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xl font-extrabold leading-tight">{profile?.name || "Rider"}</p>
            <p className="mt-0.5 text-sm text-white/90">{showPhone(profile?.phone) || "Delivery partner"}</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-white/15 px-2 py-3 text-center backdrop-blur-sm">
            <p className="text-lg font-extrabold leading-tight">{loading ? "…" : totalDeliveries}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-white/85">Deliveries</p>
          </div>
          <div className="rounded-2xl bg-white/15 px-2 py-3 text-center backdrop-blur-sm">
            <p className="text-lg font-extrabold leading-tight">{loading ? "…" : inr(totalCash)}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-white/85">Collected</p>
          </div>
          <div className="rounded-2xl bg-white/15 px-2 py-3 text-center backdrop-blur-sm">
            <p className="text-lg font-extrabold leading-tight">{loading ? "…" : inr(owed)}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-white/85">To hand over</p>
          </div>
        </div>
      </div>

      {loading && <Skeleton className="h-12" />}

      <div className="space-y-2.5">
        <MenuRow
          to="/notifications"
          icon={Bell}
          title={T.notif.title}
          subtitle="Phone alerts & order updates"
        />
        <MenuRow
          to="/delivery/summary"
          icon={FileText}
          title="Delivery history"
          subtitle="Daily deliveries & cash settlement"
        />
        {settings?.whatsapp ? (
          <a
            href={waLink(settings.whatsapp, `Hi, this is ${profile?.name ?? "rider"} regarding today's deliveries.`)}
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
        ) : (
          <div className="flex items-center gap-3.5 rounded-2xl border border-black/[0.06] bg-white p-4 shadow-card opacity-75">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand">
              <HelpCircle size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-ink">Help & support</p>
              <p className="text-xs text-muted">Contact your shop admin for help</p>
            </div>
          </div>
        )}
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

function MenuRow({ to, icon: Icon, title, subtitle }: { to: string; icon: typeof Bell; title: string; subtitle: string }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3.5 rounded-2xl border border-black/[0.06] bg-white p-4 shadow-card transition hover:bg-black/[0.015]"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand">
        <Icon size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold text-ink">{title}</p>
        <p className="text-xs text-muted">{subtitle}</p>
      </div>
      <ChevronRight size={18} className="text-black/35" />
    </Link>
  );
}
