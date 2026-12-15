/*
 * Hace que la app instalada abra aunque el servidor no responda (fuera de casa, equipo apagado):
 * - La página y sus archivos se guardan al cargarla. Se pide primero la página nueva y, si no llega, se usa la guardada.
 * - Lo que se leyó de /api se guarda; sin conexión se muestra lo último que se vio. Nada se guarda al escribir.
 * - Videos y fotos quedan fuera: los videos piden rangos y las fotos ya las guarda el navegador.
 * Este archivo no cambia entre versiones: la página guardada se renueva cada vez que se abre con conexión.
 */
const APP = "app", DATOS = "datos";

/** Guarda la página y los archivos que usa, y borra los de versiones anteriores. */
async function guardarApp(respuesta) {
  const html = await respuesta.clone().text();
  const archivos = [...new Set(html.match(/\/assets\/[\w.-]+/g) ?? [])];
  const cache = await caches.open(APP);
  const faltan = [];
  for (const a of archivos) if (!(await cache.match(a))) faltan.push(a);
  await cache.addAll(faltan);
  await cache.put("/", respuesta);
  for (const pedido of await cache.keys()) {
    const ruta = new URL(pedido.url).pathname;
    if (ruta.startsWith("/assets/") && !archivos.includes(ruta)) await cache.delete(pedido);
  }
}

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(fetch("/").then((r) => (r.ok ? guardarApp(r) : undefined)).catch(() => {}));
});

self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const pedido = e.request, url = new URL(pedido.url);
  if (pedido.method !== "GET" || url.origin !== location.origin) return;

  if (pedido.mode === "navigate") {
    e.respondWith(fetch(pedido).then((r) => {
      if (r.ok) e.waitUntil(guardarApp(r.clone()).catch(() => {}));
      return r;
    }).catch(async () => (await caches.match("/", { cacheName: APP })) ?? Response.error()));
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    // Llevan su versión en el nombre: si ya está guardado, es el mismo.
    e.respondWith(caches.match(pedido, { cacheName: APP }).then((guardado) => guardado ?? fetch(pedido).then(async (r) => {
      if (r.ok) await (await caches.open(APP)).put(pedido, r.clone());
      return r;
    })));
    return;
  }

  if (url.pathname.startsWith("/api/")) {
    e.respondWith(fetch(pedido).then(async (r) => {
      if (r.ok) await (await caches.open(DATOS)).put(pedido, r.clone());
      return r;
    }).catch(async (error) => (await caches.match(pedido, { cacheName: DATOS })) ?? Promise.reject(error)));
  }
});
