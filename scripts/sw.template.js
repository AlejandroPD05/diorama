/* Service worker de DIORAMA: guarda la aplicación para que abra sin conexión. Lo completa offline-plugin.ts al compilar. */
const PREFIX = 'diorama-'
const CACHE = PREFIX + '__VERSION__'
const FILES = '__FILES__'

self.addEventListener('install', (event) => {
  // Se pide a la red y no a la caché del navegador: podría mezclar archivos de dos versiones.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))))
})

self.addEventListener('activate', (event) => {
  // Llega cuando ya no queda ninguna pestaña con la versión anterior.
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return
  if (request.mode === 'navigate') {
    // La página, siempre la última que haya; sin red o con el servidor caído, la guardada.
    const saved = () => caches.match('./', { cacheName: CACHE })
    event.respondWith(fetch(request).then(
      async (response) => (response.status < 500 ? response : ((await saved()) ?? response)),
      async () => (await saved()) ?? Response.error(),
    ))
    return
  }
  // Los demás llevan su huella en el nombre: si está guardado, es el mismo.
  event.respondWith(caches.match(request, { cacheName: CACHE, ignoreVary: true }).then((hit) => hit ?? fetch(request)))
})
