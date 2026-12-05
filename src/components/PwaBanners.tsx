import { useEffect, useState } from "react";
import { BellRing, Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/ui/kit";
import { usePushState } from "@/components/AlertsCard";
import { enablePush, isIOS, isStandalone } from "@/lib/push";
import { useInstall } from "@/lib/pwa";
import { T } from "@/lib/strings";

const DAY = 86400000;
const dismissed = (k: string, days: number) => { try { return Date.now() - Number(localStorage.getItem(k) ?? 0) < days * DAY; } catch { return false; } };
const dismiss = (k: string) => { try { localStorage.setItem(k, String(Date.now())); } catch { /* private mode */ } };

function Banner({ icon, title, text, action, onClose }: { icon: React.ReactNode; title: string; text: string; action?: React.ReactNode; onClose: () => void }) {
  return (
    <div className="mb-4 flex items-start gap-3 rounded-xl border border-brand/30 bg-brand-50 p-3">
      <div className="mt-0.5 text-brand">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-semibold">{title}</p><p className="text-sm text-black/70">{text}</p>{action && <div className="mt-2">{action}</div>}</div>
      <button onClick={onClose} aria-label={T.pwa.dismiss} className="rounded-full p-1 text-black/60 hover:bg-black/5"><X size={18} /></button>
    </div>
  );
}

/** Shown at the top of every screen: first "install the app", then "turn on alerts". One at a time, easy to dismiss. */
export function PwaBanners() {
  const { canInstall, install } = useInstall();
  const { state, refresh } = usePushState();
  const { run, busy } = useAction();
  const [, force] = useState(0);
  const [standalone, setStandalone] = useState(true);
  useEffect(() => { setStandalone(isStandalone()); }, []);

  const showInstall = !standalone && !dismissed("kadiveetta.installDismissed", 7) && (canInstall || isIOS());
  if (showInstall) {
    return (
      <Banner icon={<Download size={22} />} title={T.pwa.installTitle} text={canInstall ? T.pwa.installText : T.pwa.iosInstallText}
        action={canInstall ? <Button size="sm" onClick={install}>{T.pwa.installButton}</Button> : undefined}
        onClose={() => { dismiss("kadiveetta.installDismissed"); force((n) => n + 1); }} />
    );
  }
  if (state === "off" && typeof Notification !== "undefined" && Notification.permission === "default" && !dismissed("kadiveetta.alertsDismissed", 3)) {
    return (
      <Banner icon={<BellRing size={22} />} title={T.push.bannerTitle} text={T.push.bannerText}
        action={<Button size="sm" disabled={busy} onClick={async () => { await run(enablePush, T.push.on); refresh(); }}>{T.push.turnOn}</Button>}
        onClose={() => { dismiss("kadiveetta.alertsDismissed"); force((n) => n + 1); }} />
    );
  }
  return null;
}
