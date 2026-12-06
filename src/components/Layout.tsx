import { NavLink, Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Bell, Bike, ChevronLeft, LogOut, MapPin, type LucideIcon } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useNotifications } from "@/lib/notifications";
import { supabase } from "@/lib/supabase";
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

export const Logo = ({ className, light }: { className?: string; light?: boolean }) => (
  <span className={cn("flex items-center gap-2", className)}>
    <img src="/logo.png" alt="" className="h-9 w-9 rounded-xl bg-white object-contain p-0.5 shadow-sm" />
    <span className={cn("text-xl font-extrabold tracking-tight", light ? "text-white" : "text-brand")}>{T.app.name}</span>
  </span>
);

export function Layout({ nav, variant = "staff", hideHeaderOn = [] }: { nav: NavItem[]; variant?: "staff" | "customer" | "delivery"; hideHeaderOn?: string[] }) {
  const { profile, session, refresh, signOut } = useAuth();
  const { unread } = useNotifications();
  const { pathname } = useLocation();
  const goBack = useNavigate();
  const mobileNav = nav.filter((n) => n.mobile !== false);
  const customer = variant === "customer";
  const delivery = variant === "delivery";
  const hideHeader = hideHeaderOn.includes(pathname);
  const showBack = /^\/(orders|track|admin\/orders)\/[^/]+$/.test(pathname) || pathname === "/notifications";
  const toggleDuty = async () => {
    if (!session) return;
    const { error } = await supabase.from("profiles").update({ on_duty: !profile?.on_duty }).eq("id", session.user.id);
    if (!error) await refresh();
  };
  return (
    <div className={cn("min-h-dvh", !customer && "md:flex")}>
      {!customer && (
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
          {!session ? (
            <Link to="/login" className="rounded-xl bg-brand px-3 py-2.5 text-center text-sm font-bold text-white">{T.auth.tabLogin}</Link>
          ) : (
            <div className="flex items-center gap-3 border-t border-black/[0.07] pt-3">
              <Avatar name={profile?.name} className="h-9 w-9 text-sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{profile?.name}</p>
                <button onClick={signOut} className="flex items-center gap-1 text-xs text-black/60 hover:text-black"><LogOut size={12} />{T.common.signOut}</button>
              </div>
            </div>
          )}
        </aside>
      )}

      <div className={cn("min-w-0 flex-1", customer ? "flex min-h-dvh flex-col pb-24 md:pb-0" : "pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-12")}>
        {!hideHeader && (customer ? (
          <CustomerWaveHeader nav={nav} showBack={showBack} onBack={() => goBack(-1)} unread={unread} signedIn={!!session} />
        ) : (
        <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-white/95 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 md:px-8">
            {showBack ? (
              <button onClick={() => goBack(-1)} aria-label={T.common.back} className="-ml-1 flex h-10 items-center gap-1 rounded-full pl-1 pr-3 text-[15px] font-semibold hover:bg-black/5"><ChevronLeft size={22} />{T.common.back}</button>
            ) : delivery ? (
              <Link to="/delivery" className="flex items-center gap-2">
                <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-base text-white shadow-sm">🛵</span>
                <span className="text-lg font-extrabold tracking-tight text-brand">{T.app.name} <span className="text-ink">Rider</span></span>
              </Link>
            ) : (
              <Link to="/"><Logo /></Link>
            )}
            <div className="flex items-center gap-2">
              {delivery && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={!!profile?.on_duty}
                  onClick={toggleDuty}
                  className={cn(
                    "flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold transition",
                    profile?.on_duty ? "border-green-200 bg-green-50 text-green-700" : "border-black/10 bg-black/[0.04] text-black/60",
                  )}
                >
                  <span className={cn("h-2 w-2 rounded-full", profile?.on_duty ? "bg-green-600" : "bg-black/35")} />
                  <span>{profile?.on_duty ? "Online" : "Offline"}</span>
                  <span className={cn("relative inline-flex h-5 w-9 items-center rounded-full transition-colors", profile?.on_duty ? "bg-green-600" : "bg-black/20")}>
                    <span className={cn("h-4 w-4 rounded-full bg-white shadow transition-transform", profile?.on_duty ? "translate-x-4" : "translate-x-0.5")} />
                  </span>
                </button>
              )}
              <BellLink />
            </div>
          </div>
        </header>
        ))}
        <main className={cn("mx-auto w-full flex-1 px-4 pb-4 pt-4 md:px-8", customer ? "max-w-6xl md:pb-12" : "max-w-5xl")}>
          {profile?.blocked && <div className="mb-4 rounded-2xl bg-red-50 p-3 text-sm text-red-900">{T.cart.blocked}</div>}
          <PwaBanners />
          <Outlet />
        </main>
        {customer && <DesktopFooter signedIn={!!session} />}
      </div>

      {customer ? (
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 bg-white/95 shadow-[0_-4px_20px_rgb(0_0_0/0.06)] backdrop-blur md:hidden">
          <div className="grid grid-cols-5 px-2 py-2">
            {mobileNav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} aria-label={n.label} className={({ isActive }) =>
                cn("group relative flex flex-col items-center gap-0.5 py-1 text-xs font-medium transition-colors", isActive ? "text-brand" : "text-ink/75")}>
                {({ isActive }) => (<>
                  <span className="relative">
                    <n.icon className={cn("h-6 w-6 transition-transform", isActive && "-translate-y-0.5")} strokeWidth={isActive ? 2.4 : 1.8} />
                    {!!n.badge && <span key={n.badge} className="animate-pop absolute -right-2 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">{n.badge}</span>}
                  </span>
                  {n.label}
                  <span className={cn("absolute -bottom-1 h-0.5 w-12 rounded-full bg-brand transition-transform duration-300", isActive ? "scale-x-100" : "scale-x-0")} />
                </>)}
              </NavLink>
            ))}
          </div>
        </nav>
      ) : (
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-black/[0.07] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_20px_rgb(35_26_20/0.06)] backdrop-blur-md md:hidden">
        {mobileNav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} aria-label={n.label} className={({ isActive }) =>
            cn("relative flex flex-1 flex-col items-center gap-1 pb-2 pt-2 text-[11px] font-semibold transition", isActive ? "text-brand" : "text-black/60")}>
            {({ isActive }) => (<>
              {!delivery && <span className={cn("absolute top-0 h-[3px] w-8 rounded-b-full bg-brand transition-opacity", isActive ? "opacity-100" : "opacity-0")} />}
              <span className={cn("relative flex items-center justify-center transition-colors", delivery && "rounded-full px-5 py-1", delivery && isActive && "bg-brand-50 text-brand")}>
                <n.icon size={22} strokeWidth={isActive ? 2.4 : 1.8} />
                {!!n.badge && <span key={n.badge} className="anim-pop absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold leading-none text-white ring-2 ring-white">{n.badge}</span>}
              </span>
              {n.label}
            </>)}
          </NavLink>
        ))}
      </nav>
      )}
    </div>
  );
}

function CustomerWaveHeader({
  nav,
  showBack,
  onBack,
  unread,
  signedIn,
}: {
  nav: NavItem[];
  showBack: boolean;
  onBack: () => void;
  unread: number;
  signedIn: boolean;
}) {
  const desktopLinks = [
    { to: "/", label: T.nav.home, end: true },
    { to: "/orders", label: T.nav.orders },
    { to: "/favourites", label: T.nav.saved },
    { to: "/cart", label: T.nav.cart },
    { to: "/profile", label: T.nav.profile },
  ];

  return (
    <header className="relative overflow-hidden bg-gradient-to-br from-[#FF6D1F] via-[#FF5412] to-[#E03D18] pb-8 text-white md:pb-10">
      {/* Layered organic wave highlights */}
      <svg aria-hidden viewBox="0 0 1440 220" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full opacity-25">
        <path d="M0,40 C280,140 540,-20 880,75 C1120,140 1300,60 1440,20 L1440,0 L0,0 Z" fill="#FFB347" />
        <path d="M0,135 C340,65 720,185 1100,90 C1280,45 1375,85 1440,105 L1440,220 L0,220 Z" fill="#9E2208" />
      </svg>

      <div className="relative mx-auto max-w-6xl px-5 pt-4 md:px-8 md:pt-6">
        <nav className="mb-4 hidden items-center justify-between md:flex" aria-label="Primary">
          {showBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label={T.common.back}
              className="-ml-2 flex h-10 items-center gap-1 rounded-full pl-2 pr-3.5 text-[15px] font-semibold text-white transition hover:bg-white/15"
            >
              <ChevronLeft size={22} />
              {T.common.back}
            </button>
          ) : (
            <Link to="/" className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
              <img src="/logo.png" alt="" className="h-9 w-9 rounded-full bg-white object-contain p-0.5 shadow-xs" />
              <span>{T.app.name}</span>
            </Link>
          )}
          <div className="flex items-center gap-7">
            {desktopLinks.map((t) => {
              const badge = nav.find((n) => n.to === t.to)?.badge;
              return (
                <NavLink
                  key={t.to}
                  to={t.to}
                  end={t.end}
                  className={({ isActive }) =>
                    cn(
                      "relative pb-1 text-sm font-medium transition-opacity after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:rounded-full after:bg-current after:transition-transform",
                      isActive ? "opacity-100 after:scale-x-100" : "opacity-80 hover:opacity-100 after:scale-x-0",
                    )
                  }
                >
                  {t.label}
                  {!!badge && <span className="ml-1.5 rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold text-brand">{badge}</span>}
                </NavLink>
              );
            })}
            <Link
              to={signedIn ? "/notifications" : "/login"}
              aria-label={unread ? `${T.notif.title} (${unread})` : T.notif.title}
              className="relative grid h-10 w-10 place-items-center rounded-full bg-white/15 transition hover:bg-white/25"
            >
              <Bell size={19} />
              {unread > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-white px-1 text-[10px] font-bold text-brand">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
          </div>
        </nav>

        <div className="flex items-center justify-between md:hidden">
          {showBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label={T.common.back}
              className="-ml-2 flex h-10 items-center gap-1 rounded-full pl-2 pr-3.5 text-[15px] font-semibold text-white transition hover:bg-white/15"
            >
              <ChevronLeft size={22} />
              {T.common.back}
            </button>
          ) : (
            <Link to="/" className="flex items-center gap-2.5">
              <img src="/logo.png" alt="" className="h-9 w-9 rounded-full bg-white object-contain p-0.5 shadow-xs" />
              <span className="text-xl font-extrabold tracking-tight">{T.app.name}</span>
            </Link>
          )}
          <Link
            to={signedIn ? "/notifications" : "/login"}
            aria-label={unread ? `${T.notif.title} (${unread})` : T.notif.title}
            className="relative grid h-10 w-10 place-items-center rounded-full hover:bg-white/15"
          >
            <Bell size={21} />
            {unread > 0 && (
              <span className="animate-pop absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-white px-1 text-[10px] font-bold text-brand">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* Smooth wave transition into the white page body */}
      <svg aria-hidden viewBox="0 0 1440 44" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 -bottom-px h-6 w-full text-cream">
        <path d="M0,18 C360,46 1080,-6 1440,24 L1440,44 L0,44 Z" fill="currentColor" />
      </svg>
    </header>
  );
}

function DesktopFooter({ signedIn }: { signedIn: boolean }) {
  return (
    <footer className="hidden border-t border-black/[0.06] bg-[#F7F8FA] md:block">
      <div className="mx-auto max-w-6xl px-8 py-12">
        <div className="grid grid-cols-[1.5fr_1fr_1fr] gap-10">
          <div className="space-y-3">
            <Link to="/" aria-label={T.app.name} className="inline-flex items-center">
              <img src="/logo.png" alt={T.app.name} className="h-12 w-12 rounded-xl bg-white object-contain p-0.5 shadow-xs" />
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-black/60">{T.app.tagline}. Freshly prepared by home kitchens around you.</p>
            <p className="inline-flex items-center gap-1.5 text-sm text-black/60">
              <MapPin size={15} className="text-brand" />
              Kerala, India
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-extrabold text-ink">Your next bite</h3>
            <ul className="space-y-2.5 text-sm text-black/65">
              <li><Link to="/" className="transition hover:text-brand">Explore snacks</Link></li>
              <li><Link to="/favourites" className="transition hover:text-brand">Your favourites</Link></li>
              <li><Link to="/cart" className="transition hover:text-brand">Your cart</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-extrabold text-ink">With {T.app.name}</h3>
            <ul className="space-y-2.5 text-sm text-black/65">
              <li><Link to={signedIn ? "/profile" : "/login"} className="transition hover:text-brand">My account</Link></li>
              <li><Link to="/orders" className="transition hover:text-brand">My orders</Link></li>
              <li>
                <Link to={signedIn ? "/profile" : "/login"} className="inline-flex items-center gap-1.5 transition hover:text-brand">
                  <Bike size={15} />
                  <span>Delivery partners</span>
                  <ArrowRight size={13} />
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-black/[0.07] pt-6 text-xs text-black/50">
          <p>© {new Date().getFullYear()} {T.app.name}. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
