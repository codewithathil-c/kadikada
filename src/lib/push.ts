import { supabase } from "./supabase";
import { T } from "./strings";

export const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
export type PushState = "unsupported" | "needs-install" | "not-configured" | "denied" | "off" | "on";

const FLAG = "kadiveetta.push"; // "off" = this device's user switched alerts off on purpose
const flag = {
  get: () => { try { return localStorage.getItem(FLAG); } catch { return null; } },
  set: (v: "on" | "off") => { try { localStorage.setItem(FLAG, v); } catch { /* private mode */ } },
};

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function keyBytes(b64url: string): Uint8Array {
  const b64 = (b64url + "=".repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}
const sameKey = (sub: PushSubscription, b64url: string) => {
  const k = sub.options?.applicationServerKey;
  if (!k) return true;
  const a = new Uint8Array(k), b = keyBytes(b64url);
  return a.length === b.length && a.every((v, i) => v === b[i]);
};

async function ready(): Promise<ServiceWorkerRegistration> {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error(T.push.errNotReady)), 10000)),
  ]);
}

export async function getPushState(): Promise<PushState> {
  if (!supported()) return isIOS() && !isStandalone() ? "needs-install" : "unsupported";
  if (!VAPID_PUBLIC_KEY) return "not-configured";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted" || flag.get() === "off") return "off";
  try { return (await (await ready()).pushManager.getSubscription()) ? "on" : "off"; } catch { return "off"; }
}

async function upload(sub: PushSubscription) {
  const j = sub.toJSON();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_ua: navigator.userAgent,
  });
  if (error) throw new Error(error.message);
}

/** Must be called from a tap/click (browsers refuse the permission prompt otherwise). */
export async function enablePush(): Promise<void> {
  if (!supported()) throw new Error(T.push.errUnsupported);
  if (!VAPID_PUBLIC_KEY) throw new Error(T.push.errNotConfigured);
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error(perm === "denied" ? T.push.errDenied : T.push.errDismissed);
  const reg = await ready();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, VAPID_PUBLIC_KEY)) { await sub.unsubscribe(); sub = null; }   // old subscription made with a different key
  if (!sub) {
    try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) as BufferSource }); }
    catch { throw new Error(T.push.errSubscribe); }   // e.g. private/incognito window, or the browser's push service is unreachable
  }
  await upload(sub);
  flag.set("on");
}

export async function disablePush(): Promise<void> {
  flag.set("off");
  const sub = await (await ready()).pushManager.getSubscription();
  if (!sub) return;
  await supabase.rpc("remove_push_subscription", { p_endpoint: sub.endpoint });
  await sub.unsubscribe();
}

/** After login: attach this phone's existing subscription to whoever is logged in now (silent, no prompt). */
export async function syncPush(): Promise<void> {
  try {
    if (!supported() || !VAPID_PUBLIC_KEY || Notification.permission !== "granted" || flag.get() === "off") return;
    const reg = await ready();
    let sub = await reg.pushManager.getSubscription();
    if (sub && !sameKey(sub, VAPID_PUBLIC_KEY)) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) as BufferSource });
    await upload(sub);
  } catch { /* best effort */ }
}

/** Before logging out: stop this phone receiving the previous user's alerts. */
export async function detachThisDevice(): Promise<void> {
  try {
    if (!supported()) return;
    const sub = await (await ready()).pushManager.getSubscription();
    if (sub) await supabase.rpc("remove_push_subscription", { p_endpoint: sub.endpoint });
  } catch { /* best effort */ }
}

export async function sendTestAlert(): Promise<void> {
  const { error } = await supabase.rpc("send_test_notification");
  if (error) throw new Error(error.message);
}
