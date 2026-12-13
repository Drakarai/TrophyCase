/* eslint-env serviceworker */

/**
 * Service worker de TrophyCase.
 *
 * Objetivo: que la app abra al instante y que puedas mirar tu estantería en el
 * móvil aunque no tengas cobertura. Tres estrategias según lo que se pida:
 *
 *  · el armazón de la app  -> caché primero (los assets llevan hash, no caducan)
 *  · tu biblioteca         -> red primero, con la última copia como reserva
 *  · las carátulas         -> caché primero (pesan y no cambian nunca)
 *
 * Lo que escribe (altas, notas, marcar trofeos) nunca se cachea: si no hay red,
 * falla y te lo dice, que es mejor que fingir que se ha guardado.
 */

// Al cambiarla, la versión nueva borra las cachés de la anterior. La v4 se
// lleva por delante la caché de imágenes de antes, que llegaba a llenar el
// espacio del navegador y entonces dejaba de cargar cualquier imagen nueva.
const VERSION = 'v4';
const SHELL_CACHE = `trophycase-shell-${VERSION}`;
const API_CACHE = `trophycase-api-${VERSION}`;
const IMAGE_CACHE = `trophycase-img-${VERSION}`;

const SHELL_URLS = ['/', '/manifest.webmanifest'];

/** Sólo estas respuestas de la API se guardan para poder verlas sin conexión. */
const CACHEABLE_API = [/^\/api\/games$/, /^\/api\/discover\/platforms$/];

/** Servidores de imágenes de los que tiramos. */
const IMAGE_HOSTS = [
  'cdn2.steamgriddb.com',
  'cdn.cloudflare.steamstatic.com',
  'cdn.akamai.steamstatic.com',
  'shared.cloudflare.steamstatic.com',
  'shared.akamai.steamstatic.com',
  'media.retroachievements.org',
  'i.retroachievements.org',
  'fonts.gstatic.com',
];

const MAX_IMAGES = 600;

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
            .filter((key) => key.startsWith('trophycase-') && !key.endsWith(VERSION))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// La app pide vaciar la caché al cerrar sesión: tus datos no se quedan ahí.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'clear-private-cache') {
    event.waitUntil(Promise.all([caches.delete(API_CACHE), caches.delete(IMAGE_CACHE)]));
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (IMAGE_HOSTS.includes(url.hostname)) {
    event.respondWith(imagen(event));
    return;
  }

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

/**
 * Las imágenes de SteamGridDB, Steam y compañía.
 *
 * Antes se guardaban tal cual las pide una <img>, sin CORS. Esas respuestas
 * son «opacas»: no se sabe si la descarga salió bien (se guardaban también las
 * fallidas, y esa imagen ya no volvía a cargar) y el navegador cuenta cada una
 * como unos 7 MB aunque pese 30 KB. Con unas pocas decenas se llenaba el
 * espacio, guardar empezaba a fallar y ese fallo devolvía un error en vez de
 * la imagen: a partir de ahí no cargaba ninguna nueva.
 *
 * Ahora se piden con CORS, que dice si ha ido bien y no se infla, y sólo se
 * guardan las que llegan bien. Si el servidor no permite CORS se piden como
 * antes, pero ya no se guardan. Y guardar nunca impide enseñar la imagen.
 *
 * @param {FetchEvent} event
 */
async function imagen(event) {
  const { request } = event;
  const cache = await caches.open(IMAGE_CACHE);
  const hit = await cache.match(request.url);
  if (hit) return hit;

  let response;
  try {
    response = await fetch(request.url, { mode: 'cors', credentials: 'omit' });
  } catch {
    // Sin CORS en ese servidor (o sin red): como la pediría la página.
    return fetch(request);
  }
  if (response.ok) {
    event.waitUntil(
      cache
        .put(request.url, response.clone())
        .then(() => trim(IMAGE_CACHE, MAX_IMAGES))
        .catch(() => {}),
    );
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

/** Poda por antigüedad de inserción: la caché de carátulas no crece sin fin. */
async function trim(cacheName, limit) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= limit) return;
  await Promise.all(keys.slice(0, keys.length - limit).map((key) => cache.delete(key)));
}
