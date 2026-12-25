// Service worker: lets the app open offline and makes it installable.
// Strategy: always try the network first (so updates show up right away),
// and fall back to the saved copy when offline.
// If you ever change file names, bump this version number.
const CACHE = "nice-club-v13-2";
const SHELL = [
  "./", "index.html", "styles.css", "app.js", "looks.js", "firebase-config.js",
  "backend-firebase.js", "functions/repeat.js", "backend-demo.js", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Only handle this site's own files. Firebase data goes straight to Firebase.
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("index.html")))
  );
});

// ── Notifications (sent by functions/notify.js) ──
self.addEventListener("push", (e) => {
  const { title, body, planId, view } = (e.data?.json() || {}).data || {};
  // What to open: an idea or event ("abc"), its comments ("comments:abc"), its photos ("album:abc"), a wall post ("wall:abc"),
  // or the owner's page for people ("people:abc").
  const target = planId && view ? `${view}:${planId}` : planId;
  // iPhones require every push to show something.
  e.waitUntil(self.registration.showNotification(title || "This Is Nice Social Club", {
    body: body || "Something's new. Tap to see it.",
    icon: "icons/icon-192.png", badge: "icons/icon-192.png",
    tag: target, renotify: !!target, data: { target }
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = e.notification.data?.target;
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (!open) return self.clients.openWindow(target ? `./?open=${encodeURIComponent(target)}` : "./");
    await open.focus();
    if (target) open.postMessage({ open: target });
  })());
});
