// Keeps the phone page available without internet (offline mode) and makes it installable.
// Network first, so a deployed update is used as soon as there's a connection; the cache
// is only the fallback. The relay API is never cached.

const CACHE = "postern-__VERSION__";
const FILES = __FILES__;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  // Partial requests (Safari asks for videos in byte ranges) go straight to the network:
  // a 206 response can't be cached, and trying made the demo video fail on iPhone.
  if (event.request.headers.has("Range")) return;

  event.respondWith(
    (async () => {
      try {
        const response = await fetch(event.request);
        if (response.status === 200) {
          // A failed cache write mustn't turn a good response into an offline error.
          const cache = await caches.open(CACHE);
          await cache.put(event.request, response.clone()).catch(() => {});
        }
        return response;
      } catch {
        const cached = await caches.match(event.request, { ignoreSearch: true });
        if (cached) return cached;
        if (event.request.mode === "navigate") return caches.match("/");
        throw new Error("offline");
      }
    })(),
  );
});
