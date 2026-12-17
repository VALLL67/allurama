// Service worker minimal : met en cache l'interface pour une ouverture rapide.
// Les appels à Intervals.icu ne sont jamais mis en cache.
const CACHE = 'allurama-v10';
const SHELL = ['./', 'index.html', 'mentions-legales.html', 'js/legal.js', 'css/style.css', 'css/fonts.css', 'vendor/leaflet/leaflet.css', 'vendor/leaflet/leaflet.js', 'js/app.js', 'js/api.js', 'js/charts.js', 'js/demo.js', 'js/util.js', 'manifest.webmanifest', 'icons/icon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Réseau d'abord, en revalidant auprès de GitHub (cache: 'no-cache') pour ne jamais
  // servir une ancienne version après un déploiement. Copie locale si hors ligne.
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request))
  );
});
