import { NavLink, Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, ChevronLeft, LogOut, type LucideIcon } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useNotifications } from "@/lib/notifications";
import { PwaBanners } from "@/components/PwaBanners";
import { Avatar } from "@/components/ui/kit";
import { cn } from "@/lib/utils";
import { T } from "@/lib/strings";

export interface NavItem { to: string; label: string; icon: LucideIcon; end?: boolean; badge?: number; mobile?: boolean; desktop?: boolean; center?: boolean }

export function BellLink({ className }: { className?: string }) {
  const { unread } = useNotifications();
  const { session } = useAuth();
  if (!session) return <Link to="/login" className={cn("flex h-10 items-center rounded-full px-3.5 text-sm font-bold text-brand hover:bg-black/5", className)}>{T.auth.tabLogin}</Link>;
  return (
    <Link to="/notifications" aria-label={unread ? `${T.notif.title} (${unread})` : T.notif.title} className={cn("relative flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5", className)}>
      <Bell size={22} />
      {unread > 0 && (
        <span key={unread} className="anim-pop absolute right-0 top-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold leading-none text-white ring-2 ring-cream">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}

export const Logo = ({ className }: { className?: string }) => (
  <span className={cn("flex items-center gap-2", className)}>
    <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand text-base shadow-sm">🍠</span>
    <span className="text-xl font-extrabold tracking-tight text-brand">{T.app.name}</span>
  </span>
);

export function Layout({ nav, variant = "staff", hideHeaderOn = [] }: { nav: NavItem[]; variant?: "staff" | "customer"; hideHeaderOn?: string[] }) {
  const { profile, session, signOut } = useAuth();
  const { pathname } = useLocation();
  const goBack = useNavigate();
  const mobileNav = nav.filter((n) => n.mobile !== false);
  const customer = variant === "customer";
  const hideHeader = hideHeaderOn.includes(pathname);
  const showBack = /^\/(orders|track|admin\/orders)\/[^/]+$/.test(pathname) || pathname === "/notifications";
  return (
    <div className="min-h-dvh md:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-black/[0.07] bg-white p-4 md:flex">
        <Logo className="mb-6 px-1" />
        <nav className="flex-1 space-y-1">
          {nav.filter((n) => n.desktop !== false).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) =>
              cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold transition", isActive ? "bg-brand text-white shadow-sm" : "text-ink/80 hover:bg-black/5")}>
              <n.icon size={20} />{n.label}
              {!!n.badge && <span className="ml-auto rounded-full bg-red-600 px-2 text-xs text-white">{n.badge}</span>}
            </NavLink>
          ))}
        </nav>
        {!session ? <Link to="/login" className="rounded-xl bg-brand px-3 py-2.5 text-center text-sm font-bold text-white">{T.auth.tabLogin}</Link> : <div className="flex items-center gap-3 border-t border-black/[0.07] pt-3">
          <Avatar name={profile?.name} className="h-9 w-9 text-sm" />
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{profile?.name}</p>
            <button onClick={signOut} className="flex items-center gap-1 text-xs text-black/60 hover:text-black"><LogOut size={12} />{T.common.signOut}</button></div>
        </div>}
      </aside>

      <div className={cn("min-w-0 flex-1 md:pb-10", customer ? "pb-[calc(7.5rem+env(safe-area-inset-bottom))]" : "pb-[calc(5.5rem+env(safe-area-inset-bottom))]")}>
        <header className={cn("sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/[0.06] px-3 backdrop-blur-md md:px-6", "bg-cream/90", hideHeader && "hidden")}>
          {showBack
            ? <button onClick={() => goBack(-1)} aria-label={T.common.back} className="-ml-1 flex h-10 items-center gap-1 rounded-full pl-1 pr-3 text-[15px] font-semibold hover:bg-black/5 md:hidden"><ChevronLeft size={22} />{T.common.back}</button>
            : <Logo className="md:invisible" />}
          <BellLink />
        </header>
        <main className="mx-auto max-w-5xl px-4 pb-4 pt-4 md:px-6">
          {profile?.blocked && <div className="mb-4 rounded-2xl bg-red-50 p-3 text-sm text-red-900">{T.cart.blocked}</div>}
          <PwaBanners />
          <Outlet />
        </main>
      </div>

      {customer ? (
        <nav aria-label="Main" className="fixed inset-x-3 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-40 md:hidden">
          <div className="flex items-end justify-between rounded-[28px] border border-black/[0.05] bg-white/95 px-2 pb-1.5 pt-1.5 shadow-float backdrop-blur-md">
            {mobileNav.map((n) => n.center ? (
              <NavLink key={n.to} to={n.to} end={n.end} aria-label={n.label} className="flex flex-1 flex-col items-center">
                {({ isActive }) => (<>
                  <span className={cn("relative -mt-7 flex h-16 w-16 items-center justify-center rounded-full bg-brand text-white shadow-float ring-4 ring-cream transition active:scale-95", isActive && "ring-brand-200")}>
                    <n.icon size={28} />
                    {!!n.badge && <span key={n.badge} className="anim-pop absolute -right-0.5 -top-0.5 flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-white px-1 text-xs font-extrabold leading-none text-brand shadow">{n.badge}</span>}
                  </span>
                  <span className={cn("mt-0.5 text-[11px] font-bold", isActive ? "text-brand" : "text-black/60")}>{n.label}</span>
                </>)}
              </NavLink>
            ) : (
              <NavLink key={n.to} to={n.to} end={n.end} aria-label={n.label} className="flex flex-1 flex-col items-center gap-0.5 py-0.5">
                {({ isActive }) => (<>
                  <span className={cn("flex h-11 w-11 items-center justify-center rounded-full transition", isActive ? "bg-brand text-white shadow-sm" : "text-black/60")}><n.icon size={22} strokeWidth={isActive ? 2.4 : 1.9} /></span>
                  <span className={cn("text-[11px] font-bold", isActive ? "text-brand" : "text-black/60")}>{n.label}</span>
                </>)}
              </NavLink>
            ))}
          </div>
        </nav>
      ) : (
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-black/[0.07] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_20px_rgb(35_26_20/0.06)] backdrop-blur-md md:hidden">
        {mobileNav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} aria-label={n.label} className={({ isActive }) =>
            cn("relative flex flex-1 flex-col items-center gap-0.5 pb-2 pt-2.5 text-[11px] font-semibold transition", customer && "min-h-[3.75rem] justify-center", isActive ? "text-brand" : "text-black/60")}>
            {({ isActive }) => (<>
              <span className={cn("absolute top-0 h-[3px] w-8 rounded-b-full bg-brand transition-opacity", isActive ? "opacity-100" : "opacity-0")} />
              <span className="relative"><n.icon size={customer ? 26 : 24} strokeWidth={isActive ? 2.4 : 1.8} className={cn(customer && isActive && "fill-brand/15")} />
                {!!n.badge && <span key={n.badge} className="anim-pop absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold leading-none text-white ring-2 ring-white">{n.badge}</span>}
              </span>
              {(!customer || isActive) && n.label}
            </>)}
          </NavLink>
        ))}
      </nav>
      )}
    </div>
  );
}
