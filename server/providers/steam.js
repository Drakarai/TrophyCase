import { fetchJson, ProviderError, cached } from '../http.js';
import { getCredentials } from '../config.js';

/**
 * Logros oficiales de Steam.
 *
 * - El catálogo de logros sale de ISteamUserStats/GetSchemaForGame (necesita
 *   clave de la Steam Web API).
 * - Cuáles tienes desbloqueados sale de GetPlayerAchievements (necesita además
 *   tu SteamID64 y que tu perfil de juegos sea público).
 * - El porcentaje global sale de GetGlobalAchievementPercentagesForApp, que es
 *   público y no gasta clave.
 */

const NAME = 'Steam';
const API = 'https://api.steampowered.com';

async function requireKey() {
  const { steamApiKey } = await getCredentials();
  if (!steamApiKey) {
    throw new ProviderError(
      'Falta la clave de la Steam Web API. Consíguela en steamcommunity.com/dev/apikey y ponla en Ajustes.',
      400,
      NAME,
    );
  }
  return steamApiKey;
}

/**
 * Busca un appid por nombre usando el buscador de la tienda. No es una API
 * oficialmente documentada, así que se usa sólo como red de seguridad cuando
 * SteamGridDB no trae el appid.
 * @param {string} term
 */
export async function searchStoreApps(term) {
  const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(term)}&l=spanish&cc=ES`;
  try {
    const data = await fetchJson(url, { provider: NAME });
    const items = Array.isArray(data?.items) ? data.items : [];
    return items
      .filter((item) => Number.isFinite(Number(item?.id)))
      .map((item) => ({
        appId: Number(item.id),
        name: String(item.name ?? ''),
        image: typeof item.tiny_image === 'string' ? item.tiny_image : null,
      }));
  } catch {
    return [];
  }
}

/**
 * Catálogo de logros de un juego.
 * @param {number} appId
 * @returns {Promise<Array<object>>} trofeos en el formato interno, bloqueados
 */
export async function getAchievements(appId) {
  const key = await requireKey();
  const url = `${API}/ISteamUserStats/GetSchemaForGame/v2/?key=${key}&appid=${appId}&l=spanish`;
  const data = await fetchJson(url, { provider: NAME });
  const list = data?.game?.availableGameStats?.achievements;
  if (!Array.isArray(list) || list.length === 0) return [];

  const rarity = await getGlobalPercentages(appId);

  return list.map((ach, index) => ({
    externalId: String(ach.name ?? `ach-${index}`),
    name: String(ach.displayName || ach.name || `Logro ${index + 1}`),
    description: String(ach.description ?? ''),
    icon: typeof ach.icon === 'string' ? ach.icon : null,
    iconLocked: typeof ach.icongray === 'string' ? ach.icongray : null,
    points: null,
    hidden: ach.hidden === 1 || ach.hidden === true,
    rarity: rarity.get(String(ach.name)) ?? null,
    source: 'steam',
    order: index,
  }));
}

/**
 * Porcentaje de jugadores que tiene cada logro. Endpoint público; si falla,
 * simplemente nos quedamos sin el dato de rareza.
 * @param {number} appId
 * @returns {Promise<Map<string, number>>}
 */
async function getGlobalPercentages(appId) {
  const url = `${API}/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v0002/?gameid=${appId}&format=json`;
  try {
    const data = await fetchJson(url, { provider: NAME, retries: 0 });
    const list = data?.achievementpercentages?.achievements;
    if (!Array.isArray(list)) return new Map();
    return new Map(list.map((a) => [String(a.name), Number(a.percent)]));
  } catch {
    return new Map();
  }
}

/**
 * Qué logros tienes desbloqueados y cuándo.
 * @param {number} appId
 * @returns {Promise<Map<string, number|null>>} externalId -> epoch segundos
 */
export async function getPlayerProgress(appId) {
  const key = await requireKey();
  const { steamId } = await getCredentials();
  if (!steamId) {
    throw new ProviderError(
      'Falta tu SteamID64 en Ajustes: sin él no se puede saber qué logros tienes.',
      400,
      NAME,
    );
  }
  const url = `${API}/ISteamUserStats/GetPlayerAchievements/v1/?key=${key}&steamid=${steamId}&appid=${appId}&l=spanish`;
  let data;
  try {
    data = await fetchJson(url, { provider: NAME });
  } catch (err) {
    if (err instanceof ProviderError && (err.status === 400 || err.status === 403)) {
      throw new ProviderError(
        'Steam no deja leer tus logros de este juego. Comprueba el SteamID64 y que "Detalles del juego" esté en público en tu perfil.',
        400,
        NAME,
      );
    }
    throw err;
  }
  const list = data?.playerstats?.achievements;
  if (!Array.isArray(list)) return new Map();
  /** @type {Map<string, number|null>} */
  const unlocked = new Map();
  for (const ach of list) {
    if (ach?.achieved === 1) {
      const at = Number(ach.unlocktime);
      unlocked.set(String(ach.apiname), Number.isFinite(at) && at > 0 ? at : null);
    }
  }
  return unlocked;
}

/**
 * Cuánto has jugado a cada juego de tu biblioteca de Steam, en minutos.
 *
 * Sale de una sola llamada (GetOwnedGames) para la biblioteca entera, así que
 * sincronizar las horas de cien juegos cuesta lo mismo que de uno. Se guarda
 * diez minutos para que la sincronización de todos los juegos no la repita.
 * Necesita que «Detalles del juego» esté en público en tu perfil.
 *
 * @returns {Promise<Map<number, number>>} appid -> minutos
 */
export async function getOwnedPlaytimes() {
  const key = await requireKey();
  const { steamId } = await getCredentials();
  if (!steamId) {
    throw new ProviderError('Falta tu SteamID64 en Ajustes: sin él no se pueden leer tus horas.', 400, NAME);
  }
  const pares = await cached(`steam:playtime:${steamId}`, 10 * 60 * 1000, async () => {
    const url =
      `${API}/IPlayerService/GetOwnedGames/v1/?key=${key}&steamid=${steamId}` +
      '&include_played_free_games=1&skip_unvetted_apps=0';
    const data = await fetchJson(url, { provider: NAME });
    const juegos = Array.isArray(data?.response?.games) ? data.response.games : [];
    return juegos
      .map((j) => [Number(j?.appid), Number(j?.playtime_forever)])
      .filter(([appid, minutos]) => appid > 0 && Number.isFinite(minutos) && minutos > 0);
  });
  return new Map(pares);
}

/**
 * Cabecera del juego en la tienda. Sirve de reserva cuando SteamGridDB no
 * tiene imágenes para el juego.
 * @param {number} appId
 */
export function headerImage(appId) {
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`;
}

/** Comprueba que la clave funciona. Se usa desde Ajustes. */
export async function testCredentials() {
  const key = await requireKey();
  await cached(`steam-key-test:${key.slice(0, 6)}`, 60_000, async () => {
    // Half-Life 2: un appid que siempre existe y tiene logros.
    await fetchJson(`${API}/ISteamUserStats/GetSchemaForGame/v2/?key=${key}&appid=220`, { provider: NAME });
    return true;
  });
  return true;
}
