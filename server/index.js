import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';

import { createApp, errorHandler } from './app.js';
import { describeDatabase } from './db.js';

/**
 * Punto de entrada para ejecutar TrophyCase en tu propio ordenador.
 * En Vercel se usa `api/index.js`, que monta la misma aplicación.
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = await createApp();

// En producción local (npm run build && npm start) servimos el front compilado.
// En desarrollo lo sirve Vite y esto no se usa.
const dist = path.join(root, 'dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use(errorHandler);

const port = Number(process.env.PORT) || 5178;
app.listen(port, () => {
  console.log(`\n  🏆  TrophyCase`);
  console.log(`      API       http://localhost:${port}/api`);
  console.log(`      Datos     ${describeDatabase()}`);
  if (existsSync(dist)) console.log(`      App       http://localhost:${port}\n`);
  else console.log(`      App       http://localhost:5173  (servida por Vite)\n`);
});
