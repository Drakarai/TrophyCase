import { fetchJson, ProviderError, cached } from '../http.js';
import { getCredentials } from '../config.js';
import { platformsFromSgdbTypes } from '../platforms.js';

/**
 * SteamGridDB: el buscador principal y la fuente de todas las imágenes.
 * Documentación: https://www.steamgriddb.com/api/v2
 */

const BASE = 'https://www.steamgriddb.com/api/v2';
const NAME = 'SteamGridDB';

async function authHeaders() {
  const { steamgriddbApiKey } = await getCredentials();
  if (!steamgriddbApiKey) {
    throw new ProviderError(
      'Falta la clave de SteamGridDB. Ponla en Ajustes (steamgriddb.com → Preferences → API).',
      400,
      NAME,
    );
  }
  return { Authorization: `Bearer ${steamgriddbApiKey}` };
}

/** @param {any} payload */
function unwrap(payload) {
  if (!payload || payload.success === false) {
    const reason = payload?.errors?.join(', ') || 'petición rechazada';
    throw new ProviderError(`${NAME}: ${reason}`, 502, NAME);
  }
  return payload.data;
}

/**
 * Busca juegos por nombre.
 * @param {string} term
 * @returns {Promise<Array<{sgdbId:number,name:string,releaseYear:number|null,platformHints:string[],steamAppId:number|null}>>}
 */
export async function searchGames(term) {
  const url = `${BASE}/search/autocomplete/${encodeURIComponent(term)}?platformdata=steam`;
  const data = unwrap(await fetchJson(url, { headers: await authHeaders(), provider: NAME }));
  if (!Array.isArray(data)) return [];
  return data.map(toGameSummary);
}

/** @param {number} sgdbId */
export async function getGame(sgdbId) {
  const url = `${BASE}/games/id/${sgdbId}?platformdata=steam`;
  const data = unwrap(await fetchJson(url, { headers: await authHeaders(), provider: NAME }));
  // Según el endpoint, SteamGridDB devuelve el juego suelto o dentro de un array.
  const game = Array.isArray(data) ? data[0] : data;
  return game ? toGameSummary(game) : null;
}

/** @param {any} game */
function toGameSummary(game) {
  const release = Number(game?.release_date);
  return {
    sgdbId: Number(game?.id),
    name: String(game?.name ?? 'Sin título'),
    // SteamGridDB da la fecha en segundos epoch.
    releaseYear: Number.isFinite(release) && release > 0 ? new Date(release * 1000).getUTCFullYear() : null,
    platformHints: platformsFromSgdbTypes(game?.types),
    steamAppId: readSteamAppId(game),
    verified: Boolean(game?.verified),
  };
}

/** @param {any} game */
function readSteamAppId(game) {
  const entries = game?.external_platform_data?.steam;
  const raw = Array.isArray(entries) ? entries[0]?.id : undefined;
  const appId = Number(raw);
  return Number.isFinite(appId) && appId > 0 ? appId : null;
}

/**
 * Tipos de imagen que usamos.
 * - grid: la carátula vertical (600x900), la de las estanterías de Steam
 * - hero: el banner ancho de la ficha
 * - logo: el logotipo con fondo transparente
 * - icon: el iconito cuadrado
 */
export const ART_TYPES = /** @type {const} */ (['grid', 'hero', 'logo', 'icon']);

const ART_QUERY = {
  grid: 'dimensions=600x900,342x482&types=static,animated&nsfw=false',
  hero: 'types=static,animated&nsfw=false',
  logo: 'types=static,animated&nsfw=false',
  icon: 'nsfw=false',
};

/**
 * Trae imágenes de un tipo para un juego.
 * @param {number} sgdbId
 * @param {'grid'|'hero'|'logo'|'icon'} type
 * @param {number} [page]
 * @returns {Promise<Array<{url:string,thumb:string,width:number|null,height:number|null,style:string|null,author:string|null}>>}
 */
export async function getArt(sgdbId, type, page = 0) {
  if (!ART_TYPES.includes(type)) throw new ProviderError(`Tipo de imagen desconocido: ${type}`, 400, NAME);
  const endpoint = { grid: 'grids', hero: 'heroes', logo: 'logos', icon: 'icons' }[type];
  const url = `${BASE}/${endpoint}/game/${sgdbId}?${ART_QUERY[type]}&page=${page}`;
  let data;
  try {
    data = unwrap(await fetchJson(url, { headers: await authHeaders(), provider: NAME }));
  } catch (err) {
    // Que un juego no tenga logos no debe tumbar el alta entera.
    if (err instanceof ProviderError && err.status === 404) return [];
    throw err;
  }
  if (!Array.isArray(data)) return [];
  return data
    .filter((img) => typeof img?.url === 'string')
    .map((img) => ({
      url: img.url,
      thumb: typeof img.thumb === 'string' ? img.thumb : img.url,
      width: Number(img.width) || null,
      height: Number(img.height) || null,
      style: img.style ?? null,
      author: img.author?.name ?? null,
    }));
}

const THUMB_TTL = 7 * 24 * 60 * 60 * 1000;

/**
 * Miniatura de la carátula, para poder reconocer el juego en la lista de
 * resultados. Se cachea por juego —y también cuando no tiene carátula, para no
 * volver a preguntarlo— así que repetir una búsqueda sale gratis.
 *
 * @param {number} sgdbId
 * @returns {Promise<string|null>}
 */
export async function getGridThumb(sgdbId) {
  const entry = await cached(`sgdb:thumb:${sgdbId}`, THUMB_TTL, async () => {
    const [first] = await getArt(sgdbId, 'grid');
    return { thumb: first?.thumb ?? null };
  });
  return entry?.thumb ?? null;
}

/**
 * Primera imagen de cada tipo: lo que se usa por defecto al dar de alta un juego.
 * @param {number} sgdbId
 */
export async function getDefaultArt(sgdbId) {
  /** @type {Record<string, string|null>} */
  const art = {};
  await Promise.all(
    ART_TYPES.map(async (type) => {
      try {
        const [primera] = await getArt(sgdbId, type);
        art[type] = primera?.url ?? null;
        // La estantería enseña la carátula a 140 px de ancho: bajarse la de
        // 600×900 para eso son megas tirados en el móvil.
        if (type === 'grid') art.gridThumb = primera?.thumb ?? null;
      } catch {
        art[type] = null;
      }
    }),
  );
  return art;
}

/**
 * La miniatura que corresponde a una carátula concreta ya elegida.
 *
 * Se busca por URL en el catálogo del juego en vez de deducirla del nombre del
 * fichero: si te habías quedado con una carátula que no es la primera, deducir
 * te daría la miniatura de otra imagen distinta.
 *
 * @param {number} sgdbId @param {string} url
 * @returns {Promise<string|null>}
 */
export async function thumbDe(sgdbId, url) {
  for (let page = 0; page < 2; page += 1) {
    const imagenes = await getArt(sgdbId, 'grid', page);
    const encontrada = imagenes.find((img) => img.url === url);
    if (encontrada) return encontrada.thumb;
    if (imagenes.length === 0) break;
  }
  return null;
}
