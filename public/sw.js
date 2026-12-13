/* kadiveetta service worker: offline fallback, asset caching, web push.
   Bump VERSION when this file's caching logic changes. API calls (Supabase) and map tiles are never cached. */
const VERSION = "v4";
const CACHE = `kadiveetta-${VERSION}`;
const PRECACHE = [
  "/offline.html",
  "/icon-192.png",
  "/icon.svg",
  "/avatars/empty-menu.webp",
  "/avatars/empty-cart.webp",
  "/avatars/empty-orders.webp",
  "/avatars/empty-saved.webp",
  "/avatars/empty-notifications.webp",
  "/avatars/empty-address.webp",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("kadiveetta-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;   // never touch Supabase / OpenStreetMap

  if (req.mode === "navigate") {                                              // pages: always fresh, offline page as fallback
    e.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
    return;
  }

  if (url.pathname.startsWith("/avatars/")) {                                 // empty-state illustrations: cache-first
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })),
    );
  }
});

/* ---------- web push ---------- */
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : "" }; }
  const title = d.title || "لُقْمَة";
  e.waitUntil((async () => {
    // If the app is open and visible the in-app alert already shows it: don't double up.
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (wins.some((c) => c.visibilityState === "visible")) return;
    await self.registration.showNotification(title, {
      body: d.body || "",
      icon: "/icon-192.png",
      badge: "/badge-96.png",
      tag: d.tag || undefined,          // same tag = newer alert replaces the older one
      renotify: !!d.tag,
      data: { url: d.url || "/" },
      vibrate: [200, 100, 200],
    });
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin);
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = wins.find((c) => new URL(c.url).origin === url.origin);
    if (open) {
      try { await open.focus(); } catch { /* some browsers refuse to focus: still send the user to the right screen */ }
      open.postMessage({ type: "navigate", url: url.pathname + url.search });
    } else {
      await self.clients.openWindow(url.href);
    }
  })());
});

// The browser rotated the push subscription: grab a new one so the app can upload it next time it opens.
self.addEventListener("pushsubscriptionchange", (e) => {
  const old = e.oldSubscription;
  if (!old || !old.options || !old.options.applicationServerKey) return;
  e.waitUntil(self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: old.options.applicationServerKey }).catch(() => {}));
});
