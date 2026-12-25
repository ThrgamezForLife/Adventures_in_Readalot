// Saves Readalot on the device so it runs with no internet.
// Change VERSION whenever you upload new files, so iPads pick up the update.
const VERSION = 'readalot-v1';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];

// A second copy of the page lives in a small database. Other games on the same web address
// (such as Gadget Lab) can clear shared saved files, and this copy survives that.
const db = () => new Promise((ok, no) => {
  const r = indexedDB.open('readalot-files', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('f');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
const keep = async html => { const d = await db(); await new Promise((ok, no) => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').put(html, 'page'); t.oncomplete = ok; t.onerror = no; }); d.close(); };
const kept = async () => { const d = await db(); const v = await new Promise((ok, no) => { const r = d.transaction('f').objectStore('f').get('page'); r.onsuccess = () => ok(r.result); r.onerror = no; }); d.close(); return v; };

async function saveAll() {
  const c = await caches.open(VERSION);
  await c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})));
  await keep(await (await c.match('./index.html')).text());
}
self.addEventListener('install', e => e.waitUntil(saveAll().then(() => self.skipWaiting())));
self.addEventListener('activate', e => {
  // Only clear this game's own old files, never another game's.
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('readalot-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => {
  if (e.data === 'top-up') e.waitUntil(caches.has(VERSION).then(ok => ok || saveAll()).catch(() => {}));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith((async () => {
    const has = await caches.has(VERSION);
    const hit = has && await (await caches.open(VERSION)).match(e.request, {ignoreSearch: true});
    if (hit) return hit;
    try { return await fetch(e.request); } catch (err) {
      const page = e.request.mode === 'navigate' && await kept().catch(() => null);
      return page ? new Response(page, {headers: {'Content-Type': 'text/html; charset=utf-8'}}) : Response.error();
    }
  })());
});
