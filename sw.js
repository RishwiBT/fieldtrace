// Keeps the app and the sample area on the phone, so it opens with no signal. Newer files are fetched in the background.
const V = 'fieldtrace-5', FILES = ['./', 'index.html', 'app.css', 'manifest.json', 'icon.svg', ...['geo', 'sat', 'format', 'model', 'rules', 'xlsx', 'seed', 'live', 'map', 'radar', 'docs', 'ocr', 'more', 'app', 'geotiff'].map(n => `js/${n}.js`), 'data/area.json', 'data/radar.json', 'data/heat.json', ...['07-14', '08-28', '09-19', '10-27', '11-18', '12-01', '12-08', '12-16', '12-28'].map(d => `data/img-2026-${d}.jpg`)];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('fieldtrace-') && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (u.origin !== location.origin || e.request.method !== 'GET') return; const page = e.request.mode === 'navigate';
  const net = () => fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(q => q.put(e.request, c)); } return r; });
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => page || /\.(js|css)$/.test(u.pathname) && !/\/ocr\//.test(u.pathname) ? net().catch(() => r || caches.match('index.html')) : r || net()));
});
