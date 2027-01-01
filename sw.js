// Спершу мережа (щоб оновлення приходили самі), без неї — збережена копія.
const CACHE = 'sad-zvychok';
const FILES = ['./', 'style.css', 'app.js', 'core.js', 'habits.js', 'plant.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(3000) });
      if (!res.ok) throw new Error(res.status);
      // Дочитуємо тіло тут: якщо мережа зависне посередині, візьмемо збережену копію.
      const full = new Response(await res.blob(), res);
      e.waitUntil(cache.put(e.request, full.clone()));
      return full;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) ?? (e.request.mode === 'navigate' ? await cache.match('./') : undefined) ?? Response.error();
    }
  })());
});
