import { NavLink, Outlet, Link } from "react-router-dom";
import { Bell, LogOut, type LucideIcon } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { PwaBanners } from "@/components/PwaBanners";
import { useNotifications } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import { T } from "@/lib/strings";

export interface NavItem { to: string; label: string; icon: LucideIcon; end?: boolean; badge?: number; mobile?: boolean; desktop?: boolean }

export function BellLink() {
  const { unread } = useNotifications();
  return (
    <Link to="/notifications" aria-label={T.notif.title} className="relative rounded-full p-2 hover:bg-black/5">
      <Bell size={24} />
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs font-bold text-white">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}

export function Layout({ nav }: { nav: NavItem[] }) {
  const { profile, signOut } = useAuth();
  const mobileNav = nav.filter((n) => n.mobile !== false);
  return (
    <div className="min-h-dvh md:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-black/10 bg-white p-4 md:flex">
        <div className="mb-6 text-2xl font-extrabold text-brand">🍠 {T.app.name}</div>
        <nav className="flex-1 space-y-1">
          {nav.filter((n) => n.desktop !== false).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) =>
              cn("flex items-center gap-3 rounded-lg px-3 py-2.5 font-medium", isActive ? "bg-brand text-white" : "hover:bg-black/5")}>
              <n.icon size={20} />{n.label}
              {!!n.badge && <span className="ml-auto rounded-full bg-red-600 px-2 text-xs text-white">{n.badge}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-black/10 pt-3 text-sm">
          <p className="truncate font-medium">{profile?.name}</p>
          <button onClick={signOut} className="mt-2 flex items-center gap-2 text-black/60 hover:text-black"><LogOut size={16} />{T.common.signOut}</button>
        </div>
      </aside>

      <div className="min-w-0 flex-1 pb-24 md:pb-8">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-black/10 bg-cream/95 px-4 py-2 backdrop-blur">
          <span className="text-xl font-extrabold text-brand md:invisible">🍠 {T.app.name}</span>
          <BellLink />
        </header>
        <main className="mx-auto max-w-5xl p-4">
          {profile?.blocked && <div className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-900">{T.cart.blocked}</div>}
          <PwaBanners />
          <Outlet />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-black/10 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {mobileNav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) =>
            cn("relative flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-medium", isActive ? "text-brand" : "text-black/55")}>
            <n.icon size={24} />{n.label}
            {!!n.badge && <span className="absolute right-[22%] top-1 rounded-full bg-red-600 px-1.5 text-[10px] text-white">{n.badge}</span>}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
