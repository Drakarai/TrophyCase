import { randomUUID } from 'node:crypto';
import { db, init as initDb } from './db.js';

/**
 * Acceso a los datos. Expone la misma forma que la versión de fichero JSON
 * —`updateGame(id, mutator)` y compañía— para que las rutas no tengan que
 * saber que por debajo ahora hay SQL.
 */

export const newId = () => randomUUID();

export function init() {
  return initDb();
}

// --- traducción entre filas y objetos --------------------------------------

const parseJson = (value, fallback) => {
  if (typeof value !== 'string') return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

function rowToGame(row) {
  return {
    id: row.id,
    title: row.title,
    sortKey: row.sort_key,
    // La columna es NOT NULL desde la primera versión y SQLite no deja
    // aflojarla sin reconstruir la tabla, así que «desconocido» se guarda como
    // 0 y se traduce aquí. Fuera de este fichero el año es number | null.
    year: Number(row.year) > 0 ? Number(row.year) : null,
    platform: row.platform,
    status: row.status ?? 'beaten',
    availablePlatforms: parseJson(row.available_platforms, []),
    review: row.review ?? '',
    rating: row.rating === null || row.rating === undefined ? null : Number(row.rating),
    favorite: Boolean(row.favorite),
    beatenAt: row.beaten_at ?? null,
    beatenNote: row.beaten_note ?? '',
    aspectoPrimera: parseJson(row.aspecto_primera, null),
    replays: parseJson(row.replays, []),
    replayingOn: row.replaying_on ?? null,
    art: parseJson(row.art, {}),
    sources: parseJson(row.sources, {}),
    versions: parseJson(row.versions, []),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    trophies: [],
  };
}

function rowToTrophy(row) {
  return {
    id: row.id,
    externalId: row.external_id ?? null,
    name: row.name,
    description: row.description ?? '',
    icon: row.icon ?? null,
    iconLocked: row.icon_locked ?? null,
    points: row.points === null || row.points === undefined ? null : Number(row.points),
    hidden: Boolean(row.hidden),
    rarity: row.rarity === null || row.rarity === undefined ? null : Number(row.rarity),
    unlocked: Boolean(row.unlocked),
    unlockedAt: row.unlocked_at ?? null,
    source: row.source,
    platform: row.platform ?? null,
    tier: row.tier ?? null,
    order: Number(row.sort_order),
  };
}

const gameColumns = [
  'id', 'title', 'sort_key', 'year', 'platform', 'status', 'available_platforms', 'review',
  'rating', 'favorite', 'beaten_at', 'beaten_note', 'replays', 'replaying_on', 'art', 'sources', 'versions',
  'created_at', 'updated_at', 'aspecto_primera',
];

const gameValues = (game) => [
  game.id,
  game.title,
  game.sortKey,
  game.year ?? 0,
  game.platform,
  game.status ?? 'beaten',
  JSON.stringify(game.availablePlatforms ?? []),
  game.review ?? '',
  game.rating ?? null,
  game.favorite ? 1 : 0,
  game.beatenAt ?? null,
  game.beatenNote ?? '',
  JSON.stringify(game.replays ?? []),
  game.replayingOn ?? null,
  JSON.stringify(game.art ?? {}),
  JSON.stringify(game.sources ?? {}),
  JSON.stringify(game.versions ?? []),
  game.createdAt,
  game.updatedAt,
  game.aspectoPrimera ? JSON.stringify(game.aspectoPrimera) : null,
];

const trophyValues = (trophy, gameId, index) => [
  trophy.id ?? newId(),
  gameId,
  trophy.externalId ?? null,
  trophy.name,
  trophy.description ?? '',
  trophy.icon ?? null,
  trophy.iconLocked ?? null,
  trophy.points ?? null,
  trophy.hidden ? 1 : 0,
  trophy.rarity ?? null,
  trophy.unlocked ? 1 : 0,
  trophy.unlockedAt ?? null,
  trophy.source ?? 'manual',
  trophy.platform ?? null,
  trophy.tier ?? null,
  Number.isFinite(trophy.order) ? trophy.order : index,
];

const INSERT_GAME = `INSERT INTO games (${gameColumns.join(', ')}) VALUES (${gameColumns.map(() => '?').join(', ')})`;
const UPSERT_GAME = `${INSERT_GAME} ON CONFLICT(id) DO UPDATE SET ${gameColumns
  .filter((c) => c !== 'id')
  .map((c) => `${c} = excluded.${c}`)
  .join(', ')}`;
const INSERT_TROPHY =
  `INSERT INTO trophies (id, game_id, external_id, name, description, icon, icon_locked,
     points, hidden, rarity, unlocked, unlocked_at, source, platform, tier, sort_order)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

// --- biblioteca ------------------------------------------------------------

/**
 * Todos los juegos con sus trofeos. Se leen las dos tablas de una vez y se
 * cosen en memoria: una consulta por juego sería mucho más lenta contra Turso,
 * que va por HTTP.
 */
export async function listGames() {
  await init();
  const [games, trophies] = await Promise.all([
    db().execute('SELECT * FROM games'),
    db().execute('SELECT * FROM trophies ORDER BY sort_order'),
  ]);
  const byId = new Map();
  const result = games.rows.map((row) => {
    const game = rowToGame(row);
    byId.set(game.id, game);
    return game;
  });
  for (const row of trophies.rows) {
    byId.get(row.game_id)?.trophies.push(rowToTrophy(row));
  }
  return result;
}

/** @param {string} id */
export async function getGame(id) {
  await init();
  const [games, trophies] = await Promise.all([
    db().execute({ sql: 'SELECT * FROM games WHERE id = ?', args: [id] }),
    db().execute({ sql: 'SELECT * FROM trophies WHERE game_id = ? ORDER BY sort_order', args: [id] }),
  ]);
  if (games.rows.length === 0) return null;
  const game = rowToGame(games.rows[0]);
  game.trophies = trophies.rows.map(rowToTrophy);
  return game;
}

/** @param {any} game */
export async function addGame(game) {
  await init();
  await db().execute({ sql: INSERT_GAME, args: gameValues(game) });
  return game;
}

/**
 * Lee el juego, deja que `mutator` lo cambie y lo vuelve a escribir entero.
 * Reescribir los trofeos de golpe cuesta un poco más que un UPDATE preciso,
 * pero mantiene las rutas legibles y estos son conjuntos pequeños.
 *
 * @param {string} id
 * @param {(game: any) => void} mutator
 * @returns {Promise<any|null>} el juego actualizado, o null si no existe
 */
export async function updateGame(id, mutator) {
  const game = await getGame(id);
  if (!game) return null;
  const before = JSON.stringify(game.trophies);
  mutator(game);
  game.updatedAt = new Date().toISOString();

  const statements = [{ sql: UPSERT_GAME, args: gameValues(game) }];
  // Los trofeos sólo se reescriben si de verdad han cambiado.
  if (JSON.stringify(game.trophies) !== before) {
    statements.push({ sql: 'DELETE FROM trophies WHERE game_id = ?', args: [id] });
    game.trophies.forEach((trophy, index) => {
      trophy.id ??= newId();
      statements.push({ sql: INSERT_TROPHY, args: trophyValues(trophy, id, index) });
    });
  }
  await db().batch(statements, 'write');
  return game;
}

/** @param {string} id */
export async function deleteGame(id) {
  await init();
  const result = await db().batch(
    [
      { sql: 'DELETE FROM trophies WHERE game_id = ?', args: [id] },
      { sql: 'DELETE FROM games WHERE id = ?', args: [id] },
    ],
    'write',
  );
  return Number(result.at(-1)?.rowsAffected ?? 0) > 0;
}

/** Sustituye la biblioteca entera (importar copia de seguridad). @param {any[]} games */
export async function replaceGames(games) {
  await init();
  const statements = [{ sql: 'DELETE FROM trophies', args: [] }, { sql: 'DELETE FROM games', args: [] }];
  for (const game of games) {
    statements.push({ sql: INSERT_GAME, args: gameValues(game) });
    (game.trophies ?? []).forEach((trophy, index) => {
      trophy.id ??= newId();
      statements.push({ sql: INSERT_TROPHY, args: trophyValues(trophy, game.id, index) });
    });
  }
  await db().batch(statements, 'write');
  return games.length;
}

// --- ajustes ---------------------------------------------------------------

export async function readSettings() {
  await init();
  const result = await db().execute('SELECT key, value FROM settings');
  return Object.fromEntries(result.rows.map((row) => [row.key, row.value]));
}

/** @param {Record<string, unknown>} patch */
export async function writeSettings(patch) {
  await init();
  const statements = [];
  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === '') {
      statements.push({ sql: 'DELETE FROM settings WHERE key = ?', args: [key] });
    } else {
      statements.push({
        sql: 'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        args: [key, String(value)],
      });
    }
  }
  if (statements.length > 0) await db().batch(statements, 'write');
  return readSettings();
}

// --- caché ------------------------------------------------------------------

/** @param {string} key */
export async function readCache(key) {
  await init();
  const result = await db().execute({
    sql: 'SELECT value FROM cache WHERE key = ? AND expires_at > ?',
    args: [key, Date.now()],
  });
  return result.rows.length > 0 ? parseJson(result.rows[0].value, null) : null;
}

/** Tira una entrada de la caché. Se usa con el token de PSN cuando caduca. @param {string} key */
export async function deleteCache(key) {
  await init();
  await db().execute({ sql: 'DELETE FROM cache WHERE key = ?', args: [key] });
}

/** @param {string} key @param {unknown} value @param {number} ttlMs */
export async function writeCache(key, value, ttlMs) {
  await init();
  await db().execute({
    sql: `INSERT INTO cache (key, value, expires_at) VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at`,
    args: [key, JSON.stringify(value), Date.now() + ttlMs],
  });
}
