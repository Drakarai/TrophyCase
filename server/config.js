import { promises as fs } from 'node:fs';
import path from 'node:path';
import { readSettings } from './store.js';

/**
 * Las credenciales pueden venir de dos sitios: la pantalla de Ajustes de la app
 * (data/settings.json) o el fichero .env. Manda Ajustes, porque es lo último
 * que has tocado tú.
 */

/** Cargador de .env mínimo; no merece una dependencia para esto. */
export async function loadDotEnv() {
  const file = path.resolve(process.cwd(), '.env');
  let raw;
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch {
    return;
  }
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (value && process.env[key] === undefined) process.env[key] = value;
  }
}

/**
 * Cada credencial: clave en settings.json <-> variable de entorno.
 * `secret: true` significa que nunca se devuelve en claro por la API.
 */
export const CREDENTIALS = [
  { key: 'steamgriddbApiKey', env: 'STEAMGRIDDB_API_KEY', secret: true },
  { key: 'steamApiKey', env: 'STEAM_API_KEY', secret: true },
  { key: 'steamId', env: 'STEAM_ID', secret: false },
  { key: 'retroAchievementsUsername', env: 'RETROACHIEVEMENTS_USERNAME', secret: false },
  { key: 'retroAchievementsApiKey', env: 'RETROACHIEVEMENTS_API_KEY', secret: true },
  { key: 'playstationNpsso', env: 'PLAYSTATION_NPSSO', secret: true },
  { key: 'igdbClientId', env: 'IGDB_CLIENT_ID', secret: true },
  { key: 'igdbClientSecret', env: 'IGDB_CLIENT_SECRET', secret: true },
];

/**
 * Preferencias tuyas, no credenciales: no vienen del entorno ni se enmascaran,
 * y viajan al navegador tal cual.
 */
export const PREFERENCIAS = [
  // Cuántos juegos quieres pasarte este año. 0 o vacío = sin objetivo.
  { key: 'objetivoAnual', tipo: 'numero', max: 999 },
];

/** @returns {Promise<Record<string, string>>} */
export async function getCredentials() {
  const stored = await readSettings();
  /** @type {Record<string, string>} */
  const out = {};
  for (const { key, env } of CREDENTIALS) {
    const value = stored[key] ?? process.env[env] ?? '';
    out[key] = typeof value === 'string' ? value.trim() : '';
  }
  return out;
}

/**
 * Qué integraciones están listas para usarse. Lo consume la UI para enseñar
 * avisos útiles en vez de fallar en silencio.
 */
export async function getProviderStatus() {
  const c = await getCredentials();
  return {
    steamgriddb: Boolean(c.steamgriddbApiKey),
    steam: Boolean(c.steamApiKey),
    steamProgress: Boolean(c.steamApiKey && c.steamId),
    retroachievements: Boolean(c.retroAchievementsUsername && c.retroAchievementsApiKey),
    playstation: Boolean(c.playstationNpsso),
    igdb: Boolean(c.igdbClientId && c.igdbClientSecret),
  };
}

/** Vista de los ajustes apta para mandar al navegador (sin secretos en claro). */
export async function getSafeSettings() {
  const stored = await readSettings();
  const creds = await getCredentials();
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const { key, env, secret } of CREDENTIALS) {
    const value = creds[key];
    out[key] = secret ? maskSecret(value) : value;
    out[`${key}FromEnv`] = !stored[key] && Boolean(process.env[env]);
  }
  /** @type {Record<string, unknown>} */
  const prefs = {};
  for (const { key, tipo } of PREFERENCIAS) {
    const bruto = stored[key];
    prefs[key] = tipo === 'numero' ? Number(bruto) || 0 : (bruto ?? '');
  }
  return { credentials: out, preferences: prefs, providers: await getProviderStatus() };
}

/** @param {string} value */
function maskSecret(value) {
  if (!value) return '';
  if (value.length <= 8) return '•'.repeat(value.length);
  return `${value.slice(0, 3)}${'•'.repeat(Math.max(4, value.length - 6))}${value.slice(-3)}`;
}
