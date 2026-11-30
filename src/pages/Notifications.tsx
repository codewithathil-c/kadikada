import { useNavigate } from "react-router-dom";
import { useNotifications } from "@/lib/notifications";
import { fmtDateTime } from "@/lib/format";
import { Empty, PageHead } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AlertsCard } from "@/components/AlertsCard";
import { T } from "@/lib/strings";

export default function Notifications() {
  const { list, unread, markAllRead, markRead } = useNotifications();
  const nav = useNavigate();
  return (
    <div className="space-y-3">
      <PageHead title={T.notif.title}>{unread > 0 && <Button size="sm" variant="outline" onClick={markAllRead}>{T.notif.markAll}</Button>}</PageHead>
      <AlertsCard />
      {!list.length ? <Empty emoji="🔔" title={T.notif.emptyTitle} hint={T.notif.emptyHint} /> : list.map((n) => (
        <button key={n.id} className="block w-full text-left" onClick={() => { markRead(n.id); if (n.link) nav(n.link); }}>
          <Card className={`p-3 ${n.read ? "" : "border-brand bg-orange-50"}`}>
            <div className="flex items-start justify-between gap-2"><p className="font-semibold">{n.title}</p><span className="shrink-0 text-xs text-black/60">{fmtDateTime(n.created_at)}</span></div>
            {n.body && <p className="text-sm text-black/70">{n.body}</p>}
          </Card>
        </button>
      ))}
    </div>
  );
}
