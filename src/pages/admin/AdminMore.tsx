import { Link } from "react-router-dom";
import { BarChart3, Bike, ChefHat, LogOut, MonitorSmartphone, PhoneCall, ScrollText, Settings } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { PageHead } from "@/components/ui/kit";
import { Card } from "@/components/ui/card";
import { T } from "@/lib/strings";

export default function AdminMore() {
  const { signOut } = useAuth();
  const links = [["/admin/new-order", T.nav.newOrder, PhoneCall], ["/admin/report", T.nav.report, BarChart3], ["/admin/makers", T.admin.makers, ChefHat], ["/admin/delivery", T.admin.deliveryBoys, Bike], ["/admin/settings", T.admin.settings, Settings], ["/admin/devices", "Devices", MonitorSmartphone], ["/admin/activity", T.admin.activity, ScrollText]] as const;
  return (
    <div className="space-y-3">
      <PageHead title={T.common.more} />
      {links.map(([to, label, Icon]) => <Link key={to} to={to}><Card className="mb-3 flex items-center gap-3 p-4 text-lg font-medium"><Icon className="text-brand" />{label}</Card></Link>)}
      <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl border border-black/10 bg-white p-4 text-lg font-medium"><LogOut className="text-black/60" />{T.common.signOut}</button>
    </div>
  );
}
