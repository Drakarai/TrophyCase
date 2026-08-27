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
 * Plataformas en las que salió un juego, buscándolo por nombre.
 * @param {string} title
 * @param {{steamAppId?: number|null}} [hints]
 * @returns {Promise<{platforms: string[], matchedTitle: string|null, igdbId: number|null}>}
 */
export async function findPlatforms(title, hints = {}) {
  // Si tenemos el appid de Steam, el enlace externo da una coincidencia exacta.
  if (hints.steamAppId) {
    const byStore = await bySteamAppId(hints.steamAppId).catch(() => null);
    if (byStore) return byStore;
  }
  const rows = await query(
    'games',
    `search ${quote(title)};
     fields name, platforms, category, first_release_date;
     where version_parent = null & category = (0,4,8,9,10,11);
     limit 8;`,
  );
  if (!Array.isArray(rows) || rows.length === 0) return { platforms: [], matchedTitle: null, igdbId: null };
  const best = pickBestMatch(rows, title);
  return {
    platforms: mapPlatforms(best?.platforms),
    matchedTitle: best?.name ?? null,
    igdbId: Number(best?.id) || null,
  };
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
  return {
    platforms: mapPlatforms(game.platforms),
    matchedTitle: game.name ?? null,
    igdbId: Number(game.id) || null,
  };
}

/** IGDB ordena por relevancia, pero una coincidencia exacta de título gana. */
function pickBestMatch(rows, title) {
  const wanted = title.toLowerCase().trim();
  return rows.find((row) => String(row?.name ?? '').toLowerCase().trim() === wanted) ?? rows[0];
}

/** @param {unknown} ids */
function mapPlatforms(ids) {
  if (!Array.isArray(ids)) return [];
  const slugs = new Set();
  for (const id of ids) {
    const slug = IGDB_PLATFORM_MAP[Number(id)];
    if (slug && slug !== 'other') slugs.add(slug);
  }
  return [...slugs];
}

export async function testCredentials() {
  await getToken();
  await query('games', 'fields id; limit 1;');
  return true;
}
