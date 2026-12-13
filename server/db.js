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

function resolveConfig() {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  if (url) return { url, authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined };
  const dir = process.env.TROPHYCASE_DATA_DIR?.trim() || 'data';
  return { url: `file:${dir}/trophycase.db` };
}

/**
 * El cliente se elige según a dónde apuntemos:
 *
 *  · fichero local -> el cliente completo, que carga el binario nativo de
 *    SQLite (imprescindible para abrir un fichero del disco).
 *  · Turso         -> el cliente «web», que habla por HTTP y no toca nada
 *    nativo. En un entorno sin servidor eso importa: el binario nativo es lo
 *    que se suele quedar fuera al empaquetar la función, y entonces la app no
 *    arranca. Por HTTP no hay nada que empaquetar mal.
 */
async function createDbClient() {
  const config = resolveConfig();
  const { createClient } = config.url.startsWith('file:')
    ? await import('@libsql/client')
    : await import('@libsql/client/web');
  return createClient(config);
}

/** Sólo válido después de `await init()`. */
export function db() {
  if (!client) {
    throw new Error('La base de datos todavía no está lista: hay que esperar a init().');
  }
  return client;
}

/** ¿Estamos contra Turso o contra un fichero local? Se enseña en /api/health. */
export function describeDatabase() {
  return process.env.TURSO_DATABASE_URL ? 'turso' : 'sqlite-local';
}

const TABLAS = [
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
     status              TEXT NOT NULL DEFAULT 'beaten',
     available_platforms TEXT NOT NULL DEFAULT '[]',
     review              TEXT NOT NULL DEFAULT '',
     rating              REAL,
     favorite            INTEGER NOT NULL DEFAULT 0,
     beaten_at           TEXT,
     beaten_note         TEXT NOT NULL DEFAULT '',
     replays             TEXT NOT NULL DEFAULT '[]',
     replaying_on        TEXT,
     art                 TEXT NOT NULL DEFAULT '{}',
     sources             TEXT NOT NULL DEFAULT '{}',
     versions            TEXT NOT NULL DEFAULT '[]',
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
     platform    TEXT,
     sort_order  INTEGER NOT NULL DEFAULT 0
   )`,
  `CREATE TABLE IF NOT EXISTS cache (
     key        TEXT PRIMARY KEY,
     value      TEXT NOT NULL,
     expires_at INTEGER NOT NULL
   )`,
];

const INDICES = [
  `CREATE INDEX IF NOT EXISTS idx_games_year ON games(year)`,
  `CREATE INDEX IF NOT EXISTS idx_games_platform ON games(platform)`,
  `CREATE INDEX IF NOT EXISTS idx_games_status ON games(status)`,
  `CREATE INDEX IF NOT EXISTS idx_trophies_game ON trophies(game_id, sort_order)`,
  `CREATE INDEX IF NOT EXISTS idx_cache_expiry ON cache(expires_at)`,
];

/**
 * Columnas añadidas después de la primera versión. `CREATE TABLE IF NOT EXISTS`
 * no toca una tabla que ya existe, así que hay que añadirlas a mano — y sólo si
 * faltan, porque repetir un ALTER da error.
 */
const COLUMNAS_NUEVAS = [
  { tabla: 'games', columna: 'status', definicion: "TEXT NOT NULL DEFAULT 'beaten'" },
  { tabla: 'games', columna: 'replays', definicion: "TEXT NOT NULL DEFAULT '[]'" },
  // Las versiones de un juego: una por plataforma en la que te lo jugaste.
  { tabla: 'games', columna: 'versions', definicion: "TEXT NOT NULL DEFAULT '[]'" },
  // En qué plataforma lo estás rejugando ahora mismo, si lo estás haciendo.
  { tabla: 'games', columna: 'replaying_on', definicion: 'TEXT' },
  // Cómo fue la PRIMERA vez que te lo pasaste. Las siguientes llevan la suya
  // dentro de `replays`; ésta vive aquí porque la primera partida siempre ha
  // vivido en el propio juego (`year` / `beaten_at`).
  { tabla: 'games', columna: 'beaten_note', definicion: "TEXT NOT NULL DEFAULT ''" },
  // A qué versión pertenece cada trofeo. Vacío en lo de antes: se rellena al
  // leerlo con la plataforma del juego, que era la única que había.
  { tabla: 'trophies', columna: 'platform', definicion: 'TEXT' },
  // Bronce, plata, oro o platino (sólo PlayStation). Antes no se guardaba y se
  // perdía al escribir: la sincronización lo recupera del catálogo de Sony.
  { tabla: 'trophies', columna: 'tier', definicion: 'TEXT' },
  // El nombre y las imágenes propios de la primera vez que te pasaste el juego
  // (los de las siguientes van dentro de `replays`).
  { tabla: 'games', columna: 'aspecto_primera', definicion: 'TEXT' },
];

async function migrar() {
  for (const { tabla, columna, definicion } of COLUMNAS_NUEVAS) {
    const info = await db().execute(`PRAGMA table_info(${tabla})`);
    const existe = info.rows.some((fila) => String(fila.name) === columna);
    if (existe) continue;
    await db().execute(`ALTER TABLE ${tabla} ADD COLUMN ${columna} ${definicion}`);
    console.log(`[bd] añadida la columna ${tabla}.${columna}`);
  }
}

/** @type {Promise<void>|null} */
let ready = null;

/**
 * Crea el esquema si hace falta. En un entorno sin servidor cada invocación
 * arranca de cero, así que esto se llama en cada petición: la promesa se
 * memoriza para que sólo se ejecute una vez por instancia.
 */
export function init() {
  ready ??= (async () => {
    client = await createDbClient();
    for (const sentencia of TABLAS) await client.execute(sentencia);
    // Antes de los índices: alguno apunta a una columna añadida a posteriori.
    await migrar();
    for (const sentencia of INDICES) await client.execute(sentencia);
  })().catch((err) => {
    // Que un fallo puntual (base de datos caída al arrancar) no deje la
    // instancia inservible para siempre: el siguiente intento reintenta.
    ready = null;
    client = null;
    throw err;
  });
  return ready;
}
