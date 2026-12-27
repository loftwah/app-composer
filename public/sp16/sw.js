// Scoped to the standalone player only. Wheel navigation, credentials,
// agent transport and project storage never go through the asset cache.
const cacheName = "spin-sp16-assets-v1";
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    !url.pathname.startsWith("/sp16/")
  )
    return;
  event.respondWith(
    (async () => {
      if (
        !self.navigator.onLine ||
        (request.cache !== "reload" && request.cache !== "no-store")
      ) {
        const saved = await fallback(url);
        if (saved) return saved;
      }
      try {
        const response = await fetch(request);
        if (response.status < 500) return response;
        return (await fallback(url)) || response;
      } catch (error) {
        const saved = await fallback(url);
        if (saved) return saved;
        throw error;
      }
    })(),
  );
});
function fallback(url) {
  if (url.pathname === "/sp16/index.html") url.pathname = "/sp16/";
  return caches.match(url.href, { cacheName, ignoreSearch: true });
}
