/**
 * Migra una biblioteca de la primera versión de TrophyCase (`data/library.json`)
 * a la base de datos SQLite / Turso.
 *
 *   node scripts/import-json-library.mjs                    # usa data/library.json
 *   node scripts/import-json-library.mjs ruta/al/library.json
 *
 * Para meterla directamente en la nube, ejecútalo con las variables de Turso
 * puestas:
 *
 *   TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... node scripts/import-json-library.mjs
 *
 * Es destructivo: sustituye lo que hubiera en la base de datos. Pide
 * confirmación si ya había juegos dentro.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';

import { loadDotEnv } from '../server/config.js';
import { init, listGames, replaceGames, newId } from '../server/store.js';
import { hydrateGame } from '../server/model.js';
import { describeDatabase } from '../server/db.js';

const source = path.resolve(process.argv[2] ?? 'data/library.json');

await loadDotEnv();
await init();

let payload;
try {
  payload = JSON.parse(await readFile(source, 'utf8'));
} catch (err) {
  console.error(`No se pudo leer ${source}: ${err.message}`);
  process.exit(1);
}

const games = Array.isArray(payload) ? payload : payload?.games;
if (!Array.isArray(games)) {
  console.error(`${source} no contiene una lista de juegos.`);
  process.exit(1);
}

const existing = await listGames();
console.log(`Origen : ${source} (${games.length} juegos)`);
console.log(`Destino: ${describeDatabase()} (${existing.length} juegos ahora mismo)`);

if (existing.length > 0 && !process.argv.includes('--force')) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`\nSe borrarán los ${existing.length} juegos que ya hay. ¿Seguir? (escribe "si") `);
  rl.close();
  if (answer.trim().toLowerCase() !== 'si') {
    console.log('Cancelado, no se ha tocado nada.');
    process.exit(0);
  }
}

const cleaned = games.map((game) => {
  const hydrated = hydrateGame({ ...game, id: game.id ?? newId() });
  hydrated.createdAt ??= new Date().toISOString();
  hydrated.updatedAt ??= hydrated.createdAt;
  for (const trophy of hydrated.trophies) trophy.id ??= newId();
  return hydrated;
});

const total = await replaceGames(cleaned);
const trophies = cleaned.reduce((sum, game) => sum + game.trophies.length, 0);
console.log(`\nListo: ${total} juegos y ${trophies} trofeos importados.`);
