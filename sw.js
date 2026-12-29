/* sw.js - lets the app open when the line is weak or gone. A new version from the network
   always comes first; the saved copy is only used when the network does not answer.
   School records are never saved here: only the app's own pages, scripts, styles and icons. */
const CACHE = 'gyanodaya-app';
const OWN = /\.(js|css|svg|png|webmanifest)$/;
const HOME = [new URL('./', self.location).pathname, new URL('./index.html', self.location).pathname];

self.addEventListener('install', e => e.waitUntil((async () => {
  const box = await caches.open(CACHE);
  const page = await fetch('./', { cache: 'no-cache' });
  const files = [...(await page.clone().text()).matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m => m[1]);
  await box.put('./', page);
  await Promise.all(files.map(f => box.add(f).catch(() => {})));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== CACHE && name.startsWith('gyanodaya')) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  const home = e.request.mode === 'navigate' && HOME.includes(url.pathname);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !(home || OWN.test(url.pathname))) return;
  e.respondWith((async () => {
    const box = await caches.open(CACHE);
    try {
      const fresh = await fetch(e.request);
      if (fresh.ok) await box.put(home ? './' : e.request, fresh.clone());
      return fresh;
    } catch (err) {
      const saved = await box.match(home ? './' : e.request, { ignoreSearch: true });
      if (saved) return saved;
      throw err;
    }
  })());
});
