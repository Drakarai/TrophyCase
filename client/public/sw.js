/* eslint-env serviceworker */

/**
 * Service worker de TrophyCase.
 *
 * Objetivo: que la app abra al instante y que puedas mirar tu estantería en el
 * móvil aunque no tengas cobertura. Tres estrategias según lo que se pida:
 *
 *  · el armazón de la app  -> caché primero (los assets llevan hash, no caducan)
 *  · tu biblioteca         -> red primero, con la última copia como reserva
 *
 * Las imágenes (carátulas, banners, iconos de trofeos) NO pasan por aquí: las
 * guarda la caché normal del navegador, que ya lo hace bien y también las
 * enseña sin conexión. Guardarlas aquí dio problemas serios: las respuestas
 * de otros dominios cuentan como unos 7 MB cada una, el espacio se llenaba y
 * a partir de ahí no cargaba ninguna imagen nueva.
 *
 * Lo que escribe (altas, notas, marcar trofeos) nunca se cachea: si no hay red,
 * falla y te lo dice, que es mejor que fingir que se ha guardado.
 */

// Al cambiarla, la versión nueva borra las cachés de la anterior (también la
// de imágenes que tenían las versiones de antes de la v5).
const VERSION = 'v5';
const SHELL_CACHE = `trophycase-shell-${VERSION}`;
const API_CACHE = `trophycase-api-${VERSION}`;

const SHELL_URLS = ['/', '/manifest.webmanifest'];

/** Sólo estas respuestas de la API se guardan para poder verlas sin conexión. */
const CACHEABLE_API = [/^\/api\/games$/, /^\/api\/discover\/platforms$/];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            // Todo lo que no sea de esta versión, incluida la caché de imágenes.
            .filter((key) => key.startsWith('trophycase-') && (!key.endsWith(VERSION) || key.startsWith('trophycase-img-')))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// La app pide vaciar la caché al cerrar sesión: tus datos no se quedan ahí.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'clear-private-cache') {
    event.waitUntil(caches.delete(API_CACHE));
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/api/')) {
    if (CACHEABLE_API.some((pattern) => pattern.test(url.pathname))) {
      event.respondWith(networkFirst(request, API_CACHE));
    }
    return;
  }

  // Navegación: red primero para pillar despliegues nuevos, con el armazón
  // guardado como reserva si no hay cobertura.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/', { cacheName: SHELL_CACHE }).then((hit) => hit ?? Response.error())),
    );
    return;
  }

  event.respondWith(cacheFirst(request, SHELL_CACHE).catch(() => Response.error()));
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) {
    // Guardar es un extra: si falla (sin espacio, por ejemplo), lo pedido se
    // entrega igual.
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch (err) {
    const hit = await cache.match(request);
    if (hit) {
      // Que la app sepa que está enseñando algo viejo.
      const headers = new Headers(hit.headers);
      headers.set('X-TrophyCase-Offline', '1');
      return new Response(hit.body, { status: hit.status, headers });
    }
    throw err;
  }
}
