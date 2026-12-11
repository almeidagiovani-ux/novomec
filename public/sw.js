const APP_CACHE_PREFIX = "freelimeira-pwa-shell-";
const CACHE_NAME = `${APP_CACHE_PREFIX}v1`;
const OFFLINE_URL = "/offline.html";
const PRECACHE_URLS = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icons/pwa-192.png",
  "/icons/pwa-512.png",
  "/icons/apple-touch-icon.png",
];
const PUBLIC_ASSETS = new Set(PRECACHE_URLS);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(PRECACHE_URLS);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith(APP_CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function offlineDocument() {
  const cache = await caches.open(CACHE_NAME);
  const response = await cache.match(OFFLINE_URL);
  return response ?? new Response("Sem conexão. Reconecte-se e atualize a página.", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => offlineDocument()));
    return;
  }

  if (url.search || !PUBLIC_ASSETS.has(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response.ok && response.type !== "opaque") await cache.put(request, response.clone());
      return response;
    } catch {
      const cached = await cache.match(request);
      return cached ?? new Response("Recurso indisponível sem conexão.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
  })());
});

self.addEventListener("push", (event) => {
  event.waitUntil(self.registration.showNotification("Freela Limeira", {
    body: "Você tem um novo aviso. Abra o app para conferir.",
    icon: "/icons/pwa-192.png",
    badge: "/icons/pwa-192.png",
    tag: "freelimeira-internal-notice",
    data: { path: "/avisos" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clients) {
      if (new URL(client.url).origin !== self.location.origin) continue;
      const destination = new URL("/avisos", self.location.origin).href;
      const opened = await client.navigate(destination);
      if (opened) return opened.focus();
    }
    return self.clients.openWindow(new URL("/avisos", self.location.origin).href);
  })());
});
