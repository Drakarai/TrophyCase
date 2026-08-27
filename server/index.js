import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { init as initStore, DATA_DIR } from './store.js';
import { loadDotEnv, getProviderStatus } from './config.js';
import { libraryRouter } from './routes/library.js';
import { discoverRouter } from './routes/discover.js';
import { settingsRouter } from './routes/settings.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

await loadDotEnv();
await initStore();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '25mb' }));

app.get('/api/health', async (_req, res) => {
  res.json({ ok: true, dataDir: DATA_DIR, providers: await getProviderStatus() });
});

app.use('/api', libraryRouter);
app.use('/api/discover', discoverRouter);
app.use('/api/settings', settingsRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Esa ruta de la API no existe.' });
});

// En producción (npm run build && npm start) servimos el front ya compilado.
// En desarrollo lo sirve Vite y esto no se usa.
const dist = path.join(root, 'dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

/** Traductor de errores: nada de volcar trazas al navegador. */
app.use((err, _req, res, _next) => {
  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error('[error]', err);
  res.status(status).json({
    error: err?.message ?? 'Algo ha fallado en el servidor.',
    provider: err?.provider || undefined,
  });
});

const port = Number(process.env.PORT) || 5178;
app.listen(port, () => {
  console.log(`\n  🏆  TrophyCase`);
  console.log(`      API      http://localhost:${port}/api`);
  console.log(`      Datos    ${DATA_DIR}`);
  if (existsSync(dist)) console.log(`      App      http://localhost:${port}\n`);
  else console.log(`      App      http://localhost:5173  (servida por Vite)\n`);
});
