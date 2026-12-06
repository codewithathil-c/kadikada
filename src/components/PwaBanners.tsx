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

function Banner({ icon, title, text, action, onClose, className }: { icon: React.ReactNode; title: string; text: string; action?: React.ReactNode; onClose: () => void; className?: string }) {
  return (
    <div className={className ?? "mb-4 flex items-start gap-3 rounded-xl border border-brand/30 bg-brand-50 p-3"}>
      <div className="mt-0.5 text-brand">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-semibold">{title}</p><p className="text-sm text-black/70">{text}</p>{action && <div className="mt-2">{action}</div>}</div>
      <button type="button" onClick={onClose} aria-label={T.pwa.dismiss} className="rounded-full p-1 text-black/60 hover:bg-black/5"><X size={18} /></button>
    </div>
  );
}

/** Shown at the top of every screen: first "install the app" (for 10s on every reload), then "turn on alerts". */
export function PwaBanners() {
  const { canInstall, installed, install } = useInstall();
  const { state, refresh } = usePushState();
  const { run, busy } = useAction();
  const [, force] = useState(0);
  const [standalone, setStandalone] = useState(true);
  const [installVisible, setInstallVisible] = useState(true);
  const [showSteps, setShowSteps] = useState(false);

  useEffect(() => {
    const isApp = isStandalone();
    setStandalone(isApp);
    if (isApp || showSteps) return;
    const t = setTimeout(() => setInstallVisible(false), 10000);
    return () => clearTimeout(t);
  }, [showSteps]);

  if (!standalone && !installed && installVisible) {
    const ios = isIOS();
    const desktop = !ios && !/android/i.test(navigator.userAgent);
    const text = canInstall
      ? T.pwa.installText
      : ios
        ? T.pwa.iosInstallText
        : "Add لُقْمَة to your home screen for one-tap ordering.";

    const onInstallClick = async () => {
      if (canInstall) {
        const accepted = await install();
        if (accepted) {
          setInstallVisible(false);
          return;
        }
      }
      setShowSteps((s) => !s);
    };

    return (
      <Banner
        className="fixed inset-x-4 bottom-[5.25rem] z-50 flex items-start gap-3 rounded-2xl border border-brand/30 bg-white p-3.5 shadow-xl md:bottom-6 md:left-auto md:right-6 md:w-[26rem]"
        icon={<Download size={22} />}
        title={T.pwa.installTitle}
        text={text}
        action={
          <div className="space-y-2">
            <Button size="sm" onClick={onInstallClick}>{T.pwa.installButton}</Button>
            {(ios || showSteps) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-black/70">
                {ios ? (
                  <>
                    <span className="rounded-md bg-black/[0.05] px-2 py-0.5">1. Tap Share (□↑) in browser bar</span>
                    <span>→</span>
                    <span className="rounded-md bg-black/[0.05] px-2 py-0.5">2. + Add to Home Screen</span>
                    <span>→</span>
                    <span className="rounded-md bg-black/[0.05] px-2 py-0.5">3. Tap Add</span>
                  </>
                ) : (
                  <p className="rounded-xl bg-black/[0.04] p-2.5 text-xs text-black/75">
                    {desktop
                      ? "Click the Install icon (⊕) in your browser's address bar, or open ⋮ Menu → Cast, save, and share → Install لُقْمَة."
                      : "Open your browser menu (⋮) and tap “Install app” or “Add to Home screen”."}
                  </p>
                )}
              </div>
            )}
          </div>
        }
        onClose={() => setInstallVisible(false)}
      />
    );
  }
  if (state === "off" && typeof Notification !== "undefined" && Notification.permission === "default" && !dismissed("kadiveetta.alertsDismissed", 3)) {
    return (
      <Banner
        className="fixed inset-x-4 bottom-[5.25rem] z-40 flex items-start gap-3 rounded-2xl border border-brand/30 bg-brand-50 p-3.5 shadow-lg md:bottom-6 md:left-auto md:right-6 md:w-[26rem]"
        icon={<BellRing size={22} />}
        title={T.push.bannerTitle}
        text={T.push.bannerText}
        action={<Button size="sm" disabled={busy} onClick={async () => { await run(enablePush, T.push.on); refresh(); }}>{T.push.turnOn}</Button>}
        onClose={() => { dismiss("kadiveetta.alertsDismissed"); force((n) => n + 1); }}
      />
    );
  }
  return null;
}
