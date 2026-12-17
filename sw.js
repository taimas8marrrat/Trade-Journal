/* Traiderka service worker: lets the app install and work offline.
   Network first, bypassing the browser's HTTP cache so updates arrive at once; cached copy when offline.
   Bump CACHE on every release. */
const CACHE = 'traiderka-v6';
const FILES = ['./', 'index.html', 'style.css', 'core.js', 'app.js', 'analytics.js', 'forms.js', 'share.js', 'setups.js', 'notes.js', 'resources.js', 'backtest.js', 'storage.js', 'boot.js', 'pwa.js', 'theme.js', 'design.css', 'intro.css', 'intro.js', 'fonts/inter.woff2', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const KNOWN = new Set(FILES.map(f => new URL(f, self.location).href));

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
      .catch(err => { console.error('Traiderka: could not cache all files', err); throw err; })
  );
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then(res => {
      if (res && res.ok && KNOWN.has(req.url.split('#')[0])) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
