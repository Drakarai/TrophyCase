import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

/**
 * Persistencia. Un único fichero JSON legible a mano: para una biblioteca
 * personal (cientos de juegos, miles de trofeos) sobra, y así puedes hacer
 * copia de seguridad con un simple copiar-pegar.
 *
 * Las escrituras van a un temporal y luego rename(), que es atómico, para que
 * un corte a media escritura no te deje el fichero a medias.
 */

const DATA_DIR = process.env.TROPHYCASE_DATA_DIR
  ? path.resolve(process.env.TROPHYCASE_DATA_DIR)
  : path.resolve(process.cwd(), 'data');

export const CACHE_DIR = path.join(DATA_DIR, 'cache');

const LIBRARY_FILE = path.join(DATA_DIR, 'library.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

const EMPTY_LIBRARY = { version: 1, games: [] };
const EMPTY_SETTINGS = { version: 1 };

/** @type {Map<string, {data: any, queue: Promise<any>}>} */
const files = new Map();

async function readJson(file, fallback) {
  try {
    const raw = await fs.readFile(file, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : structuredClone(fallback);
  } catch (err) {
    if (err.code === 'ENOENT') return structuredClone(fallback);
    if (err instanceof SyntaxError) {
      // No borres datos del usuario: aparta el fichero roto y sigue en blanco.
      const broken = `${file}.broken-${Date.now()}`;
      await fs.rename(file, broken).catch(() => {});
      console.error(`[store] ${path.basename(file)} ilegible, guardado como ${path.basename(broken)}`);
      return structuredClone(fallback);
    }
    throw err;
  }
}

async function writeJson(file, data) {
  const tmp = `${file}.tmp-${process.pid}`;
  await fs.writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  await fs.rename(tmp, file);
}

function slot(file) {
  let entry = files.get(file);
  if (!entry) {
    entry = { data: null, queue: Promise.resolve() };
    files.set(file, entry);
  }
  return entry;
}

async function load(file, fallback) {
  const entry = slot(file);
  if (entry.data === null) entry.data = await readJson(file, fallback);
  return entry.data;
}

/**
 * Aplica `mutator` sobre los datos y los persiste. Las llamadas se encolan, así
 * que dos peticiones simultáneas no pueden pisarse.
 * @template T
 * @param {string} file
 * @param {object} fallback
 * @param {(data: any) => T} mutator
 * @returns {Promise<T>}
 */
function update(file, fallback, mutator) {
  const entry = slot(file);
  const next = entry.queue.then(async () => {
    const data = await load(file, fallback);
    const result = mutator(data);
    await writeJson(file, data);
    return result;
  });
  // La cola no debe romperse si un mutator lanza.
  entry.queue = next.catch(() => {});
  return next;
}

export async function init() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await load(LIBRARY_FILE, EMPTY_LIBRARY);
  await load(SETTINGS_FILE, EMPTY_SETTINGS);
}

// --- Biblioteca ------------------------------------------------------------

/** @returns {Promise<any[]>} */
export async function listGames() {
  const lib = await load(LIBRARY_FILE, EMPTY_LIBRARY);
  return lib.games;
}

/** @param {string} id */
export async function getGame(id) {
  const games = await listGames();
  return games.find((g) => g.id === id) ?? null;
}

/** @param {any} game */
export function addGame(game) {
  return update(LIBRARY_FILE, EMPTY_LIBRARY, (lib) => {
    lib.games.push(game);
    return game;
  });
}

/**
 * @param {string} id
 * @param {(game: any) => void} mutator
 * @returns {Promise<any|null>} el juego actualizado, o null si no existe
 */
export function updateGame(id, mutator) {
  return update(LIBRARY_FILE, EMPTY_LIBRARY, (lib) => {
    const game = lib.games.find((g) => g.id === id);
    if (!game) return null;
    mutator(game);
    game.updatedAt = new Date().toISOString();
    return game;
  });
}

/** @param {string} id */
export function deleteGame(id) {
  return update(LIBRARY_FILE, EMPTY_LIBRARY, (lib) => {
    const i = lib.games.findIndex((g) => g.id === id);
    if (i === -1) return false;
    lib.games.splice(i, 1);
    return true;
  });
}

/** Reemplaza la biblioteca entera (importar copia de seguridad). @param {any[]} games */
export function replaceGames(games) {
  return update(LIBRARY_FILE, EMPTY_LIBRARY, (lib) => {
    lib.games = games;
    return lib.games.length;
  });
}

// --- Ajustes ---------------------------------------------------------------

export function readSettings() {
  return load(SETTINGS_FILE, EMPTY_SETTINGS);
}

/** @param {Record<string, unknown>} patch */
export function writeSettings(patch) {
  return update(SETTINGS_FILE, EMPTY_SETTINGS, (settings) => {
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === '') delete settings[key];
      else settings[key] = value;
    }
    return settings;
  });
}

export const newId = () => randomUUID();
export { DATA_DIR };
