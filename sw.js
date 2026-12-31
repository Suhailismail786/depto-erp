/* DEPTO ERP service worker — static shell cache only.
   Supabase API/auth requests always go to the network (fresh data). */
const CACHE = "depto-erp-v44";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./logo-black.png",
  "./logo-erp.png",
  "./logo-erp-white.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png",
  "./favicon-64.png"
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

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Never cache API/auth/data requests — always fresh from Supabase.
  if (event.request.method !== "GET" || url.hostname.endsWith("supabase.co")) return;

  // Page navigations: cache first (instant reopen, no white
  // screen waiting on network), refresh cache in background.
  if (event.request.mode === "navigate") {
    event.respondWith(
      caches.match("./index.html").then((cached) => {
        const network = fetch(event.request)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((cache) => cache.put("./index.html", copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
    return;
  }

  // Same-origin static files: cache first, refresh in background.
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const network = fetch(event.request)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((cache) => cache.put(event.request, copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
  }
  // CDN libraries (Supabase JS + lazy Excel/PDF libs): cache-first
  // so reopening never waits on CDN network. Versioned URLs, safe.
  if (["cdn.jsdelivr.net","cdnjs.cloudflare.com","cdn.sheetjs.com"].includes(url.hostname)) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const network = fetch(event.request)
          .then((res) => {
            if (res.ok || res.type === "opaque") {
              const copy = res.clone();
              caches.open(CACHE).then((cache) => cache.put(event.request, copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
  }
});
