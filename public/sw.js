const CACHE_PREFIX = "princeton-schools";
const STATIC_CACHE = `${CACHE_PREFIX}-static-v1`;
const PAGE_CACHE = `${CACHE_PREFIX}-public-pages-v1`;
const PUBLIC_PAGES = new Set(["/", "/portal", "/cbt-offline.html"]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(PAGE_CACHE)
      .then((cache) => cache.addAll(["/", "/portal", "/cbt-offline.html", "/templates/offline-exam-package.template.json"]))
      .catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== STATIC_CACHE && key !== PAGE_CACHE).map((key) => caches.delete(key)),
    )),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache private routes, cookies, API responses, or user-specific data.
  if (url.pathname.startsWith("/api/") || url.pathname.includes("/dashboard") || url.pathname.includes("/change-password")) return;

  if (request.mode === "navigate" && PUBLIC_PAGES.has(url.pathname)) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok && response.type === "basic") {
          const cache = await caches.open(PAGE_CACHE);
          await cache.put(url.pathname, response.clone());
        }
        return response;
      } catch {
        const cached = await caches.match(url.pathname, { cacheName: PAGE_CACHE });
        return cached || new Response("Princeton Schools is offline. Reconnect and try again.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    })());
    return;
  }

  if (url.pathname === "/templates/offline-exam-package.template.json" || url.pathname.startsWith("/_next/static/")) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await caches.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === "basic") await cache.put(request, response.clone());
      return response;
    })());
  }
});
