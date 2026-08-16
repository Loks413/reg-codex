/* Service worker — makes the Codex installable and usable offline.
 *
 * Strategy:
 *   - App shell (index.html, icons, manifest): cache-first, precached on install.
 *   - data.json: stale-while-revalidate — instant from cache, refreshed in the
 *     background when online, so the "checked <date>" stamp updates on next visit.
 *   - Navigations: network-first, falling back to cached index.html when offline.
 *   - Google Fonts: runtime cache-first (cached on first online visit).
 *
 * Bump CACHE when the app shell changes to retire the old cache.
 */
const CACHE = "reg-codex-v1";
const SHELL = [
  "./",
  "./index.html",
  "./data.json",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/favicon.svg",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function staleWhileRevalidate(request) {
  return caches.open(CACHE).then((cache) =>
    cache.match(request).then((cached) => {
      const network = fetch(request)
        .then((res) => { if (res && res.ok) cache.put(request, res.clone()); return res; })
        .catch(() => cached);
      return cached || network;
    })
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // data.json — always try to freshen, but serve cache instantly / offline
  if (url.origin === self.location.origin && url.pathname.endsWith("data.json")) {
    event.respondWith(staleWhileRevalidate(req));
    return;
  }

  // Navigations — network-first, fall back to cached shell offline
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(() => caches.match("./index.html"))
    );
    return;
  }

  // Google Fonts — cache-first at runtime
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(staleWhileRevalidate(req));
    return;
  }

  // Same-origin static assets — cache-first
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => {
        if (res && res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
        return res;
      }))
    );
  }
});
