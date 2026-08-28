import { postText, ProviderError } from '../http.js';
import { getCredentials } from '../config.js';
import { IGDB_PLATFORM_MAP } from '../platforms.js';

/**
 * IGDB (vía Twitch) es lo que contesta bien a "¿en qué consolas salió este
 * juego?". Es opcional: sin credenciales, TrophyCase deduce las plataformas de
 * SteamGridDB y RetroAchievements, y tú siempre puedes elegir a mano.
 */

const NAME = 'IGDB';
const BASE = 'https://api.igdb.com/v4';

/** @type {{token: string, expiresAt: number, clientId: string}|null} */
let tokenCache = null;

async function getToken() {
  const { igdbClientId, igdbClientSecret } = await getCredentials();
  if (!igdbClientId || !igdbClientSecret) {
    throw new ProviderError('IGDB no está configurado.', 400, NAME);
  }
  if (tokenCache && tokenCache.clientId === igdbClientId && tokenCache.expiresAt > Date.now() + 60_000) {
    return { token: tokenCache.token, clientId: igdbClientId };
  }
  const url =
    'https://id.twitch.tv/oauth2/token' +
    `?client_id=${encodeURIComponent(igdbClientId)}` +
    `&client_secret=${encodeURIComponent(igdbClientSecret)}` +
    '&grant_type=client_credentials';
  const data = await postText(url, '', { provider: NAME });
  if (!data?.access_token) throw new ProviderError('Twitch no devolvió un token para IGDB.', 502, NAME);
  tokenCache = {
    token: data.access_token,
    clientId: igdbClientId,
    expiresAt: Date.now() + Number(data.expires_in ?? 3600) * 1000,
  };
  return { token: tokenCache.token, clientId: igdbClientId };
}

/** @param {string} endpoint @param {string} body Consulta en el lenguaje de IGDB */
async function query(endpoint, body) {
  const { token, clientId } = await getToken();
  return postText(`${BASE}/${endpoint}`, body, {
    provider: NAME,
    headers: {
      'Client-ID': clientId,
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      'Content-Type': 'text/plain',
    },
  });
}

/** Escapa comillas para el lenguaje de consulta de IGDB. @param {string} value */
const quote = (value) => `"${String(value).replace(/["\\]/g, '')}"`;

/**
 * @typedef {object} ResultadoPlataformas
 * @property {string[]} platforms  slugs canónicos reconocidos
 * @property {string|null} matchedTitle  con qué juego de IGDB se ha casado
 * @property {number|null} igdbId
 * @property {number[]} sinMapear  ids de plataforma que IGDB dio y no conozco
 * @property {'ok'|'sin-resultados'|'sin-plataformas'|'sin-mapear'} estado
 */

/** Campos que se piden siempre. `id` explícito para no depender del implícito. */
const CAMPOS = 'fields id, name, platforms;';

/**
 * Plataformas en las que salió un juego, buscándolo por nombre.
 *
 * Se intenta en tres pasadas, de la más precisa a la más laxa. La API de IGDB
 * ha ido renombrando campos (`category` pasó a `game_type`), así que filtrar de
 * más es la forma más fácil de quedarse sin resultados; si la pasada estricta
 * no devuelve nada, se afloja.
 *
 * @param {string} title
 * @param {{steamAppId?: number|null}} [hints]
 * @returns {Promise<ResultadoPlataformas>}
 */
export async function findPlatforms(title, hints = {}) {
  // Con el appid de Steam, el enlace externo da una coincidencia exacta y nos
  // ahorra adivinar por nombre.
  if (hints.steamAppId) {
    const porTienda = await bySteamAppId(hints.steamAppId).catch(() => null);
    if (porTienda && porTienda.platforms.length > 0) return porTienda;
  }

  const intentos = [
    // 1) Búsqueda descartando ediciones y versiones alternativas.
    `search ${quote(title)}; ${CAMPOS} where version_parent = null; limit 15;`,
    // 2) Búsqueda a secas, por si el filtro anterior se lo llevó todo por
    //    delante o el campo ya no existe.
    `search ${quote(title)}; ${CAMPOS} limit 15;`,
    // 3) Por nombre parecido, para títulos que el buscador no casa bien.
    `${CAMPOS} where name ~ *${quote(title)}*; limit 15;`,
  ];

  /** @type {any[]} */
  let filas = [];
  for (const consulta of intentos) {
    filas = await query('games', consulta).catch(() => []);
    if (Array.isArray(filas) && filas.length > 0) break;
  }

  if (!Array.isArray(filas) || filas.length === 0) {
    return { platforms: [], matchedTitle: null, igdbId: null, sinMapear: [], estado: 'sin-resultados' };
  }

  const mejor = elegirMejor(filas, title);
  const ids = Array.isArray(mejor?.platforms) ? mejor.platforms.map(Number) : [];
  const { slugs, sinMapear } = mapPlatforms(ids);

  return {
    platforms: slugs,
    matchedTitle: mejor?.name ?? null,
    igdbId: Number(mejor?.id) || null,
    sinMapear,
    estado: slugs.length > 0 ? 'ok' : ids.length > 0 ? 'sin-mapear' : 'sin-plataformas',
  };
}

/** Normaliza un título para compararlo: sin acentos, signos ni mayúsculas. */
const clave = (texto) =>
  String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * De los resultados, el que más probablemente sea el juego que buscas.
 *
 * IGDB ordena por relevancia, pero el primero puede ser un DLC o una edición
 * sin plataformas. Se prefiere, por este orden: coincidencia exacta de título
 * con plataformas, cualquiera con plataformas, y sólo si no hay nada mejor, el
 * primero.
 */
function elegirMejor(filas, title) {
  const buscado = clave(title);
  const conPlataformas = filas.filter((fila) => Array.isArray(fila?.platforms) && fila.platforms.length > 0);

  const exacto = conPlataformas.find((fila) => clave(fila?.name) === buscado);
  if (exacto) return exacto;

  // Sin coincidencia exacta, el que más plataformas tenga suele ser la ficha
  // principal del juego y no una edición suelta.
  if (conPlataformas.length > 0) {
    return conPlataformas.reduce((a, b) => (b.platforms.length > a.platforms.length ? b : a));
  }

  return filas.find((fila) => clave(fila?.name) === buscado) ?? filas[0];
}

/** @param {number} appId */
async function bySteamAppId(appId) {
  const rows = await query(
    'external_games',
    `fields game.name, game.platforms, game.id;
     where category = 1 & uid = ${quote(String(appId))};
     limit 1;`,
  );
  const game = Array.isArray(rows) ? rows[0]?.game : null;
  if (!game) return null;
  const ids = Array.isArray(game.platforms) ? game.platforms.map(Number) : [];
  const { slugs, sinMapear } = mapPlatforms(ids);
  return {
    platforms: slugs,
    matchedTitle: game.name ?? null,
    igdbId: Number(game.id) || null,
    sinMapear,
    estado: slugs.length > 0 ? 'ok' : 'sin-plataformas',
  };
}

/**
 * Traduce ids de plataforma de IGDB a slugs propios, y dice cuáles no conoce
 * para poder ampliarlo cuando aparezca alguno nuevo.
 *
 * @param {number[]} ids
 * @returns {{slugs: string[], sinMapear: number[]}}
 */
function mapPlatforms(ids) {
  const slugs = new Set();
  const sinMapear = [];
  for (const id of ids) {
    const slug = IGDB_PLATFORM_MAP[id];
    if (slug && slug !== 'other') slugs.add(slug);
    else if (!slug) sinMapear.push(id);
  }
  return { slugs: [...slugs], sinMapear };
}

export async function testCredentials() {
  await getToken();
  await query('games', 'fields id; limit 1;');
  return true;
}
