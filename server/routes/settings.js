import express from 'express';
import { CREDENTIALS, getSafeSettings, getProviderStatus } from '../config.js';
import { writeSettings } from '../store.js';
import * as steam from '../providers/steam.js';
import * as ra from '../providers/retroachievements.js';
import * as igdb from '../providers/igdb.js';
import * as sgdb from '../providers/steamgriddb.js';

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
    igdb: async () => {
      await igdb.testCredentials();
      return 'IGDB responde correctamente.';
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

settingsRouter.get('/providers', async (_req, res, next) => {
  try {
    res.json(await getProviderStatus());
  } catch (err) {
    next(err);
  }
});
