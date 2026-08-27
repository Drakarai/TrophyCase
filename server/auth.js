import { pbkdf2, randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { db, init as initDb } from './db.js';
import { newId } from './store.js';

/**
 * Autenticación de un solo usuario: es tu diario, no una red social.
 *
 * · La contraseña se guarda como PBKDF2-SHA512 con sal propia. Nunca en claro.
 * · La sesión es una cookie firmada con HMAC, sin estado en el servidor, para
 *   que funcione en un entorno sin servidor donde no hay memoria compartida
 *   entre invocaciones.
 */

const pbkdf2Async = promisify(pbkdf2);

const ITERATIONS = 210_000;
const KEY_LENGTH = 64;
const DIGEST = 'sha512';

export const SESSION_COOKIE = 'trophycase_session';
const SESSION_DAYS = 60;

export class AuthError extends Error {
  /** @param {string} message @param {number} status */
  constructor(message, status = 401) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }
}

/**
 * Secreto con el que se firman las sesiones.
 *
 * Si defines AUTH_SECRET manda esa; si no, se genera una y se guarda en la
 * base de datos, que es persistente también en la nube. Por eso AUTH_SECRET es
 * opcional: sirve para poder rotarla o para compartirla entre dos despliegues.
 *
 * El INSERT es DO NOTHING y luego se relee a propósito: si dos arranques en
 * frío coinciden la primera vez, los dos acaban usando el mismo valor. Con un
 * DO UPDATE, el segundo pisaría al primero y tumbaría su sesión recién creada.
 */
async function sessionSecret() {
  const fromEnv = process.env.AUTH_SECRET?.trim();
  if (fromEnv) return fromEnv;
  await initDb();

  const read = async () => {
    const result = await db().execute({ sql: 'SELECT value FROM settings WHERE key = ?', args: ['_sessionSecret'] });
    return result.rows.length > 0 ? String(result.rows[0].value) : null;
  };

  const existing = await read();
  if (existing) return existing;

  await db().execute({
    sql: 'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING',
    args: ['_sessionSecret', randomBytes(32).toString('hex')],
  });
  const stored = await read();
  if (!stored) throw new AuthError('No se pudo preparar el secreto de sesión.', 500);
  return stored;
}

/** ¿Hay ya una contraseña puesta? Si no, la app pide crearla al entrar. */
export async function hasAccount() {
  await initDb();
  const result = await db().execute('SELECT COUNT(*) AS total FROM users');
  return Number(result.rows[0]?.total ?? 0) > 0;
}

/** @param {string} password */
async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const derived = await pbkdf2Async(password, salt, ITERATIONS, KEY_LENGTH, DIGEST);
  return { hash: derived.toString('hex'), salt };
}

/** @param {string} password */
function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new AuthError('La contraseña necesita al menos 8 caracteres.', 400);
  }
  if (password.length > 200) throw new AuthError('Esa contraseña es absurdamente larga.', 400);
}

/** Crea la cuenta. Sólo funciona la primera vez. @param {string} password */
export async function createAccount(password) {
  validatePassword(password);
  if (await hasAccount()) throw new AuthError('Esta instalación ya tiene una contraseña.', 409);
  const { hash, salt } = await hashPassword(password);
  await db().execute({
    sql: 'INSERT INTO users (id, password_hash, salt, created_at) VALUES (?, ?, ?, ?)',
    args: [newId(), hash, salt, new Date().toISOString()],
  });
  return issueSession();
}

/**
 * Freno a la fuerza bruta. El contador vive en la base de datos porque en un
 * entorno sin servidor cada petición puede caer en una instancia distinta, así
 * que no sirve de nada contar en memoria.
 */
const MAX_ATTEMPTS = 8;
const LOCKOUT_MS = 15 * 60 * 1000;

async function readAttempts() {
  const result = await db().execute({ sql: 'SELECT value FROM settings WHERE key = ?', args: ['_loginAttempts'] });
  if (result.rows.length === 0) return { count: 0, until: 0 };
  try {
    const parsed = JSON.parse(String(result.rows[0].value));
    return { count: Number(parsed.count) || 0, until: Number(parsed.until) || 0 };
  } catch {
    return { count: 0, until: 0 };
  }
}

async function writeAttempts(state) {
  await db().execute({
    sql: 'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    args: ['_loginAttempts', JSON.stringify(state)],
  });
}

/** @param {string} password */
export async function login(password) {
  await initDb();

  const attempts = await readAttempts();
  if (attempts.until > Date.now()) {
    const minutes = Math.ceil((attempts.until - Date.now()) / 60_000);
    throw new AuthError(`Demasiados intentos fallidos. Vuelve a probar en ${minutes} minuto(s).`, 429);
  }

  const result = await db().execute('SELECT id, password_hash, salt FROM users LIMIT 1');
  const user = result.rows[0];
  if (!user) throw new AuthError('Todavía no has creado una contraseña.', 409);
  const { hash } = await hashPassword(String(password ?? ''), String(user.salt));
  const expected = Buffer.from(String(user.password_hash), 'hex');
  const actual = Buffer.from(hash, 'hex');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    const count = attempts.count + 1;
    await writeAttempts({ count, until: count >= MAX_ATTEMPTS ? Date.now() + LOCKOUT_MS : 0 });
    throw new AuthError('Contraseña incorrecta.', 401);
  }
  if (attempts.count > 0) await writeAttempts({ count: 0, until: 0 });
  return issueSession();
}

/** @param {string} current @param {string} next */
export async function changePassword(current, next) {
  await login(current);
  validatePassword(next);
  const { hash, salt } = await hashPassword(next);
  await db().execute({ sql: 'UPDATE users SET password_hash = ?, salt = ?', args: [hash, salt] });
  return issueSession();
}

// --- cookie de sesión -------------------------------------------------------

async function issueSession() {
  const expiresAt = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ exp: expiresAt })).toString('base64url');
  const secret = await sessionSecret();
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return { token: `${payload}.${signature}`, expiresAt };
}

/** @param {string|undefined} token */
async function verifySession(token) {
  if (!token || typeof token !== 'string') return false;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return false;
  const secret = await sessionSecret();
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const { exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof exp === 'number' && exp > Date.now();
  } catch {
    return false;
  }
}

/** Lee una cookie de la cabecera sin depender de nada externo. */
function readCookie(header, name) {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return undefined;
}

/** @param {import('express').Response} res */
export function setSessionCookie(res, session) {
  const secure = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  res.setHeader('Set-Cookie', [
    `${SESSION_COOKIE}=${session.token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_DAYS * 24 * 60 * 60}`,
    secure ? 'Secure' : '',
  ].filter(Boolean).join('; '));
}

/** @param {import('express').Response} res */
export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

/** Cierra el paso a todo lo que no sea /api/auth ni /api/health. */
export async function requireSession(req, _res, next) {
  try {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (await verifySession(token)) return next();
    next(new AuthError('Necesitas iniciar sesión.', 401));
  } catch (err) {
    next(err);
  }
}

/** @param {import('express').Request} req */
export async function isLoggedIn(req) {
  return verifySession(readCookie(req.headers.cookie, SESSION_COOKIE));
}
