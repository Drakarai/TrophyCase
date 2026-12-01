import { fetchJson, ProviderError, cached } from '../http.js';
import { deleteCache, readCache, writeCache } from '../store.js';
import { getCredentials } from '../config.js';

/**
 * Trofeos de PlayStation.
 *
 * Aviso importante: Sony **no tiene una API pública** de trofeos. Esto habla
 * con los mismos endpoints que usa su aplicación móvil, que es lo que hacen
 * también PSNProfiles, Exophase y la librería `psn-api`. No están
 * documentados y Sony los puede cambiar sin avisar.
 *
 * La consecuencia práctica es el NPSSO: un identificador de sesión que se saca
 * a mano del navegador (Ajustes lo explica paso a paso) y que **caduca cada dos
 * meses más o menos**. Cuando caduca hay que volver a pegarlo; no hay forma de
 * renovarlo solo porque no existe un usuario/clave de API que dar.
 *
 * A cambio hay una ventaja sobre RetroAchievements: la lista de trofeos de
 * PSN ya viene con **todos tus juegos jugados**, así que enlazar un juego es
 * elegirlo de tu propia lista en vez de buscar a ciegas en un catálogo.
 */

const NAME = 'PlayStation';
const AUTH = 'https://ca.account.sony.com/api/authz/v3/oauth';
const API = 'https://m.np.playstation.com/api';

// Credenciales de la aplicación móvil oficial de PlayStation. No son secretas
// —van dentro del propio apk— y son las que usa todo el mundo para esto.
const CLIENT_ID = '09515159-7237-4370-9b40-3806e67c0891';
const CLIENT_SECRET = 'ucPjka5tntB2KqsP';
const REDIRECT_URI = 'com.scee.psxandroid.scecompcall://redirect';
const SCOPE = 'psn:mobile.v2.core psn:clientapp';

const CLAVE_TOKEN = 'psn:token';
const TITULOS_TTL = 15 * 60 * 1000; // tu lista de juegos cambia poco en una tarde
const CATALOGO_TTL = 30 * 24 * 60 * 60 * 1000; // los trofeos de un juego no cambian nunca

/** Cuánto se le resta a la caducidad del token para no apurar. */
const MARGEN_TOKEN = 60 * 1000;

const CADUCADO =
  'Tu sesión de PlayStation ha caducado. Vuelve a Ajustes y pega un NPSSO nuevo: ' +
  'entra en playstation.com, y con la sesión abierta visita ' +
  'https://ca.account.sony.com/api/v1/ssocookie.';

async function npsso() {
  const { playstationNpsso } = await getCredentials();
  if (!playstationNpsso) {
    throw new ProviderError(
      'Falta tu NPSSO de PlayStation. Ajustes explica cómo sacarlo en tres pasos.',
      400,
      NAME,
    );
  }
  return playstationNpsso;
}

/**
 * Paso 1: el NPSSO vale como cookie de sesión en la pantalla de autorización.
 * No devuelve cuerpo: la respuesta es un 302 con el código en la cabecera
 * `Location`, así que hay que pedirla sin seguir la redirección.
 */
async function pedirCodigo(cookie) {
  const query = new URLSearchParams({
    access_type: 'offline',
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: SCOPE,
  });
  let res;
  try {
    res = await fetch(`${AUTH}/authorize?${query}`, {
      method: 'GET',
      redirect: 'manual',
      headers: { Cookie: `npsso=${cookie}` },
    });
  } catch (err) {
    throw new ProviderError(`No se pudo conectar con PlayStation: ${err.message}`, 502, NAME);
  }

  const destino = res.headers.get('location') ?? '';
  const codigo = destino.includes('?') ? new URLSearchParams(destino.split('?')[1]).get('code') : null;
  if (!codigo) {
    // Sin código sólo hay dos posibilidades: el NPSSO está mal escrito o ya no
    // vale. Las dos se arreglan igual, así que se dice lo mismo.
    throw new ProviderError(CADUCADO, 401, NAME);
  }
  return codigo;
}

/** Paso 2: cambiar el código por un token de acceso. */
async function pedirToken(codigo) {
  const cuerpo = new URLSearchParams({
    code: codigo,
    redirect_uri: REDIRECT_URI,
    grant_type: 'authorization_code',
    token_format: 'jwt',
  });
  let res;
  let texto;
  try {
    res = await fetch(`${AUTH}/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64')}`,
      },
      body: cuerpo.toString(),
    });
    texto = await res.text();
  } catch (err) {
    throw new ProviderError(`No se pudo conectar con PlayStation: ${err.message}`, 502, NAME);
  }
  if (!res.ok) throw new ProviderError(CADUCADO, res.status === 400 || res.status === 401 ? 401 : 502, NAME);

  let datos;
  try {
    datos = JSON.parse(texto);
  } catch {
    throw new ProviderError('PlayStation devolvió una respuesta que no es JSON.', 502, NAME);
  }
  if (!datos?.access_token) throw new ProviderError(CADUCADO, 401, NAME);
  return {
    token: String(datos.access_token),
    // Suele durar una hora. Si no lo dice, se asume poco y se renueva antes.
    duracion: Math.max((Number(datos.expires_in) || 3600) * 1000 - MARGEN_TOKEN, 60_000),
  };
}

/**
 * El token de acceso, guardado en la caché de la base de datos: en la nube cada
 * petición puede caer en un proceso recién arrancado, y sin esto habría dos
 * viajes de más a Sony en cada una.
 */
async function accessToken() {
  const guardado = await readCache(CLAVE_TOKEN).catch(() => null);
  if (typeof guardado === 'string' && guardado) return guardado;
  const { token, duracion } = await pedirToken(await pedirCodigo(await npsso()));
  await writeCache(CLAVE_TOKEN, token, duracion).catch(() => {
    /* sin caché se pide otro token la próxima vez: molesta, pero funciona */
  });
  return token;
}

/**
 * Una llamada a la API de trofeos. Si el token ha caducado antes de tiempo se
 * tira y se reintenta una vez con uno nuevo.
 * @param {string} ruta @param {Record<string, string|number>} [params]
 */
async function llamar(ruta, params = {}) {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
  }
  const url = `${API}${ruta}${query.toString() ? `?${query}` : ''}`;

  for (let intento = 0; intento < 2; intento += 1) {
    const token = await accessToken();
    try {
      return await fetchJson(url, {
        provider: NAME,
        headers: { Authorization: `Bearer ${token}`, 'Accept-Language': 'es-ES' },
      });
    } catch (err) {
      const caducado = err instanceof ProviderError && (err.status === 401 || err.status === 403);
      if (!caducado || intento === 1) throw err;
      await deleteCache(CLAVE_TOKEN);
    }
  }
  throw new ProviderError(CADUCADO, 401, NAME);
}

/** Los trofeos van por rangos, no por puntos. */
function tier(valor) {
  const t = String(valor ?? '').toLowerCase();
  return ['bronze', 'silver', 'gold', 'platinum'].includes(t) ? t : null;
}

/** El porcentaje de jugadores que lo tiene viene como texto ("12.3"). */
function porcentaje(valor) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

/**
 * Todos los juegos de PlayStation en los que has ganado algún trofeo.
 * La API los pagina de 800 en 800.
 */
export function listTitles() {
  return cached('psn:titles', TITULOS_TTL, async () => {
    /** @type {Array<any>} */
    const titulos = [];
    let offset = 0;
    // Tope de seguridad: 4000 juegos es más de lo que nadie tiene, y evita un
    // bucle infinito si algún día la paginación cambia de forma.
    while (titulos.length < 4000) {
      const datos = await llamar('/trophy/v1/users/me/trophyTitles', { limit: 800, offset });
      const tanda = Array.isArray(datos?.trophyTitles) ? datos.trophyTitles : [];
      for (const t of tanda) {
        if (!t?.npCommunicationId) continue;
        titulos.push({
          npCommunicationId: String(t.npCommunicationId),
          npServiceName: String(t.npServiceName ?? 'trophy'),
          title: String(t.trophyTitleName ?? ''),
          platform: String(t.trophyTitlePlatform ?? ''),
          icon: typeof t.trophyTitleIconUrl === 'string' ? t.trophyTitleIconUrl : null,
          defined: contar(t.definedTrophies),
          earned: contar(t.earnedTrophies),
          progress: Number(t.progress) || 0,
          lastPlayed: t.lastUpdatedDateTime ? String(t.lastUpdatedDateTime) : null,
        });
      }
      const total = Number(datos?.totalItemCount);
      offset += tanda.length;
      if (tanda.length === 0 || (Number.isFinite(total) && offset >= total)) break;
    }
    return titulos;
  });
}

function contar(grupo) {
  const g = grupo && typeof grupo === 'object' ? grupo : {};
  const n = (v) => Number(v) || 0;
  return {
    bronze: n(g.bronze),
    silver: n(g.silver),
    gold: n(g.gold),
    platinum: n(g.platinum),
    total: n(g.bronze) + n(g.silver) + n(g.gold) + n(g.platinum),
  };
}

/** Normaliza un título para comparar: sin acentos, sin puntuación. */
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
 * Busca entre TUS juegos de PlayStation. Sin término devuelve la lista entera
 * ordenada por lo último que jugaste, que es lo que casi siempre buscas.
 * @param {string} term @param {{limit?: number}} [opts]
 */
export async function searchTitles(term, opts = {}) {
  const limit = opts.limit ?? 40;
  const todos = await listTitles();
  const needle = normalise(term);

  const porFecha = (a, b) => String(b.lastPlayed ?? '').localeCompare(String(a.lastPlayed ?? ''));
  if (!needle) return [...todos].sort(porFecha).slice(0, limit);

  const hits = [];
  for (const juego of todos) {
    const heno = normalise(juego.title);
    if (!heno.includes(needle)) continue;
    hits.push({ ...juego, score: heno === needle ? 0 : heno.startsWith(needle) ? 1 : 2 });
  }
  hits.sort((a, b) => a.score - b.score || porFecha(a, b));
  return hits.slice(0, limit).map(({ score, ...resto }) => resto);
}

/**
 * El catálogo de trofeos de un juego, en el formato interno.
 * @param {string} npCommunicationId @param {string} [npServiceName]
 */
export async function getTrophies(npCommunicationId, npServiceName = 'trophy') {
  const datos = await cached(
    `psn:trophies:${npCommunicationId}:${npServiceName}`,
    CATALOGO_TTL,
    () =>
      llamar(`/trophy/v1/npCommunicationIds/${encodeURIComponent(npCommunicationId)}/trophyGroups/all/trophies`, {
        npServiceName,
      }),
  );
  const lista = Array.isArray(datos?.trophies) ? datos.trophies : [];
  return lista.map((t, index) => ({
    externalId: String(t.trophyId ?? index),
    name: String(t.trophyName ?? `Trofeo ${index + 1}`),
    description: String(t.trophyDetail ?? ''),
    icon: typeof t.trophyIconUrl === 'string' ? t.trophyIconUrl : null,
    iconLocked: null,
    points: null,
    tier: tier(t.trophyType),
    hidden: Boolean(t.trophyHidden),
    rarity: porcentaje(t.trophyEarnedRate),
    source: 'playstation',
    // El platino va el primero: es el que resume el juego.
    order: tier(t.trophyType) === 'platinum' ? -1 : index,
  }))
    .sort((a, b) => a.order - b.order)
    .map((t, index) => ({ ...t, order: index }));
}

/**
 * Qué trofeos tienes ya de ese juego.
 * @param {string} npCommunicationId @param {string} [npServiceName]
 * @returns {Promise<Map<string, string|null>>} externalId -> fecha ISO
 */
export async function getPlayerProgress(npCommunicationId, npServiceName = 'trophy') {
  const datos = await llamar(
    `/trophy/v1/users/me/npCommunicationIds/${encodeURIComponent(npCommunicationId)}/trophyGroups/all/trophies`,
    { npServiceName },
  );
  /** @type {Map<string, string|null>} */
  const conseguidos = new Map();
  for (const t of Array.isArray(datos?.trophies) ? datos.trophies : []) {
    if (!t?.earned) continue;
    const cuando = t.earnedDateTime ? new Date(String(t.earnedDateTime)) : null;
    conseguidos.set(
      String(t.trophyId),
      cuando && !Number.isNaN(cuando.getTime()) ? cuando.toISOString() : null,
    );
  }
  return conseguidos;
}

/**
 * «PT228H56M33S» → minutos. Es el formato ISO 8601 en el que Sony da el tiempo
 * de juego.
 * @param {unknown} valor
 */
export function minutosDeDuracion(valor) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(String(valor ?? ''));
  if (!m) return null;
  const [, d, h, min, seg] = m.map((x) => Number(x) || 0);
  const total = Math.round(d * 1440 + h * 60 + min + seg / 60);
  return total > 0 ? total : null;
}

/** Tus juegos de PS4 y PS5 con su tiempo jugado, tal como los da Sony. */
function listarJugados() {
  return cached('psn:jugados', TITULOS_TTL, async () => {
    /** @type {Array<{titleId: string, name: string, minutos: number}>} */
    const jugados = [];
    let offset = 0;
    while (jugados.length < 2000) {
      const datos = await llamar('/gamelist/v2/users/me/titles', {
        categories: 'ps4_game,ps5_native_game',
        limit: 200,
        offset,
      });
      const tanda = Array.isArray(datos?.titles) ? datos.titles : [];
      for (const t of tanda) {
        const minutos = minutosDeDuracion(t?.playDuration);
        if (!t?.titleId || !minutos) continue;
        jugados.push({ titleId: String(t.titleId), name: String(t.name ?? ''), minutos });
      }
      const total = Number(datos?.totalItemCount);
      offset += tanda.length;
      if (tanda.length === 0 || (Number.isFinite(total) && offset >= total)) break;
    }
    return jugados;
  });
}

/**
 * Qué lista de trofeos (npCommunicationId) corresponde a cada juego de tu
 * lista de jugados. Sony los identifica con códigos distintos —el juego por su
 * «CUSA…/PPSA…» y los trofeos por su «NPWR…»— y sólo da la traducción de cinco
 * en cinco.
 * @param {string[]} titleIds
 */
async function traducirTitulos(titleIds) {
  /** @type {Map<string, string>} titleId -> npCommunicationId */
  const traduccion = new Map();
  for (let i = 0; i < titleIds.length; i += 5) {
    const tanda = titleIds.slice(i, i + 5);
    const datos = await llamar('/trophy/v1/users/me/titles/trophyTitles', { npTitleIds: tanda.join(',') });
    for (const t of Array.isArray(datos?.titles) ? datos.titles : []) {
      const np = t?.trophyTitles?.[0]?.npCommunicationId;
      if (t?.npTitleId && np) traduccion.set(String(t.npTitleId), String(np));
    }
  }
  return traduccion;
}

/**
 * Cuánto has jugado a cada juego, por su lista de trofeos.
 *
 * Primero se emparejan por nombre (el del juego y el de su lista de trofeos
 * casi siempre coinciden) y sólo lo que no case se pregunta a Sony, que es más
 * lento. Sony sólo cuenta el tiempo de PS4 y PS5.
 *
 * @param {string[]} buscados los npCommunicationId que interesan
 * @returns {Promise<Map<string, number>>} npCommunicationId -> minutos
 */
export async function getPlaytimes(buscados) {
  const quiero = new Set(buscados);
  /** @type {Map<string, number>} */
  const resultado = new Map();
  if (quiero.size === 0) return resultado;

  const [jugados, titulos] = await Promise.all([listarJugados(), listTitles()]);
  const porNombre = new Map();
  for (const t of titulos) {
    if (quiero.has(t.npCommunicationId)) porNombre.set(normalise(t.title), t.npCommunicationId);
  }

  const sinCasar = [];
  for (const juego of jugados) {
    const np = porNombre.get(normalise(juego.name));
    if (np) resultado.set(np, Math.max(resultado.get(np) ?? 0, juego.minutos));
    else sinCasar.push(juego);
  }

  // Lo que falte, preguntando a Sony; con tope, que son llamadas de cinco en cinco.
  if (resultado.size < quiero.size && sinCasar.length > 0) {
    const traduccion = await cached(
      `psn:traduccion:${sinCasar.slice(0, 60).map((j) => j.titleId).join(',')}`,
      TITULOS_TTL,
      async () => Object.fromEntries(await traducirTitulos(sinCasar.slice(0, 60).map((j) => j.titleId))),
    );
    for (const juego of sinCasar) {
      const np = traduccion[juego.titleId];
      if (np && quiero.has(np)) resultado.set(np, Math.max(resultado.get(np) ?? 0, juego.minutos));
    }
  }
  return resultado;
}

/** Comprueba el NPSSO. Se usa desde Ajustes. */
export async function testCredentials() {
  await deleteCache(CLAVE_TOKEN);
  const perfil = await llamar('/userProfile/v1/internal/users/me/profiles');
  const nombre = perfil?.onlineId ? String(perfil.onlineId) : null;
  const titulos = await listTitles().catch(() => []);
  return { onlineId: nombre, juegos: titulos.length };
}
