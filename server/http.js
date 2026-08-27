import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { CACHE_DIR } from './store.js';

/** Error con código HTTP, para que las rutas puedan traducirlo tal cual. */
export class ProviderError extends Error {
  /** @param {string} message @param {number} status @param {string} [provider] */
  constructor(message, status = 502, provider = '') {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
    this.provider = provider;
  }
}

const DEFAULT_TIMEOUT_MS = 20_000;

/**
 * GET con tiempo límite y un reintento ante fallos pasajeros.
 * @param {string} url
 * @param {{headers?: Record<string,string>, timeout?: number, provider?: string, retries?: number}} [opts]
 */
export async function fetchJson(url, opts = {}) {
  const { headers = {}, timeout = DEFAULT_TIMEOUT_MS, provider = '', retries = 1 } = opts;
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json', ...headers },
        signal: controller.signal,
      });
      const text = await res.text();
      if (!res.ok) {
        // 4xx es culpa nuestra (clave mal, id inexistente): no tiene sentido reintentar.
        const message = describeHttpError(res.status, provider, text);
        if (res.status >= 400 && res.status < 500) throw new ProviderError(message, res.status, provider);
        throw new ProviderError(message, 502, provider);
      }
      try {
        return text ? JSON.parse(text) : null;
      } catch {
        throw new ProviderError(`${provider || 'El servicio'} devolvió una respuesta que no es JSON.`, 502, provider);
      }
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof ProviderError && err.status >= 400 && err.status < 500) throw err;
      lastError = err;
      if (attempt < retries) await sleep(400 * (attempt + 1));
    } finally {
      clearTimeout(timer);
    }
  }
  if (lastError?.name === 'AbortError') {
    throw new ProviderError(`${provider || 'El servicio'} tardó demasiado en responder.`, 504, provider);
  }
  if (lastError instanceof ProviderError) throw lastError;
  throw new ProviderError(
    `No se pudo conectar con ${provider || 'el servicio'}: ${lastError?.message ?? 'error desconocido'}`,
    502,
    provider,
  );
}

/** POST con cuerpo en texto plano (IGDB usa su propio lenguaje de consulta). */
export async function postText(url, body, opts = {}) {
  const { headers = {}, timeout = DEFAULT_TIMEOUT_MS, provider = '' } = opts;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { method: 'POST', headers, body, signal: controller.signal });
    const text = await res.text();
    if (!res.ok) throw new ProviderError(describeHttpError(res.status, provider, text), res.status >= 500 ? 502 : res.status, provider);
    return text ? JSON.parse(text) : null;
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    if (err.name === 'AbortError') throw new ProviderError(`${provider} tardó demasiado en responder.`, 504, provider);
    throw new ProviderError(`No se pudo conectar con ${provider}: ${err.message}`, 502, provider);
  } finally {
    clearTimeout(timer);
  }
}

/** @param {number} status @param {string} provider @param {string} body */
function describeHttpError(status, provider, body) {
  const who = provider || 'El servicio externo';
  if (status === 401 || status === 403) return `${who} rechazó la clave de API (${status}). Revísala en Ajustes.`;
  if (status === 404) return `${who} no encontró lo que se le pidió (404).`;
  if (status === 429) return `${who} ha limitado las peticiones (429). Espera un poco y reinténtalo.`;
  const snippet = body?.slice(0, 160).replace(/\s+/g, ' ').trim();
  return `${who} respondió ${status}${snippet ? `: ${snippet}` : ''}`;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- Caché en disco --------------------------------------------------------

/**
 * Caché sencilla en disco. La usan las listas enormes que casi nunca cambian
 * (el catálogo de juegos de RetroAchievements) para no machacar sus servidores.
 * @template T
 * @param {string} key
 * @param {number} maxAgeMs
 * @param {() => Promise<T>} produce
 * @returns {Promise<T>}
 */
export async function cached(key, maxAgeMs, produce) {
  const file = path.join(CACHE_DIR, `${createHash('sha1').update(key).digest('hex')}.json`);
  try {
    const stat = await fs.stat(file);
    if (Date.now() - stat.mtimeMs < maxAgeMs) {
      return JSON.parse(await fs.readFile(file, 'utf8'));
    }
  } catch {
    /* sin caché válida: se regenera */
  }
  const value = await produce();
  try {
    await fs.mkdir(CACHE_DIR, { recursive: true });
    await fs.writeFile(file, JSON.stringify(value), 'utf8');
  } catch (err) {
    console.warn(`[cache] no se pudo guardar ${key}: ${err.message}`);
  }
  return value;
}
