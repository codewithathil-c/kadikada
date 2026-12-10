import { Component, lazy, Suspense, useState, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import { BarChart3, Bike, ChefHat, ClipboardList, Heart, Home, LayoutDashboard, MonitorSmartphone, MoreHorizontal, Package, PhoneCall, ReceiptText, ShoppingCart, User, Users, Settings, ScrollText, Wallet } from "lucide-react";
import { AuthProvider, homeFor, useAuth } from "@/lib/auth";
import { ShopProvider } from "@/lib/shop";
import { CartProvider, useCart } from "@/lib/cart";
import { NotificationsProvider } from "@/lib/notifications";
import { configured } from "@/lib/supabase";
import { useDevToolsDeterrence } from "@/lib/devtoolsDeterrence";
import { Loading, ToastProvider } from "@/components/ui/kit";
import { PwaBanners } from "@/components/PwaBanners";
import { Layout, type NavItem } from "@/components/Layout";
import { T } from "@/lib/strings";
import Setup from "@/pages/Setup";
import Login from "@/pages/Login";
import Onboarding, { profileComplete } from "@/pages/Onboarding";
import ResetPassword from "@/pages/ResetPassword";
import NotFound from "@/pages/NotFound";
import { Button } from "@/components/ui/button";
import Notifications from "@/pages/Notifications";
import Menu from "@/pages/customer/Menu";
import Favourites from "@/pages/customer/Favourites";
import Cart from "@/pages/customer/Cart";
import Orders from "@/pages/customer/Orders";
import Profile from "@/pages/customer/Profile";
const OrderDetail = lazy(() => import("@/pages/customer/OrderDetail"));
const ItemDetail = lazy(() => import("@/pages/customer/ItemDetail"));
const Track = lazy(() => import("@/pages/customer/Track"));
const MakerItems = lazy(() => import("@/pages/maker/MakerItems"));
const MakerEarnings = lazy(() => import("@/pages/maker/MakerEarnings"));
const MakerProfile = lazy(() => import("@/pages/maker/MakerProfile"));
const DeliveryRun = lazy(() => import("@/pages/delivery/DeliveryRun"));
const DeliverySummary = lazy(() => import("@/pages/delivery/DeliverySummary"));
const DeliveryAccount = lazy(() => import("@/pages/delivery/DeliveryAccount"));
const Dashboard = lazy(() => import("@/pages/admin/Dashboard"));
const AdminOrders = lazy(() => import("@/pages/admin/AdminOrders"));
const AdminOrderDetail = lazy(() => import("@/pages/admin/AdminOrderDetail"));
const AdminItems = lazy(() => import("@/pages/admin/AdminItems"));
const AdminUsers = lazy(() => import("@/pages/admin/AdminUsers"));
const AdminMakers = lazy(() => import("@/pages/admin/AdminMakers"));
const AdminDelivery = lazy(() => import("@/pages/admin/AdminDelivery"));
const AdminSettings = lazy(() => import("@/pages/admin/AdminSettings"));
const AdminActivity = lazy(() => import("@/pages/admin/AdminActivity"));
const AdminMore = lazy(() => import("@/pages/admin/AdminMore"));
const AdminNewOrder = lazy(() => import("@/pages/admin/AdminNewOrder"));
const AdminReport = lazy(() => import("@/pages/admin/AdminReport"));
const AdminDevices = lazy(() => import("@/pages/admin/AdminDevices"));

const makerNav: NavItem[] = [
  { to: "/maker/items", label: T.nav.myItems, icon: Package },
  { to: "/maker/earnings", label: "Items sold", icon: BarChart3 },
  { to: "/maker/profile", label: "Profile", icon: User },
];
const deliveryNav: NavItem[] = [
  { to: "/delivery", label: T.nav.deliveries, icon: Bike, end: true },
  { to: "/delivery/summary", label: "Summary", icon: BarChart3 },
  { to: "/delivery/account", label: "Account", icon: User },
];
const adminNav: NavItem[] = [
  { to: "/admin", label: T.nav.dashboard, icon: LayoutDashboard, end: true },
  { to: "/admin/orders", label: T.nav.orders, icon: ClipboardList },
  { to: "/admin/items", label: T.nav.items, icon: Package },
  { to: "/admin/users", label: T.nav.users, icon: Users },
  { to: "/admin/more", label: T.nav.more, icon: MoreHorizontal, desktop: false },
  { to: "/admin/new-order", label: T.nav.newOrder, icon: PhoneCall, mobile: false },
  { to: "/admin/report", label: T.nav.report, icon: BarChart3, mobile: false },
  { to: "/admin/makers", label: T.admin.makers, icon: ChefHat, mobile: false },
  { to: "/admin/delivery", label: T.admin.deliveryBoys, icon: Bike, mobile: false },
  { to: "/admin/settings", label: T.admin.settings, icon: Settings, mobile: false },
  { to: "/admin/devices", label: "Devices", icon: MonitorSmartphone, mobile: false },
  { to: "/admin/activity", label: T.admin.activity, icon: ScrollText, mobile: false },
];

function CustomerRoutes({ guest }: { guest?: boolean }) {
  const { count } = useCart();
  const nav: NavItem[] = [
    { to: "/", label: T.nav.home, icon: Home, end: true },
    { to: "/orders", label: T.nav.orders, icon: ReceiptText },
    { to: "/cart", label: T.nav.cart, icon: ShoppingCart, badge: count, center: true },
    { to: "/favourites", label: T.nav.saved, icon: Heart },
    { to: "/profile", label: T.nav.profile, icon: User },
  ];
  return (
    <Routes>
      <Route element={<Layout nav={nav} variant="customer" hideHeaderOn={["/"]} />}>
        <Route path="/" element={<Menu />} />
        <Route path="/item/:id" element={<ItemDetail />} />
        <Route path="/favourites" element={<Favourites />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/track/:token" element={<Track />} />
        <Route path="/profile" element={<Profile />} />
        {!guest && <Route path="/orders/:id" element={<OrderDetail />} />}
        {!guest && <Route path="/notifications" element={<Notifications />} />}
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFound home="/" showCustomerLinks />} />
      </Route>
    </Routes>
  );
}

function AppRoutes() {
  const { session, profile, role, loading, loadError, recovery, refresh, signOut } = useAuth();
  const [guestBrowse, setGuestBrowse] = useState(() => {
    try { return sessionStorage.getItem("kadiveetta.guestBrowse") === "1"; } catch { return false; }
  });
  if (loading) return <Loading />;
  if (!session) {
    const enterGuest = () => {
      try { sessionStorage.setItem("kadiveetta.guestBrowse", "1"); } catch { /* private mode */ }
      setGuestBrowse(true);
    };
    if (guestBrowse) {
      return (
        <Routes>
          <Route path="/login" element={<Login onGuest={enterGuest} />} />
          <Route path="*" element={<CustomerRoutes guest />} />
        </Routes>
      );
    }
    return (
      <Routes>
        <Route path="/" element={<Login onGuest={enterGuest} />} />
        <Route path="/login" element={<Login onGuest={enterGuest} />} />
        <Route path="/track/:token" element={<Track />} />
        {["/profile", "/orders", "/orders/*", "/cart", "/favourites", "/notifications", "/admin", "/admin/*", "/maker", "/maker/*", "/delivery", "/delivery/*"].map((p) => (
          <Route key={p} path={p} element={<Navigate to="/login" replace />} />
        ))}
        <Route path="*" element={<NotFound home="/" standalone />} />
      </Routes>
    );
  }
  if (recovery) return <ResetPassword />;
  if (loadError || !profile) return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6 text-center">
      <div className="text-5xl">🛠️</div>
      <h1 className="text-xl font-bold">{T.auth.setupTitle}</h1>
      <p className="text-black/70">{loadError?.includes("permission denied") ? T.auth.setupGrants : T.auth.setupHint}</p>
      {loadError && <p className="break-words rounded-lg bg-black/5 p-3 text-left text-xs text-black/60">{loadError}</p>}
      <Button onClick={refresh}>{T.auth.tryAgain}</Button>
      <Button variant="outline" onClick={signOut}>{T.common.signOut}</Button>
    </div>
  );
  if (!profileComplete(profile)) return <Onboarding />;
  // Each role only has its own routes mounted, so other panels are unreachable (the database enforces it too).
  if (role === "admin") return (
    <Routes><Route element={<Layout nav={adminNav} />}>
      <Route path="/admin" element={<Dashboard />} />
      <Route path="/admin/orders" element={<AdminOrders />} />
      <Route path="/admin/orders/:id" element={<AdminOrderDetail />} />
      <Route path="/admin/items" element={<AdminItems />} />
      <Route path="/admin/users" element={<AdminUsers />} />
      <Route path="/admin/makers" element={<AdminMakers />} />
      <Route path="/admin/delivery" element={<AdminDelivery />} />
      <Route path="/admin/settings" element={<AdminSettings />} />
      <Route path="/admin/devices" element={<AdminDevices />} />
      <Route path="/admin/activity" element={<AdminActivity />} />
      <Route path="/admin/more" element={<AdminMore />} />
      <Route path="/admin/new-order" element={<AdminNewOrder />} />
      <Route path="/admin/report" element={<AdminReport />} />
      <Route path="/notifications" element={<Notifications />} />
      <Route path="/" element={<Navigate to="/admin" replace />} />
      <Route path="/login" element={<Navigate to="/admin" replace />} />
      <Route path="*" element={<NotFound home="/admin" />} />
    </Route></Routes>
  );
  if (role === "maker") return (
    <Routes><Route element={<Layout nav={makerNav} />}>
      <Route path="/maker/items" element={<MakerItems />} />
      <Route path="/maker/earnings" element={<MakerEarnings />} />
      <Route path="/maker/profile" element={<MakerProfile />} />
      <Route path="/notifications" element={<Notifications />} />
      <Route path="/" element={<Navigate to={homeFor(role)} replace />} />
      <Route path="/login" element={<Navigate to={homeFor(role)} replace />} />
      <Route path="*" element={<NotFound home={homeFor(role)} />} />
    </Route></Routes>
  );
  if (role === "delivery") return (
    <Routes><Route element={<Layout nav={deliveryNav} variant="delivery" />}>
      <Route path="/delivery" element={<DeliveryRun />} />
      <Route path="/delivery/summary" element={<DeliverySummary />} />
      <Route path="/delivery/account" element={<DeliveryAccount />} />
      <Route path="/notifications" element={<Notifications />} />
      <Route path="/" element={<Navigate to={homeFor(role)} replace />} />
      <Route path="/login" element={<Navigate to={homeFor(role)} replace />} />
      <Route path="*" element={<NotFound home={homeFor(role)} />} />
    </Route></Routes>
  );
  return <CustomerRoutes />;
}

class RouteErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(err: Error) {
    const msg = err?.message ?? "";
    const isChunkError = /dynamically imported module|loading chunk|failed to fetch/i.test(msg);
    if (isChunkError && !sessionStorage.getItem("kadiveetta.reloaded")) {
      sessionStorage.setItem("kadiveetta.reloaded", "1");
      window.location.reload();
    }
  }
  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="text-4xl">🔄</div>
        <h1 className="text-xl font-bold">New update available</h1>
        <p className="text-sm text-black/65">Tap reload to open the latest version of {T.app.name}.</p>
        <Button onClick={() => window.location.reload()}>Reload</Button>
      </div>
    );
  }
}

export default function App() {
  useDevToolsDeterrence();
  if (!configured) return <Setup />;
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <ShopProvider>
            <CartProvider>
              <NotificationsProvider>
                <RouteErrorBoundary>
                  <Suspense fallback={<Loading />}><AppRoutes /></Suspense>
                </RouteErrorBoundary>
                <PwaBanners />
                <Analytics />
              </NotificationsProvider>
            </CartProvider>
          </ShopProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
