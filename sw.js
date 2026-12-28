// Keeps the app shell on the phone so it opens offline, and swaps in new versions whole.
// Workbook data never passes through here.
const NAME = 'finance-shell-4';
const FILES = ['./', 'app.css', 'desk.css', 'app.js', 'icons.js', 'model.js', 'sheets.js', 'link.js', 'store.js', 'sample.js', 'versions.js', 'fonts/geist.woff2', 'fonts/geist-ext.woff2', 'icons/180.png', 'icons/logo.svg', 'manifest.webmanifest'];
const url = f => new URL(f, registration.scope).href;
const pull = () => Promise.all(FILES.map(async f => { const r = await fetch(url(f), { cache: 'no-cache' }); if (!r.ok || r.redirected) throw new Error(f); return r; }));
const bytes = async r => r ? new Uint8Array(await r.clone().arrayBuffer()) : new Uint8Array();
const same = async (a, b) => { const [x, y] = [await bytes(a), await bytes(b)]; return x.length === y.length && x.every((v, i) => v === y[i]); };
const allSame = async (a, b) => (await Promise.all(a.map((r, i) => same(r, b[i])))).every(Boolean);
const keep = async set => { const c = await caches.open(NAME); await Promise.all(FILES.map((f, i) => c.put(url(f), set[i].clone()))); };

// Compares every file with the site. Two matching downloads in a row are needed, so a
// half-finished publish is never kept.
let checking;
const check = () => checking ??= (async () => {
  try {
    const c = await caches.open(NAME), have = await Promise.all(FILES.map(f => c.match(url(f)))), a = await pull();
    if (await allSame(a, have)) return false;
    await new Promise(ok => setTimeout(ok, 3000));
    const b = await pull(); if (!await allSame(a, b)) return false;
    await keep(b); return true;
  } catch { return false; } finally { checking = undefined; }
})();

addEventListener('install', e => e.waitUntil(pull().then(keep).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('finance-shell-') && n !== NAME).map(n => caches.delete(n)))).then(() => clients.claim())));
addEventListener('message', e => { if (e.data === 'check') e.waitUntil(check().then(async n => { if (n) for (const c of await clients.matchAll()) c.postMessage('new'); })); });
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(registration.scope)) return;
  const home = url('./'), page = e.request.mode === 'navigate' && (u.pathname === new URL(home).pathname || u.pathname.endsWith('/index.html'));
  e.respondWith(caches.open(NAME).then(c => c.match(page ? home : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
