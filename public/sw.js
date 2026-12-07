// FlowCircuit service worker: the app shell keeps working on a weak connection.
// Network first for everything; the cache is only a fallback. API calls are never cached.
const CACHE = 'fc-shell-b8';
const SCOPE = new URL(self.registration.scope).pathname;
const SHELL = ['', 'styles.css', 'favicon.svg', 'js/main.js', 'js/core.js', 'js/charts.js', 'js/demo.js',
  'js/views/home.js', 'js/views/start.js', 'js/views/assessment.js', 'js/views/results.js', 'js/views/reviewer.js',
  'js/views/circles.js', 'js/views/pulse.js', 'js/views/pages.js', 'js/views/import.js', 'js/views/report.js', 'js/vendor/qrcode.js', 'js/art.js'].map((p) => SCOPE + p);

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith(SCOPE + 'api/')) return;
  const isPage = e.request.mode === 'navigate';
  e.respondWith((async () => {
    try {
      const res = await fetch(e.request);
      if (res.ok) { const c = await caches.open(CACHE); c.put(isPage ? SCOPE : e.request, res.clone()); }
      return res;
    } catch {
      const hit = await caches.match(isPage ? SCOPE : e.request);
      if (hit) return hit;
      throw new Error('offline');
    }
  })());
});
