import express from 'express';

/**
 * Las imágenes, a través de tu propio servidor.
 *
 * El navegador no las pide a SteamGridDB, Steam o PlayStation: se las pide a
 * tu app, y es el servidor quien va a buscarlas. Hace falta porque en España
 * las operadoras bloquean a ratos direcciones de Cloudflare (por las órdenes
 * judiciales de LaLiga contra la piratería del fútbol), y con ellas caen de
 * paso los servidores de imágenes de SteamGridDB: en el navegador no cargaba
 * ninguna carátula mientras la búsqueda, que ya pasaba por el servidor, sí
 * funcionaba. Así también da igual si algún servidor bloquea las imágenes
 * enlazadas desde otras webs.
 *
 * No es un proxy abierto: sólo sirve imágenes de los servidores de esta
 * lista, y sólo con la sesión iniciada. Las respuestas se marcan para que
 * Vercel (y el navegador) las guarden: cada imagen se pide fuera una vez.
 */

export const HOSTS_IMAGENES = [
  'cdn2.steamgriddb.com',
  'cdn.steamgriddb.com',
  'cdn.cloudflare.steamstatic.com',
  'cdn.akamai.steamstatic.com',
  'shared.cloudflare.steamstatic.com',
  'shared.akamai.steamstatic.com',
  'steamcdn-a.akamaihd.net',
  'media.retroachievements.org',
  'i.retroachievements.org',
  'image.api.playstation.com',
  'psnobj.prod.dl.playstation.net',
];

// Sólo para las pruebas: servidores de imágenes de mentira en local.
const EXTRA = (process.env.IMAGENES_HOSTS_EXTRA ?? '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

/** Vercel no deja devolver más de 4,5 MB desde una función. */
const MAX_BYTES = 4 * 1024 * 1024;

export const imagenesRouter = express.Router();

imagenesRouter.get('/', async (req, res) => {
  const texto = String(req.query.u ?? '');
  let url;
  try {
    url = new URL(texto);
  } catch {
    return res.status(400).json({ error: 'Esa dirección de imagen no es válida.' });
  }
  const permitido =
    (url.protocol === 'https:' && HOSTS_IMAGENES.includes(url.hostname)) || EXTRA.includes(url.host);
  if (!permitido) return res.status(400).json({ error: 'Ese servidor de imágenes no está permitido.' });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TrophyCase)', Accept: 'image/*' },
      signal: controller.signal,
      redirect: 'follow',
    });
    const tipo = r.headers.get('content-type') ?? '';
    if (!r.ok || !tipo.startsWith('image/')) {
      res.set('Cache-Control', 'no-store');
      return res.status(r.ok ? 415 : r.status === 404 || r.status === 410 ? r.status : 502).end();
    }
    // Las muy grandes (algún banner animado) no caben en la respuesta de una
    // función de Vercel: ésas se piden directamente al servidor de origen.
    const largo = Number(r.headers.get('content-length'));
    if (largo > MAX_BYTES) {
      res.set('Cache-Control', 'no-store');
      return res.redirect(302, url.toString());
    }
    const cuerpo = Buffer.from(await r.arrayBuffer());
    if (cuerpo.length > MAX_BYTES) {
      res.set('Cache-Control', 'no-store');
      return res.redirect(302, url.toString());
    }
    res.set({
      'Content-Type': tipo,
      'Content-Length': String(cuerpo.length),
      // Una dirección de imagen de estos servidores no cambia nunca de imagen.
      'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.end(cuerpo);
  } catch {
    res.set('Cache-Control', 'no-store');
    return res.status(504).end();
  } finally {
    clearTimeout(timer);
  }
});
