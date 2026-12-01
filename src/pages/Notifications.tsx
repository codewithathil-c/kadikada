import { useNavigate } from "react-router-dom";
import { CheckCheck } from "lucide-react";
import { useNotifications } from "@/lib/notifications";
import { istDate, timeAgo } from "@/lib/format";
import { Empty, PageHead } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { AlertsCard } from "@/components/AlertsCard";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Notif } from "@/lib/types";

const icon = (k: string): [string, string] =>
  k === "cooking_list" ? ["📋", "bg-orange-100"] : k === "cutoff" ? ["⏰", "bg-amber-100"] : k === "order_not_delivered" ? ["📵", "bg-red-100"]
  : k === "order_confirmed" ? ["✅", "bg-blue-100"] : k === "order_cooking" ? ["👩‍🍳", "bg-orange-100"] : k === "order_out_for_delivery" ? ["🛵", "bg-indigo-100"]
  : k === "new_order" ? ["🛎️", "bg-amber-100"] : k === "order_ready" ? ["🛍️", "bg-green-100"] : k === "order_assigned" ? ["🛵", "bg-indigo-100"]
  : k === "order_cancelled" || k === "order_rejected" || k === "item_rejected" ? ["✖️", "bg-red-100"] : k === "order_accepted" || k === "item_approved" ? ["✅", "bg-blue-100"]
  : k === "order_delivered" ? ["🎉", "bg-green-100"] : k === "order_preparing" ? ["👩‍🍳", "bg-orange-100"] : k === "order_picked_up" ? ["🛵", "bg-indigo-100"]
  : k === "item_pending" ? ["🥘", "bg-yellow-100"] : k === "test" ? ["🔔", "bg-brand-100"] : ["🔔", "bg-slate-100"];

export default function Notifications() {
  const { list, unread, markAllRead, markRead } = useNotifications();
  const nav = useNavigate();
  const today = istDate();
  const isToday = (n: Notif) => istDate(new Date(n.created_at)) === today;
  const groups = [{ title: T.common.today, items: list.filter(isToday) }, { title: T.notif.earlier, items: list.filter((n) => !isToday(n)) }].filter((g) => g.items.length);
  return (
    <div className="space-y-4">
      <PageHead title={T.notif.title}>{unread > 0 && <Button size="sm" variant="soft" onClick={markAllRead}><CheckCheck size={16} />{T.notif.markAll}</Button>}</PageHead>
      <AlertsCard />
      {!list.length ? <Empty emoji="🔔" title={T.notif.emptyTitle} hint={T.notif.emptyHint} /> : groups.map((g) => (
        <section key={g.title} className="space-y-2">
          <h2 className="px-1 text-xs font-extrabold uppercase tracking-wide text-muted">{g.title}</h2>
          {g.items.map((n) => {
            const [ic, bg] = icon(n.kind);
            return (
              <button key={n.id} className="block w-full text-left" onClick={() => { markRead(n.id); if (n.link) nav(n.link); }}>
                <div className={cn("flex gap-3 rounded-2xl border p-3.5 shadow-card transition active:scale-[0.99]", n.read ? "border-black/[0.06] bg-white" : "border-brand/30 bg-brand-50/70")}>
                  <span aria-hidden className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg", bg)}>{ic}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2"><p className={cn("leading-snug", n.read ? "font-semibold" : "font-extrabold")}>{n.title}</p><span className="shrink-0 text-xs text-muted">{timeAgo(n.created_at)}</span></div>
                    {n.body && <p className="text-sm text-muted">{n.body}</p>}
                  </div>
                  {!n.read && <span aria-label="Unread" className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-brand" />}
                </div>
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}
