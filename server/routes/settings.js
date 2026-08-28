import express from 'express';
import { CREDENTIALS, PREFERENCIAS, getSafeSettings, getProviderStatus } from '../config.js';
import { writeSettings } from '../store.js';
import * as steam from '../providers/steam.js';
import * as ra from '../providers/retroachievements.js';
import * as igdb from '../providers/igdb.js';
import * as sgdb from '../providers/steamgriddb.js';
import * as psn from '../providers/playstation.js';

export const settingsRouter = express.Router();

settingsRouter.get('/', async (_req, res, next) => {
  try {
    res.json(await getSafeSettings());
  } catch (err) {
    next(err);
  }
});

settingsRouter.put('/', async (req, res, next) => {
  try {
    const patch = {};
    for (const { key } of CREDENTIALS) {
      if (!(key in req.body)) continue;
      const value = req.body[key];
      // Cadena vacía = "borra esta credencial y vuelve a lo que haya en .env".
      patch[key] = typeof value === 'string' ? value.trim() : '';
    }
    for (const { key, tipo, max } of PREFERENCIAS) {
      if (!(key in req.body)) continue;
      if (tipo === 'numero') {
        const n = Math.floor(Number(req.body[key]));
        // 0 y lo que no sea un número borran la preferencia.
        patch[key] = Number.isFinite(n) && n > 0 ? String(Math.min(n, max)) : '';
      } else {
        patch[key] = String(req.body[key] ?? '').trim().slice(0, 200);
      }
    }
    await writeSettings(patch);
    res.json(await getSafeSettings());
  } catch (err) {
    next(err);
  }
});

/** Prueba una integración y devuelve un mensaje entendible. */
settingsRouter.post('/test/:provider', async (req, res, next) => {
  const tests = {
    steamgriddb: async () => {
      await sgdb.searchGames('mario');
      return 'SteamGridDB responde correctamente.';
    },
    steam: async () => {
      await steam.testCredentials();
      return 'La clave de la Steam Web API funciona.';
    },
    retroachievements: async () => {
      await ra.testCredentials();
      return 'RetroAchievements responde correctamente.';
    },
    playstation: async () => {
      const { onlineId, juegos } = await psn.testCredentials();
      return `PlayStation funciona${onlineId ? `: eres ${onlineId}` : ''}. Tienes ${juegos} juegos con trofeos.`;
    },
    igdb: async () => {
      await igdb.testCredentials();
      // Comprobar sólo las credenciales no vale de mucho: lo que falla en la
      // práctica es la búsqueda. Se prueba con un juego multiplataforma que
      // existe seguro y se enseña lo que devuelve.
      const prueba = await igdb.findPlatforms('Hollow Knight');
      if (prueba.estado === 'ok') {
        return `IGDB funciona. Prueba con «Hollow Knight»: encontró «${prueba.matchedTitle}» en ${prueba.platforms.length} plataformas.`;
      }
      if (prueba.estado === 'sin-resultados') {
        return 'Las credenciales valen, pero la búsqueda no devuelve nada. Avísame con este mensaje.';
      }
      return `Las credenciales valen, pero la prueba dio «${prueba.estado}» con «${prueba.matchedTitle}»${
        prueba.sinMapear.length > 0 ? ` (identificadores sin mapear: ${prueba.sinMapear.join(', ')})` : ''
      }. Avísame con este mensaje.`;
    },
  };
  const test = tests[req.params.provider];
  if (!test) return res.status(404).json({ error: 'Esa integración no existe.' });
  try {
    res.json({ ok: true, message: await test() });
  } catch (err) {
    if (err?.status && err.status < 500) return res.status(200).json({ ok: false, message: err.message });
    next(err);
  }
});

/** Sólo las preferencias: es lo que la estantería necesita en cada carga. */
settingsRouter.get('/preferences', async (_req, res, next) => {
  try {
    res.json((await getSafeSettings()).preferences);
  } catch (err) {
    next(err);
  }
});

settingsRouter.get('/providers', async (_req, res, next) => {
  try {
    res.json(await getProviderStatus());
  } catch (err) {
    next(err);
  }
});
