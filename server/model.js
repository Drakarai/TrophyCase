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

// `gridThumb` no es una imagen que elijas: es la versión pequeña de `grid`,
// para que la estantería no se descargue carátulas de 600×900 a 140 px.
const ART_KEYS = ['grid', 'gridThumb', 'hero', 'logo', 'icon'];

const parseUrl = (value) => (typeof value === 'string' && /^https?:\/\//.test(value) ? value : null);

/** Juego de imágenes completo, con hueco para las cuatro. Para dar de alta. */
function parseArt(value) {
  /** @type {Record<string, string|null>} */
  const art = { grid: null, gridThumb: null, hero: null, logo: null, icon: null };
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

const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);

/**
 * El aspecto propio de UNA de las veces que te pasaste un juego: su nombre y
 * sus imágenes. Sirve para los recopilatorios —Sonic X Shadow Generations son
 * dos juegos en uno— y para cualquier partida que quieras distinguir.
 * Lo que no tenga se toma del juego.
 *
 * Devuelve `null` si no hay nada propio, para que lo vacío no ocupe sitio.
 * @param {unknown} value
 */
export function parseAspecto(value) {
  if (!value || typeof value !== 'object') return null;
  const v = /** @type {any} */ (value);
  const titulo = typeof v.titulo === 'string' && v.titulo.trim() ? v.titulo.trim().slice(0, 300) : null;
  /** @type {Record<string, string|null>} */
  const art = {};
  for (const key of ['grid', 'gridThumb', 'hero', 'logo']) art[key] = parseUrl(v.art?.[key]);
  const sgdbId = num(v.sgdbId);
  const conImagen = Object.values(art).some(Boolean);
  if (!titulo && !conImagen && !sgdbId) return null;
  return { titulo, art, sgdbId };
}

/**
 * Cambia sólo lo que venga del aspecto: `titulo`, `sgdbId` y las imágenes de
 * `art` que se manden. `null` en el aspecto entero lo borra.
 * @param {any} actual @param {any} cambio
 */
export function mezclarAspecto(actual, cambio) {
  if (cambio === null) return null;
  if (!cambio || typeof cambio !== 'object') return actual ?? null;
  const base = actual ?? { titulo: null, art: {}, sgdbId: null };
  return parseAspecto({
    titulo: 'titulo' in cambio ? cambio.titulo : base.titulo,
    sgdbId: 'sgdbId' in cambio ? cambio.sgdbId : base.sgdbId,
    art: { ...base.art, ...(cambio.art && typeof cambio.art === 'object' ? cambio.art : {}) },
  });
}
const txt = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/**
 * Enlaces que valen para el juego entero, da igual en qué plataforma te lo
 * jugaras: de dónde salen sus imágenes y quién sabe en qué consolas existe.
 */
function parseSources(value) {
  const src = value && typeof value === 'object' ? value : {};
  return {
    steamgriddbId: num(src.steamgriddbId),
    igdbId: num(src.igdbId),
  };
}

/** Los enlaces a servicios de logros, que sí son de UNA plataforma concreta. */
function parseEnlaces(src) {
  return {
    steamAppId: num(src?.steamAppId),
    retroAchievementsId: num(src?.retroAchievementsId),
    // PSN identifica cada juego con algo como «NPWR12345_00», y necesita saber
    // si es de PS5 (trophy2) o de PS3/PS4/Vita (trophy) para pedir sus trofeos.
    psnNpCommunicationId: txt(src?.psnNpCommunicationId, 40),
    psnServiceName: src?.psnServiceName === 'trophy2' ? 'trophy2' : src?.psnNpCommunicationId ? 'trophy' : null,
  };
}

const ORIGENES_TIEMPO = ['steam', 'playstation', 'manual'];
/** Tope de cordura: 100 000 horas son once años seguidos jugando. */
const MAX_MINUTOS = 6_000_000;

/**
 * Cuánto has jugado a una versión. Lo dan Steam y PlayStation; en el resto de
 * consolas, o si prefieres tu propia cuenta, se apunta a mano. Lo que pones a
 * mano manda: la sincronización no lo pisa.
 * @param {any} src
 */
export function parseTiempo(src) {
  const minutos = Number(src?.minutos);
  if (src?.minutos === null || src?.minutos === undefined || src?.minutos === '' || !Number.isFinite(minutos)) {
    return { minutos: null, minutosOrigen: null };
  }
  if (minutos < 0 || minutos > MAX_MINUTOS) {
    throw new ValidationError('Ese tiempo de juego no tiene sentido.');
  }
  return {
    minutos: Math.round(minutos),
    minutosOrigen: ORIGENES_TIEMPO.includes(src?.minutosOrigen) ? src.minutosOrigen : 'manual',
  };
}

/**
 * Las versiones de un juego: una por cada plataforma en la que te lo has
 * jugado. Cada una lleva sus propios trofeos y su propio enlace al servicio
 * que los da, porque los logros de Steam y los de PS4 del mismo juego no son
 * los mismos ni se llevan el mismo progreso.
 *
 * La plataforma hace de identificador: jugártelo dos veces en PS4 es la misma
 * versión, y ahí es donde tiene sentido que el progreso se siga actualizando.
 * La primera de la lista es la principal, la que da nombre al juego.
 *
 * @param {unknown} value
 * @param {string} [plataformaBase] con qué rellenar si no viene ninguna
 */
export function parseVersiones(value, plataformaBase) {
  const entradas = Array.isArray(value) ? value : [];
  /** @type {Map<string, any>} */
  const porPlataforma = new Map();
  for (const entrada of entradas) {
    const plataforma = entrada?.platform;
    if (typeof plataforma !== 'string' || !isPlatform(plataforma)) continue;
    // Si se cuela repetida, mandan los datos de la primera.
    if (porPlataforma.has(plataforma)) continue;
    porPlataforma.set(plataforma, { platform: plataforma, ...parseEnlaces(entrada), ...parseTiempo(entrada) });
  }
  if (porPlataforma.size === 0 && plataformaBase) {
    porPlataforma.set(plataformaBase, { platform: plataformaBase, ...parseEnlaces(null), ...parseTiempo(null) });
  }
  return [...porPlataforma.values()].slice(0, 20);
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
export function parseReplays(value, plataformaBase) {
  if (!Array.isArray(value)) return [];
  return value
    .map((entrada) => ({
      year: parseYear(entrada?.year),
      date: parseDate(entrada?.date),
      // Cómo fue esa vez. La reseña del juego es de él entero; esto es de esta
      // partida, que con tres rejugadas es lo que de verdad quieres apuntar.
      note: parseText(entrada?.note, 2000, 'La nota de la partida'),
      // En qué versión fue esta partida. Lo de antes de que existieran las
      // versiones cae en la principal, que es donde estaba.
      platform: isPlatform(entrada?.platform) ? entrada.platform : plataformaBase ?? null,
      // Su nombre e imágenes propios, si los tiene (los recopilatorios).
      aspecto: parseAspecto(entrada?.aspecto),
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
    beatenNote: parseText(body?.beatenNote, 2000, 'La nota de la partida'),
    aspectoPrimera: parseAspecto(body?.aspectoPrimera),
    replays: parseReplays(body?.replays, platform),
    replayingOn: null,
    art: parseArt(body?.art),
    sources: parseSources(body?.sources),
    // El alta puede traer ya los enlaces de la consola elegida (el asistente
    // los conoce), así que la versión principal se construye con ellos.
    versions: parseVersiones([{ platform, ...(body?.sources ?? {}) }, ...(body?.versions ?? [])], platform),
    trophies: [],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Rejugar un juego que ya te pasaste no es «volver a jugarlo» en el sentido de
 * los estados: sigue estando pasado y sigue ocupando su sitio en la estantería.
 * Lo único que hay de nuevo es que ahora mismo lo tienes entre manos, y en qué
 * plataforma, para que se vean subir los trofeos de esa versión.
 *
 * Sólo tiene sentido en un juego pasado: lo pendiente y lo que estás jugando
 * por primera vez ya se cuentan con el estado.
 *
 * @param {any} game @param {unknown} valor
 */
function ponerRejugando(game, valor) {
  if (valor === null || valor === undefined || valor === '' || valor === false) {
    game.replayingOn = null;
    return;
  }
  // `true` significa «aquí donde está»: la versión principal.
  const destino = valor === true ? game.versions[0].platform : valor;
  if (!isPlatform(destino)) throw new ValidationError('Esa plataforma no existe.');
  if (game.status !== 'beaten') {
    throw new ValidationError('Rejugar es para juegos que ya te has pasado.');
  }
  // Si es una plataforma nueva, su versión se crea aquí: así puedes traerte sus
  // logros y verlos subir mientras juegas.
  if (!game.versions.some((v) => v.platform === destino)) {
    game.versions = parseVersiones([...game.versions, { platform: destino }], game.platform);
  }
  game.replayingOn = destino;
}

/**
 * Cambiar «la consola del juego» es en realidad renombrar su versión
 * principal: lo que estaba archivado en PS4 pasa a estarlo en PS5, y con ello
 * sus trofeos y las veces que te lo pasaste en ella.
 *
 * @param {any} game @param {string} destino
 */
function cambiarPlataformaPrincipal(game, destino) {
  const origen = game.versions?.[0]?.platform ?? game.platform;
  if (destino === origen) return;
  if ((game.versions ?? []).some((v) => v.platform === destino)) {
    throw new ValidationError(
      `Ya tienes una versión de este juego en esa plataforma. Si quieres juntarlas, borra una primero.`,
    );
  }
  game.versions[0].platform = destino;
  game.platform = destino;
  if (game.replayingOn === origen) game.replayingOn = destino;
  for (const trofeo of game.trophies ?? []) {
    if (trofeo.platform === origen) trofeo.platform = destino;
  }
  for (const partida of game.replays ?? []) {
    if (partida.platform === origen) partida.platform = destino;
  }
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
  if ('status' in patch) {
    game.status = parseStatus(patch.status);
    // Dejar de estar pasado deja de ser una rejugada: lo que hay entonces es
    // una partida a secas, que es lo que dice el estado.
    if (game.status !== 'beaten') game.replayingOn = null;
  }
  if ('platform' in patch) cambiarPlataformaPrincipal(game, parsePlatform(patch.platform));
  if ('availablePlatforms' in patch) game.availablePlatforms = normalisePlatforms(patch.availablePlatforms);
  if ('review' in patch) game.review = parseText(patch.review, 20_000, 'La reseña');
  if ('rating' in patch) game.rating = parseRating(patch.rating);
  if ('favorite' in patch) game.favorite = Boolean(patch.favorite);
  if ('beatenAt' in patch) game.beatenAt = parseDate(patch.beatenAt);
  if ('beatenNote' in patch) game.beatenNote = parseText(patch.beatenNote, 2000, 'La nota de la partida');
  if ('aspectoPrimera' in patch) game.aspectoPrimera = mezclarAspecto(game.aspectoPrimera, patch.aspectoPrimera);
  if ('replays' in patch) game.replays = parseReplays(patch.replays, game.platform);
  if ('replayingOn' in patch) ponerRejugando(game, patch.replayingOn);
  if ('art' in patch) mergeArt(game.art, patch.art);
  if ('sources' in patch) game.sources = parseSources({ ...game.sources, ...patch.sources });
  if ('versions' in patch) {
    game.versions = parseVersiones(patch.versions, game.platform);
    game.platform = game.versions[0].platform;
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
    // De qué versión del juego es este trofeo: los de Steam y los de PS4 del
    // mismo juego conviven, pero cada uno en su pestaña.
    platform: isPlatform(raw?.platform) ? raw.platform : null,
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
  game.trophies ??= [];

  // Antes de que existieran las versiones, los enlaces a Steam, PSN y
  // RetroAchievements vivían sueltos en `sources` y el juego tenía una sola
  // plataforma. Eso es exactamente la versión principal, así que se traslada.
  const guardadas = Array.isArray(game.versions) ? game.versions : [];
  game.versions = parseVersiones(
    guardadas.length > 0 ? guardadas : [{ platform: game.platform, ...(game.sources ?? {}) }],
    game.platform,
  );
  game.sources = parseSources(game.sources);
  // La principal manda: la columna `platform` es la que ordena la estantería.
  if (game.versions[0]) game.platform = game.versions[0].platform;
  // Toda versión cuenta como plataforma disponible del juego.
  game.availablePlatforms = normalisePlatforms([
    ...game.availablePlatforms,
    ...game.versions.map((v) => v.platform),
  ]);

  game.replays = parseReplays(game.replays, game.platform);
  // Lo que apunte a una versión que ya no existe se recoloca en la principal,
  // que es donde estaría si nunca hubiera habido versiones.
  const existentes = new Set(game.versions.map((v) => v.platform));
  for (const partida of game.replays) {
    if (!existentes.has(partida.platform)) partida.platform = game.platform;
  }
  for (const trofeo of game.trophies) {
    if (!isPlatform(trofeo.platform) || !existentes.has(trofeo.platform)) trofeo.platform = game.platform;
  }

  // Una rejugada en curso apunta a una versión que exista y a un juego pasado.
  if (game.status !== 'beaten' || !existentes.has(game.replayingOn)) game.replayingOn = null;

  game.review ??= '';
  game.beatenNote ??= '';
  game.aspectoPrimera = parseAspecto(game.aspectoPrimera);
  game.favorite = Boolean(game.favorite);
  return game;
}
