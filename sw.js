/* DEPTO ERP service worker — static shell cache only.
   Supabase API/auth requests always go to the network (fresh data). */
const CACHE = "depto-erp-v48";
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
    caches.open(CACHE).then((cache) => Promise.all(SHELL.map((u) => fetch(u,{cache:"reload"}).then((res)=>{if(res.ok)return cache.put(u,res)}).catch(()=>{})))).then(() => self.skipWaiting())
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
  if (event.request.mode === "navigate" || url.pathname.endsWith("/index.html") || url.pathname.endsWith("/")) {
    // Network-first (bypass HTTP cache) so a refresh shows the latest
    // deploy immediately; cached shell only if offline/slow (>3s).
    event.respondWith((async () => {
      const cached = await caches.match("./index.html");
      try {
        const res = await Promise.race([
          fetch(event.request, { cache: "no-store" }),
          new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), cached ? 3000 : 15000))
        ]);
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put("./index.html", copy));
          return res;
        }
        return cached || res;
      } catch (e) { return cached || fetch(event.request); }
    })());
    return;
  }

  if (url.pathname.endsWith("/sw.js") || url.pathname.endsWith("/manifest.json")) {
    event.respondWith(fetch(event.request,{cache:"no-store"}).catch(()=>caches.match(event.request)));
    return;
  }
  // Same-origin static assets (images/icons): cache first, refresh in background.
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
