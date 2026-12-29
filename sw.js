// Permette alla pagina di riaprirsi anche senza rete. I dati di GitHub non passano mai da questa cache.
// A ogni pubblicazione: alzare il numero qui e i "?v=" in index.html, app.js e github.js, così pagina, stile e codice restano della stessa versione.
const CACHE = "passo-monitor-4";
const FILES = ["./", "index.html", "style.css", "app.js", "logic.js", "github.js", "manifest.webmanifest", "icon.svg", "anteprima.webp", "passo2a.webp", "passo2b.webp", "passo2c.webp", "passo3.webp"];
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))));
});
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  // "no-cache": chiede sempre a GitHub Pages se c'è una versione nuova
  e.respondWith(fetch(e.request.url, { cache: "no-cache" }).then((r) => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(u.origin + u.pathname, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
