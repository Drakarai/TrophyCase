import { createClient } from '@libsql/client';

/**
 * Base de datos. Es SQLite en los dos sitios:
 *
 *  · en local, un fichero en `data/trophycase.db`
 *  · en la nube, Turso (que es SQLite servido por HTTP)
 *
 * El mismo código vale para ambos, así que puedes probarlo entero en tu
 * ordenador antes de desplegar nada.
 */

let client = null;

function resolveUrl() {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  if (url) return { url, authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined };
  const dir = process.env.TROPHYCASE_DATA_DIR?.trim() || 'data';
  return { url: `file:${dir}/trophycase.db` };
}

export function db() {
  if (!client) client = createClient(resolveUrl());
  return client;
}

/** ¿Estamos contra Turso o contra un fichero local? Se enseña en /api/health. */
export function describeDatabase() {
  return process.env.TURSO_DATABASE_URL ? 'turso' : 'sqlite-local';
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
     id            TEXT PRIMARY KEY,
     password_hash TEXT NOT NULL,
     salt          TEXT NOT NULL,
     created_at    TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS settings (
     key   TEXT PRIMARY KEY,
     value TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS games (
     id                  TEXT PRIMARY KEY,
     title               TEXT NOT NULL,
     sort_key            TEXT NOT NULL,
     year                INTEGER NOT NULL,
     platform            TEXT NOT NULL,
     available_platforms TEXT NOT NULL DEFAULT '[]',
     review              TEXT NOT NULL DEFAULT '',
     rating              REAL,
     favorite            INTEGER NOT NULL DEFAULT 0,
     beaten_at           TEXT,
     art                 TEXT NOT NULL DEFAULT '{}',
     sources             TEXT NOT NULL DEFAULT '{}',
     created_at          TEXT NOT NULL,
     updated_at          TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS trophies (
     id          TEXT PRIMARY KEY,
     game_id     TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
     external_id TEXT,
     name        TEXT NOT NULL,
     description TEXT NOT NULL DEFAULT '',
     icon        TEXT,
     icon_locked TEXT,
     points      INTEGER,
     hidden      INTEGER NOT NULL DEFAULT 0,
     rarity      REAL,
     unlocked    INTEGER NOT NULL DEFAULT 0,
     unlocked_at TEXT,
     source      TEXT NOT NULL DEFAULT 'manual',
     sort_order  INTEGER NOT NULL DEFAULT 0
   )`,
  `CREATE TABLE IF NOT EXISTS cache (
     key        TEXT PRIMARY KEY,
     value      TEXT NOT NULL,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_games_year ON games(year)`,
  `CREATE INDEX IF NOT EXISTS idx_games_platform ON games(platform)`,
  `CREATE INDEX IF NOT EXISTS idx_trophies_game ON trophies(game_id, sort_order)`,
  `CREATE INDEX IF NOT EXISTS idx_cache_expiry ON cache(expires_at)`,
];

/** @type {Promise<void>|null} */
let ready = null;

/**
 * Crea el esquema si hace falta. En un entorno sin servidor cada invocación
 * arranca de cero, así que esto se llama en cada petición: la promesa se
 * memoriza para que sólo se ejecute una vez por instancia.
 */
export function init() {
  ready ??= (async () => {
    for (const statement of SCHEMA) await db().execute(statement);
  })().catch((err) => {
    ready = null; // que un fallo puntual no deje la instancia inservible
    throw err;
  });
  return ready;
}
