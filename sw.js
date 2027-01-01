// Застосунок віддаємо лише зі збереженого набору файлів однієї версії: суміш старих і нових модулів не запускається.
// VERSION — відбиток усіх FILES, його оновлює `node version.mjs` перед кожним комітом.
const VERSION = 'f4facac51dc6';
const FILES = ['./', 'style.css', 'app.js', 'core.js', 'habits.js', 'plant.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];
const PREFIX = 'sad-zvychok';
const CACHE = `${PREFIX}-${VERSION}`;

self.addEventListener('install', (e) => e.waitUntil((async () => {
  // ?v= обходить кеш хостингу, де ще до 10 хвилин можуть лежати старі файли
  const parts = await Promise.all(FILES.map(async (f) => {
    const res = await fetch(`${f}?v=${VERSION}`, { cache: 'reload' });
    if (!res.ok) throw new Error(`${f}: ${res.status}`);
    return { f, type: res.headers.get('content-type'), body: await res.arrayBuffer() };
  }));
  const digest = await crypto.subtle.digest('SHA-256', await new Blob(parts.map((p) => p.body)).arrayBuffer());
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 12);
  if (hash !== VERSION) throw new Error('mixed release'); // лишаємось на попередній версії, браузер спробує пізніше
  const cache = await caches.open(CACHE);
  await Promise.all(parts.map((p) => cache.put(p.f, new Response(p.body, { headers: { 'content-type': p.type } }))));
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = e.request.mode === 'navigate' ? './' : e.request;
    return (await cache.match(key, { ignoreSearch: true })) ?? fetch(e.request);
  })());
});
