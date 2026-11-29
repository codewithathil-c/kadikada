// Minimal service worker: installability + web push handler (push needs VAPID keys + Edge Function)
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  const d = e.data ? e.data.json() : { title: "Spice Route", body: "Order update" };
  e.waitUntil(self.registration.showNotification(d.title, { body: d.body, icon: "/icon.svg" }));
});
