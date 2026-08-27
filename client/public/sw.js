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

const VERSION = 'v1';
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
    event.respondWith(cacheFirst(request, IMAGE_CACHE, MAX_IMAGES));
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

  event.respondWith(cacheFirst(request, SHELL_CACHE));
});

async function cacheFirst(request, cacheName, limit) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  try {
    const response = await fetch(request);
    // Las respuestas opacas (otro dominio, sin CORS) también valen para <img>.
    if (response.ok || response.type === 'opaque') {
      await cache.put(request, response.clone());
      if (limit) void trim(cacheName, limit);
    }
    return response;
  } catch {
    return hit ?? Response.error();
  }
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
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
