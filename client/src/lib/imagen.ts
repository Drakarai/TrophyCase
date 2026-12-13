/**
 * Las imágenes de fuera (SteamGridDB, Steam, PlayStation, RetroAchievements)
 * se piden a tu propio servidor, que va a buscarlas: en España las operadoras
 * bloquean a ratos direcciones de Cloudflare y con ellas caían las carátulas.
 * Ver server/routes/imagenes.js. Lo demás se deja tal cual.
 *
 * (La lista tiene que coincidir con HOSTS_IMAGENES del servidor.)
 */
const HOSTS = new Set([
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
]);

export function img(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol === 'https:' && HOSTS.has(hostname)) return `/api/img?u=${encodeURIComponent(url)}`;
  } catch {
    /* no es una dirección: se deja como está */
  }
  return url;
}
