// Keeps the app shell on the phone so it opens offline. Workbook data never passes through here.
const NAME = 'finance-shell-3';
const FILES = ['./', 'app.css', 'app.js', 'icons.js', 'model.js', 'sheets.js', 'store.js', 'sample.js', 'fonts/geist.woff2', 'fonts/geist-ext.woff2', 'icons/180.png', 'icons/logo.svg', 'manifest.webmanifest'];
addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('finance-shell-') && n !== NAME).map(n => caches.delete(n)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(registration.scope)) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  // newest version when online, the saved copy when the network is slow or gone
  e.respondWith((async () => {
    const c = await caches.open(NAME), old = await c.match(key);
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(key, r.clone()); return r; });
    net.catch(() => {});
    if (!old) return net;
    return Promise.race([net.then(r => r.ok ? r : old), new Promise(ok => setTimeout(ok, 2500, old))]).catch(() => old);
  })());
});
