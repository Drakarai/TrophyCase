import express from 'express';

import { init as initStore } from './store.js';
import { describeDatabase } from './db.js';
import { loadDotEnv } from './config.js';
import { requireSession } from './auth.js';
import { authRouter } from './routes/auth.js';
import { libraryRouter } from './routes/library.js';
import { discoverRouter } from './routes/discover.js';
import { settingsRouter } from './routes/settings.js';

/**
 * Construye la aplicación Express sin ponerla a escuchar. La usan los dos
 * puntos de entrada: `server/index.js` en local y `api/index.js` en Vercel.
 */
export async function createApp() {
  await loadDotEnv();
  await initStore();

  const app = express();
  app.disable('x-powered-by');
  // Detrás del proxy de Vercel, para que las cookies seguras funcionen.
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, database: describeDatabase() });
  });

  // Lo único abierto sin sesión: entrar y crear la cuenta.
  app.use('/api/auth', authRouter);

  // De aquí para abajo, todo pide sesión.
  app.use('/api', requireSession);
  app.use('/api', libraryRouter);
  app.use('/api/discover', discoverRouter);
  app.use('/api/settings', settingsRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Esa ruta de la API no existe.' });
  });

  return app;
}

/** Traductor de errores: nada de volcar trazas al navegador. */
export function errorHandler(err, _req, res, _next) {
  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error('[error]', err);
  res.status(status).json({
    error: err?.message ?? 'Algo ha fallado en el servidor.',
    provider: err?.provider || undefined,
  });
}
