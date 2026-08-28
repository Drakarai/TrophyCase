import express from 'express';
import * as sgdb from '../providers/steamgriddb.js';
import * as steam from '../providers/steam.js';
import * as ra from '../providers/retroachievements.js';
import * as igdb from '../providers/igdb.js';
import * as psn from '../providers/playstation.js';
import { getProviderStatus } from '../config.js';
import { PLATFORMS, FAMILY_ORDER, normalisePlatforms } from '../platforms.js';

/**
 * Todo lo relacionado con "buscar un juego ahí fuera y averiguar qué es":
 * el buscador, el menú de consolas y el catálogo de imágenes.
 */

export const discoverRouter = express.Router();

discoverRouter.get('/platforms', (_req, res) => {
  res.json({ platforms: PLATFORMS, families: FAMILY_ORDER });
});

/** Cuántos resultados se enseñan con carátula. Cada uno cuesta una petición. */
const SEARCH_LIMIT = 12;

/**
 * Buscador principal: SteamGridDB.
 *
 * El buscador de SteamGridDB no devuelve imágenes, así que se piden aparte las
 * miniaturas: sin ellas hay que adivinar cuál de los seis "Resident Evil" de la
 * lista es el que buscabas. Van en paralelo y cacheadas por juego, y si alguna
 * falla ese resultado sale sin carátula en vez de tumbar la búsqueda entera.
 */
discoverRouter.get('/search', async (req, res, next) => {
  const term = String(req.query.q ?? '').trim();
  if (term.length < 2) return res.json({ results: [] });
  try {
    const results = (await sgdb.searchGames(term)).slice(0, SEARCH_LIMIT);
    const conCaratula = await Promise.all(
      results.map(async (result) => ({
        ...result,
        thumb: await sgdb.getGridThumb(result.sgdbId).catch(() => null),
      })),
    );
    res.json({ results: conCaratula });
  } catch (err) {
    next(err);
  }
});

/**
 * Ficha completa de un candidato: imágenes por defecto y, sobre todo, en qué
 * consolas salió el juego (el menú que sale al añadirlo).
 */
discoverRouter.get('/games/:sgdbId', async (req, res, next) => {
  const sgdbId = Number(req.params.sgdbId);
  if (!Number.isFinite(sgdbId) || sgdbId <= 0) {
    return res.status(400).json({ error: 'Identificador de SteamGridDB no válido.' });
  }
  try {
    const game = await sgdb.getGame(sgdbId);
    if (!game) return res.status(404).json({ error: 'SteamGridDB no conoce ese juego.' });

    const [art, platforms] = await Promise.all([
      sgdb.getDefaultArt(sgdbId),
      resolvePlatforms(game.name, game.steamAppId, game.platformHints),
    ]);

    // Si SteamGridDB no trae appid, prueba con el buscador de la tienda.
    let steamAppId = game.steamAppId;
    if (!steamAppId) {
      const [match] = await steam.searchStoreApps(game.name);
      if (match && match.name.toLowerCase() === game.name.toLowerCase()) steamAppId = match.appId;
    }
    if (steamAppId && !art.grid && !art.hero) art.hero = steam.headerImage(steamAppId);

    res.json({
      game: { ...game, steamAppId },
      art,
      platforms,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Reúne las plataformas de todas las fuentes que haya disponibles y las marca
 * con su procedencia, para que la UI pueda explicar de dónde sale cada una.
 * @param {string} title
 * @param {number|null} steamAppId
 * @param {string[]} hints
 */
async function resolvePlatforms(title, steamAppId, hints) {
  const providers = await getProviderStatus();

  /** @type {Map<string, Set<string>>} slug -> fuentes */
  const found = new Map();
  const add = (slug, source) => {
    if (!slug) return;
    if (!found.has(slug)) found.set(slug, new Set());
    found.get(slug).add(source);
  };

  for (const slug of normalisePlatforms(hints)) add(slug, 'steamgriddb');
  if (steamAppId) add('pc', 'steam');

  /** @type {string[]} */
  const notes = [];

  // Sólo IGDB sabe de verdad en qué consolas salió un juego. Lo que aporta
  // SteamGridDB son tiendas, así que sin IGDB casi todo acaba en «PC».
  if (providers.igdb) {
    try {
      const resultado = await igdb.findPlatforms(title, { steamAppId });
      for (const slug of resultado.platforms) add(slug, 'igdb');

      // Un «no lo encuentra» a secas no dice nada. Interesa distinguir si el
      // problema es el nombre, la ficha de IGDB, o un hueco en mi traducción de
      // plataformas —que es lo único que puedo arreglar yo—.
      if (resultado.estado === 'sin-resultados') {
        notes.push(`IGDB no tiene ningún juego que se llame «${title}». Elige tú la consola.`);
      } else if (resultado.estado === 'sin-plataformas') {
        notes.push(`IGDB encontró «${resultado.matchedTitle}» pero su ficha no dice en qué consolas salió.`);
      } else if (resultado.estado === 'sin-mapear') {
        notes.push(
          `IGDB encontró «${resultado.matchedTitle}», pero sus consolas no me suenan ` +
            `(identificadores ${resultado.sinMapear.join(', ')}). Dímelo y las añado.`,
        );
      }
    } catch (err) {
      notes.push(`IGDB no pudo responder (${err.message}). Elige tú la consola.`);
    }
  } else {
    notes.push(
      'Para que reconozca solo en qué consolas salió un juego hace falta IGDB, que es gratis y se configura en Ajustes. Sin él sólo se puede deducir el PC, así que elige tú la consola: están todas aquí abajo.',
    );
  }

  const candidates = normalisePlatforms([...found.keys()]).map((slug) => ({
    slug,
    sources: [...found.get(slug)],
  }));

  return { candidates, notes };
}

/** Más imágenes de un tipo, para poder cambiar la carátula. */
discoverRouter.get('/games/:sgdbId/art/:type', async (req, res, next) => {
  const sgdbId = Number(req.params.sgdbId);
  const type = String(req.params.type);
  const page = Number(req.query.page) || 0;
  if (!Number.isFinite(sgdbId) || sgdbId <= 0) {
    return res.status(400).json({ error: 'Identificador de SteamGridDB no válido.' });
  }
  try {
    res.json({ images: await sgdb.getArt(sgdbId, /** @type {any} */ (type), page) });
  } catch (err) {
    next(err);
  }
});

/**
 * Buscador de RetroAchievements, para enganchar los logros de un juego.
 * `platform` acota la búsqueda a esa consola, que es lo que la hace rápida.
 */
discoverRouter.get('/retroachievements/search', async (req, res, next) => {
  const term = String(req.query.q ?? '').trim();
  if (term.length < 2) return res.json({ results: [] });
  const platform = String(req.query.platform ?? '').trim();
  try {
    res.json({ results: await ra.searchGames(term, { platforms: platform ? [platform] : [] }) });
  } catch (err) {
    next(err);
  }
});

/**
 * Tus juegos de PlayStation. A diferencia de los otros dos, aquí no se busca en
 * un catálogo público sino en tu propia lista de trofeos, así que sin término
 * devuelve lo último que has jugado: normalmente es justo lo que buscas.
 */
discoverRouter.get('/playstation/search', async (req, res, next) => {
  const term = String(req.query.q ?? '').trim();
  try {
    res.json({ results: await psn.searchTitles(term) });
  } catch (err) {
    next(err);
  }
});

/** Buscador de la tienda de Steam, para enganchar un appid a mano. */
discoverRouter.get('/steam/search', async (req, res, next) => {
  const term = String(req.query.q ?? '').trim();
  if (term.length < 2) return res.json({ results: [] });
  try {
    res.json({ results: await steam.searchStoreApps(term) });
  } catch (err) {
    next(err);
  }
});
