import { useSyncExternalStore } from "react";

/** Chrome/Edge/Android fire `beforeinstallprompt` once; keep it so we can show our own Install button. */
interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: InstallEvent | null = null;
let installed = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function initPwa() {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as InstallEvent; emit(); });
  window.addEventListener("appinstalled", () => { deferred = null; installed = true; emit(); });

  if ("getInstalledRelatedApps" in navigator) {
    (navigator as Navigator & { getInstalledRelatedApps: () => Promise<unknown[]> })
      .getInstalledRelatedApps()
      .then((apps) => {
        if (Array.isArray(apps) && apps.length > 0) {
          installed = true;
          emit();
        }
      })
      .catch(() => {});
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    // tapping a notification asks the open app to go to that screen (without reloading)
    navigator.serviceWorker.addEventListener("message", (e) => {
      const url = e.data?.type === "navigate" ? e.data.url : null;
      if (typeof url === "string" && url.startsWith("/") && !url.startsWith("//")) {
        history.pushState({}, "", url);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
    });
  }
}

export function useInstall() {
  const canInstall = useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => deferred !== null);
  const isInstalled = useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => installed);
  return {
    canInstall,
    installed: isInstalled,
    install: async (): Promise<boolean> => {
      if (!deferred) return false;
      try {
        await deferred.prompt();
        const choice = await deferred.userChoice.catch(() => ({ outcome: "dismissed" }));
        return choice.outcome === "accepted";
      } catch {
        return false;
      } finally {
        deferred = null;
        emit();
      }
    },
  };
}
