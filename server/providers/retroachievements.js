import { fetchJson, ProviderError, cached } from '../http.js';
import { getCredentials } from '../config.js';
import { platformFromRaConsoleName } from '../platforms.js';

/**
 * RetroAchievements: logros "no oficiales" para todo lo que no es Steam.
 * Documentación: https://api-docs.retroachievements.org/
 *
 * Ojo con una peculiaridad: su API no tiene un buscador global por título, sólo
 * "dame todos los juegos de la consola X". Como al enlazar un juego ya sabemos
 * en qué consola te lo pasaste, pedimos sólo esa lista (con el filtro f=1, que
 * deja únicamente los juegos con logros) y la cacheamos. Bajarse el catálogo
 * entero de las ~80 consolas era inviable en la nube.
 */

const NAME = 'RetroAchievements';
const API = 'https://retroachievements.org/API';
const MEDIA = 'https://media.retroachievements.org';

const CONSOLES_TTL = 7 * 24 * 60 * 60 * 1000; // una semana
const GAMELIST_TTL = 24 * 60 * 60 * 1000; // un día

async function auth() {
  const { retroAchievementsUsername, retroAchievementsApiKey } = await getCredentials();
  if (!retroAchievementsUsername || !retroAchievementsApiKey) {
    throw new ProviderError(
      'Faltan tu usuario y tu Web API Key de RetroAchievements. Los tienes en retroachievements.org → Settings.',
      400,
      NAME,
    );
  }
  return { username: retroAchievementsUsername, key: retroAchievementsApiKey };
}

/** @param {string} endpoint @param {Record<string, string|number>} params */
async function call(endpoint, params = {}) {
  const { username, key } = await auth();
  const query = new URLSearchParams({ z: username, y: key });
  for (const [k, v] of Object.entries(params)) query.set(k, String(v));
  const data = await fetchJson(`${API}/${endpoint}?${query}`, { provider: NAME });
  if (data && typeof data === 'object' && 'Error' in data) {
    throw new ProviderError(`${NAME}: ${data.Error}`, 502, NAME);
  }
  return data;
}

/** Todas las consolas soportadas por RA. @returns {Promise<Array<{id:number,name:string,platform:string|null}>>} */
export function getConsoles() {
  return cached('ra:consoles', CONSOLES_TTL, async () => {
    const data = await call('API_GetConsoleIDs.php', { a: 1, g: 1 });
    if (!Array.isArray(data)) return [];
    return data
      .map((c) => ({
        id: Number(c.ID),
        name: String(c.Name ?? ''),
        platform: platformFromRaConsoleName(String(c.Name ?? '')),
      }))
      .filter((c) => Number.isFinite(c.id) && c.name);
  });
}

/**
 * Juegos con logros de una consola. Cacheado en disco porque son listas largas.
 * @param {number} consoleId
 */
function getConsoleGames(consoleId) {
  return cached(`ra:gamelist:${consoleId}`, GAMELIST_TTL, async () => {
    const data = await call('API_GetGameList.php', { i: consoleId, f: 1, h: 1 });
    if (!Array.isArray(data)) return [];
    return data
      .map((g) => ({
        id: Number(g.ID),
        title: String(g.Title ?? ''),
        consoleId: Number(g.ConsoleID),
        consoleName: String(g.ConsoleName ?? ''),
        achievements: Number(g.NumAchievements) || 0,
        icon: g.ImageIcon ? `${MEDIA}${g.ImageIcon}` : null,
      }))
      .filter((g) => Number.isFinite(g.id) && g.title);
  });
}

/** Normaliza un título para comparar: sin acentos, sin puntuación, sin subtítulo. */
function normalise(title) {
  return String(title)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Busca un juego por título dentro de las consolas indicadas.
 *
 * @param {string} term
 * @param {{platforms?: string[], limit?: number}} [opts]
 *   `platforms` son slugs canónicos (p. ej. `['snes']`). Si se omite, se busca
 *   en todas las consolas de RA, que es bastante más lento.
 */
export async function searchGames(term, opts = {}) {
  const limit = opts.limit ?? 40;
  const needle = normalise(term);
  if (!needle) return [];

  const wanted = new Set(opts.platforms ?? []);
  const consoles = (await getConsoles()).filter((c) => wanted.size === 0 || wanted.has(c.platform));
  if (consoles.length === 0) return [];

  // De seis en seis para no abrir decenas de conexiones a la vez.
  /** @type {Array<any>} */
  const all = [];
  const batchSize = 6;
  for (let i = 0; i < consoles.length; i += batchSize) {
    const lists = await Promise.all(
      consoles.slice(i, i + batchSize).map((c) => getConsoleGames(c.id).catch(() => [])),
    );
    for (const list of lists) all.push(...list);
  }

  /** @type {Array<any & {score: number}>} */
  const hits = [];
  for (const game of all) {
    const haystack = normalise(game.title);
    if (!haystack.includes(needle)) continue;
    const score = haystack === needle ? 0 : haystack.startsWith(needle) ? 1 : 2;
    hits.push({ ...game, platform: platformFromRaConsoleName(game.consoleName), score });
  }
  hits.sort((a, b) => a.score - b.score || b.achievements - a.achievements || a.title.localeCompare(b.title));
  return hits.slice(0, limit).map(({ score, ...rest }) => rest);
}

/**
 * Logros de un juego de RA, en el formato interno.
 * @param {number} gameId
 */
export async function getAchievements(gameId) {
  const data = await call('API_GetGameExtended.php', { i: gameId });
  const achievements = data?.Achievements;
  if (!achievements || typeof achievements !== 'object') return [];
  return Object.values(achievements)
    .map((ach, index) => ({
      externalId: String(ach.ID ?? `ra-${index}`),
      name: String(ach.Title ?? `Logro ${index + 1}`),
      description: String(ach.Description ?? ''),
      icon: ach.BadgeName ? `${MEDIA}/Badge/${ach.BadgeName}.png` : null,
      iconLocked: ach.BadgeName ? `${MEDIA}/Badge/${ach.BadgeName}_lock.png` : null,
      points: Number(ach.Points) || 0,
      hidden: false,
      rarity: null,
      source: 'retroachievements',
      order: Number(ach.DisplayOrder ?? index),
    }))
    .sort((a, b) => a.order - b.order)
    .map((ach, index) => ({ ...ach, order: index }));
}

/**
 * Metadatos del juego en RA (título, consola, portada).
 * @param {number} gameId
 */
export async function getGame(gameId) {
  const data = await call('API_GetGame.php', { i: gameId });
  if (!data?.Title) return null;
  const consoleName = String(data.ConsoleName ?? '');
  return {
    id: gameId,
    title: String(data.Title),
    consoleName,
    platform: platformFromRaConsoleName(consoleName),
    icon: data.ImageIcon ? `${MEDIA}${data.ImageIcon}` : null,
  };
}

/**
 * Qué logros tienes ya sacados en RA.
 * @param {number} gameId
 * @returns {Promise<Map<string, string|null>>} externalId -> fecha ISO
 */
export async function getPlayerProgress(gameId) {
  const { username } = await auth();
  const data = await call('API_GetGameInfoAndUserProgress.php', { g: gameId, u: username });
  const achievements = data?.Achievements;
  if (!achievements || typeof achievements !== 'object') return new Map();
  /** @type {Map<string, string|null>} */
  const unlocked = new Map();
  for (const ach of Object.values(achievements)) {
    const when = ach.DateEarnedHardcore || ach.DateEarned;
    if (when) unlocked.set(String(ach.ID), toIso(when));
  }
  return unlocked;
}

/** RA devuelve fechas como "2024-03-01 21:14:07" (UTC). @param {string} value */
function toIso(value) {
  const parsed = new Date(`${String(value).replace(' ', 'T')}Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/** Comprueba usuario + clave. Se usa desde Ajustes. */
export async function testCredentials() {
  const consoles = await getConsoles();
  if (consoles.length === 0) throw new ProviderError(`${NAME} no devolvió ninguna consola.`, 502, NAME);
  return true;
}
