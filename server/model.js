import { newId } from './store.js';
import { isPlatform, normalisePlatforms } from './platforms.js';

/**
 * Saneado de lo que llega del navegador. Todo lo que entra pasa por aquí, así
 * que el fichero de la biblioteca nunca se llena de basura.
 */

export class ValidationError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.status = 400;
  }
}

const MIN_YEAR = 1970;
const MAX_YEAR = 2100;

/** Nota de 0 a 5 en saltos de media estrella. `null` = sin puntuar. */
export function parseRating(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num)) throw new ValidationError('La nota tiene que ser un número.');
  if (num < 0 || num > 5) throw new ValidationError('La nota va de 0 a 5 estrellas.');
  const halves = Math.round(num * 2);
  if (Math.abs(halves / 2 - num) > 1e-9) {
    throw new ValidationError('La nota sólo admite estrellas enteras o medias (0, 0.5, 1, …, 5).');
  }
  return halves / 2;
}

/**
 * Año en que te lo pasaste. `null` significa «no me acuerdo»: hay juegos
 * antiguos de los que uno recuerda habérselos pasado pero no cuándo, y
 * obligarle a inventarse una fecha ensuciaría la estantería.
 */
export function parseYear(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num < MIN_YEAR || num > MAX_YEAR) {
    throw new ValidationError(`El año tiene que estar entre ${MIN_YEAR} y ${MAX_YEAR}, o quedarse en blanco.`);
  }
  return num;
}

/** Fecha YYYY-MM-DD, opcional. */
export function parseDate(value) {
  if (!value) return null;
  const text = String(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new ValidationError('La fecha debe ser AAAA-MM-DD.');
  const parsed = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) throw new ValidationError('Esa fecha no existe.');
  return text;
}

/**
 * En qué punto está el juego.
 *
 *  · `pending` — lo quieres jugar. Vive en su propio apartado, aparte de la
 *                estantería.
 *  · `playing` — lo estás jugando ahora. No tiene año ni nota todavía.
 *  · `beaten`  — pasado. Es el estado por defecto y el que ocupa la estantería
 *                por años.
 */
export const ESTADOS = ['pending', 'playing', 'beaten'];

export function parseStatus(value) {
  if (value === undefined || value === null || value === '') return 'beaten';
  if (!ESTADOS.includes(value)) throw new ValidationError('Ese estado de juego no existe.');
  return value;
}

export function parsePlatform(value) {
  if (typeof value !== 'string' || !isPlatform(value)) {
    throw new ValidationError('Tienes que elegir una consola o plataforma válida.');
  }
  return value;
}

function parseTitle(value) {
  const title = String(value ?? '').trim();
  if (!title) throw new ValidationError('El juego necesita un título.');
  if (title.length > 300) throw new ValidationError('Ese título es demasiado largo.');
  return title;
}

/** Texto libre opcional (la reseña). */
function parseText(value, max, label) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (text.length > max) throw new ValidationError(`${label} no puede pasar de ${max} caracteres.`);
  return text;
}

const ART_KEYS = ['grid', 'hero', 'logo', 'icon'];

const parseUrl = (value) => (typeof value === 'string' && /^https?:\/\//.test(value) ? value : null);

/** Juego de imágenes completo, con hueco para las cuatro. Para dar de alta. */
function parseArt(value) {
  /** @type {Record<string, string|null>} */
  const art = { grid: null, hero: null, logo: null, icon: null };
  if (!value || typeof value !== 'object') return art;
  for (const key of ART_KEYS) art[key] = parseUrl(value[key]);
  return art;
}

/**
 * Cambia SÓLO las imágenes que vengan en la petición.
 *
 * Esto no puede hacerse con parseArt: aquélla devuelve siempre las cuatro
 * claves, rellenando con null las que falten, así que fusionarla borraba las
 * otras tres cada vez que cambiabas una.
 *
 * @param {Record<string, string|null>} actual
 * @param {unknown} incoming
 */
function mergeArt(actual, incoming) {
  if (!incoming || typeof incoming !== 'object') return actual;
  for (const key of ART_KEYS) {
    if (key in incoming) actual[key] = parseUrl(incoming[key]);
  }
  return actual;
}

function parseSources(value) {
  const src = value && typeof value === 'object' ? value : {};
  const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
  const txt = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
  return {
    steamgriddbId: num(src.steamgriddbId),
    steamAppId: num(src.steamAppId),
    retroAchievementsId: num(src.retroAchievementsId),
    igdbId: num(src.igdbId),
    // PSN identifica cada juego con algo como «NPWR12345_00», y necesita saber
    // si es de PS5 (trophy2) o de PS3/PS4/Vita (trophy) para pedir sus trofeos.
    psnNpCommunicationId: txt(src.psnNpCommunicationId, 40),
    psnServiceName: src.psnServiceName === 'trophy2' ? 'trophy2' : src.psnNpCommunicationId ? 'trophy' : null,
  };
}

/**
 * Las veces que te has vuelto a pasar un juego, además de la primera.
 *
 * La primera vez sigue viviendo en `year` y `beatenAt`, que es lo que ya había;
 * aquí van sólo las siguientes. Así un juego rejugado aparece en todos los años
 * en los que te lo pasaste sin tener que duplicar el registro.
 *
 * @param {unknown} value
 */
export function parseReplays(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((entrada) => ({
      year: parseYear(entrada?.year),
      date: parseDate(entrada?.date),
    }))
    // De más antigua a más reciente, que es como se leen. Las que no tienen
    // año van al final: no se pueden situar en el tiempo.
    .sort(compararPartidas)
    .slice(0, 50);
}

/**
 * Ordena dos partidas de la más antigua a la más reciente.
 *
 * Sin año no se puede situar en el tiempo, pero que no te acuerdes ya dice
 * algo: si fuera reciente lo sabrías. Así que cuenta como la más antigua, no
 * como la más nueva.
 *
 * Dentro del mismo año, la que tiene día exacto va antes que la que sólo tiene
 * el año.
 *
 * Ojo: el cliente tiene una copia de esta función en VecesPasado.tsx; si
 * cambias el criterio, cámbialo también allí.
 *
 * @param {{year: number|null, date: string|null}} a
 * @param {{year: number|null, date: string|null}} b
 */
export function compararPartidas(a, b) {
  const anioA = a.year ?? Number.NEGATIVE_INFINITY;
  const anioB = b.year ?? Number.NEGATIVE_INFINITY;
  if (anioA !== anioB) return anioA - anioB;
  return String(a.date ?? '9999-99-99').localeCompare(String(b.date ?? '9999-99-99'));
}

/** Clave para ordenar títulos ignorando artículos y acentos. */
export function sortKey(title) {
  return String(title)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^(the|a|an|el|la|los|las|un|una)\s+/, '')
    .trim();
}

/**
 * Construye un juego nuevo a partir del cuerpo de la petición.
 * @param {any} body
 */
export function buildGame(body) {
  const now = new Date().toISOString();
  const title = parseTitle(body?.title);
  const platform = parsePlatform(body?.platform);
  return {
    id: newId(),
    title,
    sortKey: sortKey(title),
    year: parseYear(body?.year),
    status: parseStatus(body?.status),
    platform,
    // La consola elegida siempre cuenta como disponible, aunque la hayas
    // elegido a mano y ninguna fuente la mencionara.
    availablePlatforms: normalisePlatforms([...(body?.availablePlatforms ?? []), platform]),
    review: parseText(body?.review, 20_000, 'La reseña'),
    rating: parseRating(body?.rating),
    favorite: Boolean(body?.favorite),
    beatenAt: parseDate(body?.beatenAt),
    replays: parseReplays(body?.replays),
    art: parseArt(body?.art),
    sources: parseSources(body?.sources),
    trophies: [],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Aplica un cambio parcial sobre un juego existente.
 * @param {any} game
 * @param {any} patch
 */
export function applyPatch(game, patch) {
  if ('title' in patch) {
    game.title = parseTitle(patch.title);
    game.sortKey = sortKey(game.title);
  }
  if ('year' in patch) game.year = parseYear(patch.year);
  if ('status' in patch) game.status = parseStatus(patch.status);
  if ('platform' in patch) game.platform = parsePlatform(patch.platform);
  if ('availablePlatforms' in patch) game.availablePlatforms = normalisePlatforms(patch.availablePlatforms);
  if ('review' in patch) game.review = parseText(patch.review, 20_000, 'La reseña');
  if ('rating' in patch) game.rating = parseRating(patch.rating);
  if ('favorite' in patch) game.favorite = Boolean(patch.favorite);
  if ('beatenAt' in patch) game.beatenAt = parseDate(patch.beatenAt);
  if ('replays' in patch) game.replays = parseReplays(patch.replays);
  if ('art' in patch) mergeArt(game.art, patch.art);
  if ('sources' in patch) {
    const next = parseSources({ ...game.sources, ...patch.sources });
    game.sources = next;
  }
  // La plataforma elegida siempre debe figurar entre las disponibles.
  if (game.platform && !game.availablePlatforms.includes(game.platform)) {
    game.availablePlatforms = normalisePlatforms([...game.availablePlatforms, game.platform]);
  }
  return game;
}

const ORIGENES = ['steam', 'retroachievements', 'playstation', 'manual'];
const TIERS = ['bronze', 'silver', 'gold', 'platinum'];

/**
 * Normaliza un trofeo venido de un proveedor o creado a mano.
 * @param {any} raw
 * @param {number} index
 */
export function buildTrophy(raw, index = 0) {
  const url = (v) => (typeof v === 'string' && /^https?:\/\//.test(v) ? v : null);
  const name = String(raw?.name ?? '').trim();
  if (!name) throw new ValidationError('El trofeo necesita un nombre.');
  return {
    id: newId(),
    externalId: raw?.externalId != null ? String(raw.externalId) : null,
    name: name.slice(0, 300),
    description: String(raw?.description ?? '').slice(0, 2000),
    icon: url(raw?.icon),
    iconLocked: url(raw?.iconLocked),
    points: Number.isFinite(Number(raw?.points)) ? Number(raw.points) : null,
    hidden: Boolean(raw?.hidden),
    rarity: Number.isFinite(Number(raw?.rarity)) ? Number(raw.rarity) : null,
    // PlayStation no da puntos, da rangos: bronce, plata, oro y platino.
    tier: TIERS.includes(raw?.tier) ? raw.tier : null,
    unlocked: Boolean(raw?.unlocked),
    unlockedAt: raw?.unlockedAt ? String(raw.unlockedAt) : null,
    source: ORIGENES.includes(raw?.source) ? raw.source : 'manual',
    order: Number.isFinite(Number(raw?.order)) ? Number(raw.order) : index,
  };
}

/** Migra registros de versiones antiguas para que la UI nunca vea huecos. */
export function hydrateGame(game) {
  game.sortKey ??= sortKey(game.title ?? '');
  // Lo guardado antes de que existieran los estados es, por definición, pasado.
  game.status = ESTADOS.includes(game.status) ? game.status : 'beaten';
  game.availablePlatforms = normalisePlatforms(game.availablePlatforms);
  game.art = parseArt(game.art);
  game.sources = parseSources(game.sources);
  game.trophies ??= [];
  game.replays = parseReplays(game.replays);
  game.review ??= '';
  game.favorite = Boolean(game.favorite);
  return game;
}
