// Service worker: permite instalar la app y abrirla sin internet.
const CACHE = "tesoreria-v21";
const ARCHIVOS = [
  "./",
  "./index.html",
  "./css/styles.css",
  "./js/app.js",
  "./js/store.js",
  "./js/firebase-config.js",
  "./js/util.js",
  "./js/reportes.js",
  "./js/modulos/ofrendas.js",
  "./js/modulos/votos.js",
  "./js/modulos/apuntes.js",
  "./js/modulos/compromisos.js",
  "./js/modulos/sillas.js",
  "./manifest.webmanifest",
  "./icons/logo.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);

  // Archivos propios: primero la red (para recibir actualizaciones), si falla la caché.
  // "no-cache" obliga a preguntarle al servidor y no usar la copia vieja del navegador.
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(e.request, { cache: "no-cache" })
        .then(r => {
          const copia = r.clone();
          caches.open(CACHE).then(c => c.put(e.request, copia));
          return r;
        })
        .catch(() => caches.match(e.request, { ignoreSearch: true }))
    );
    return;
  }

  // Librerías (Firebase, Excel): primero la caché.
  if (url.hostname === "www.gstatic.com" || url.hostname === "cdn.jsdelivr.net") {
    e.respondWith(
      caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
        const copia = r.clone();
        caches.open(CACHE).then(c => c.put(e.request, copia));
        return r;
      }))
    );
  }
});
