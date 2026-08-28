import express from 'express';
import * as store from '../store.js';
import * as steam from '../providers/steam.js';
import * as ra from '../providers/retroachievements.js';
import * as psn from '../providers/playstation.js';
import { buildGame, applyPatch, buildTrophy, hydrateGame, ValidationError } from '../model.js';
import { platformName } from '../platforms.js';

export const libraryRouter = express.Router();

/** Resumen que se manda en los listados: sin trofeos, para no inflar la respuesta. */
function summarise(game) {
  const trophies = game.trophies ?? [];
  const unlocked = trophies.filter((t) => t.unlocked).length;
  const { trophies: _omit, ...rest } = game;
  return {
    ...rest,
    platformName: platformName(game.platform),
    trophyStats: {
      total: trophies.length,
      unlocked,
      percent: trophies.length ? Math.round((unlocked / trophies.length) * 100) : 0,
      points: trophies.reduce((sum, t) => sum + (t.unlocked ? t.points ?? 0 : 0), 0),
      totalPoints: trophies.reduce((sum, t) => sum + (t.points ?? 0), 0),
      sources: [...new Set(trophies.map((t) => t.source))],
    },
  };
}

libraryRouter.get('/games', async (_req, res, next) => {
  try {
    const games = (await store.listGames()).map(hydrateGame);
    res.json({ games: games.map(summarise) });
  } catch (err) {
    next(err);
  }
});

libraryRouter.get('/games/:id', async (req, res, next) => {
  try {
    const game = await store.getGame(req.params.id);
    if (!game) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    hydrateGame(game);
    res.json({ game: { ...summarise(game), trophies: game.trophies } });
  } catch (err) {
    next(err);
  }
});

libraryRouter.post('/games', async (req, res, next) => {
  try {
    const game = buildGame(req.body);
    await store.addGame(game);
    res.status(201).json({ game: { ...summarise(game), trophies: [] } });
  } catch (err) {
    next(err);
  }
});

libraryRouter.patch('/games/:id', async (req, res, next) => {
  try {
    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      applyPatch(game, req.body ?? {});
    });
    if (!updated) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    res.json({ game: { ...summarise(updated), trophies: updated.trophies } });
  } catch (err) {
    next(err);
  }
});

libraryRouter.delete('/games/:id', async (req, res, next) => {
  try {
    const removed = await store.deleteGame(req.params.id);
    if (!removed) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// --- Rejugadas -------------------------------------------------------------

/**
 * Apunta que te has vuelto a pasar el juego.
 *
 * La primera vez vive en `year`/`beatenAt`; ésta y las siguientes se acumulan
 * en `replays`, de modo que el juego aparece en todos los años en los que te lo
 * pasaste sin duplicar el registro.
 */
libraryRouter.post('/games/:id/replays', async (req, res, next) => {
  try {
    const cuerpo = req.body ?? {};
    const hoy = new Date();

    // Se distingue «no me han mandado nada» de «me han mandado null», que
    // significa que no se acuerda. Con `??` las dos cosas parecían iguales y no
    // había forma de apuntar una rejugada sin año.
    const date = 'date' in cuerpo ? cuerpo.date : hoy.toISOString().slice(0, 10);
    const year =
      'year' in cuerpo
        ? cuerpo.year
        : date
          ? Number(String(date).slice(0, 4))
          : hoy.getFullYear();

    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      // Rejugar algo implica que lo has terminado: si estaba en curso o
      // pendiente, deja de estarlo.
      game.status = 'beaten';
      applyPatch(game, { replays: [...game.replays, { year, date }] });
    });
    if (!updated) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    res.json({ game: { ...summarise(updated), trophies: updated.trophies } });
  } catch (err) {
    next(err);
  }
});

libraryRouter.delete('/games/:id/replays/:indice', async (req, res, next) => {
  try {
    const indice = Number(req.params.indice);
    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      if (Number.isInteger(indice) && indice >= 0 && indice < game.replays.length) {
        game.replays.splice(indice, 1);
      }
    });
    if (!updated) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    res.json({ game: { ...summarise(updated), trophies: updated.trophies } });
  } catch (err) {
    next(err);
  }
});

// --- Trofeos ---------------------------------------------------------------

/**
 * Importa el catálogo de logros desde Steam, RetroAchievements o PlayStation.
 * Body: { source: 'steam'|'retroachievements'|'playstation',
 *         appId? | gameId? | npCommunicationId? + npServiceName?, syncProgress?: boolean }
 */
libraryRouter.post('/games/:id/trophies/import', async (req, res, next) => {
  try {
    const game = await store.getGame(req.params.id);
    if (!game) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });

    const source = String(req.body?.source ?? '');
    const syncProgress = req.body?.syncProgress !== false;

    let incoming;
    /** @type {Record<string, number|string>} */
    const sourcePatch = {};
    let warning = null;

    if (source === 'steam') {
      const appId = Number(req.body?.appId ?? game.sources?.steamAppId);
      if (!Number.isFinite(appId) || appId <= 0) {
        throw new ValidationError('Hace falta el appid de Steam del juego.');
      }
      incoming = await steam.getAchievements(appId);
      sourcePatch.steamAppId = appId;
      if (syncProgress) {
        try {
          const progress = await steam.getPlayerProgress(appId);
          for (const trophy of incoming) {
            const at = progress.get(trophy.externalId);
            if (progress.has(trophy.externalId)) {
              trophy.unlocked = true;
              trophy.unlockedAt = at ? new Date(at * 1000).toISOString() : null;
            }
          }
        } catch (err) {
          warning = `Se importaron los logros, pero no se pudo leer tu progreso: ${err.message}`;
        }
      }
    } else if (source === 'retroachievements') {
      const gameId = Number(req.body?.gameId ?? game.sources?.retroAchievementsId);
      if (!Number.isFinite(gameId) || gameId <= 0) {
        throw new ValidationError('Hace falta el identificador del juego en RetroAchievements.');
      }
      incoming = await ra.getAchievements(gameId);
      sourcePatch.retroAchievementsId = gameId;
      if (syncProgress) {
        try {
          const progress = await ra.getPlayerProgress(gameId);
          for (const trophy of incoming) {
            if (progress.has(trophy.externalId)) {
              trophy.unlocked = true;
              trophy.unlockedAt = progress.get(trophy.externalId);
            }
          }
        } catch (err) {
          warning = `Se importaron los logros, pero no se pudo leer tu progreso: ${err.message}`;
        }
      }
    } else if (source === 'playstation') {
      const npCommunicationId = String(req.body?.npCommunicationId ?? game.sources?.psnNpCommunicationId ?? '').trim();
      if (!npCommunicationId) {
        throw new ValidationError('Hace falta el identificador del juego en PlayStation.');
      }
      const npServiceName =
        req.body?.npServiceName === 'trophy2' || req.body?.npServiceName === 'trophy'
          ? req.body.npServiceName
          : game.sources?.psnServiceName ?? 'trophy';
      incoming = await psn.getTrophies(npCommunicationId, npServiceName);
      sourcePatch.psnNpCommunicationId = npCommunicationId;
      sourcePatch.psnServiceName = npServiceName;
      if (syncProgress) {
        try {
          const progress = await psn.getPlayerProgress(npCommunicationId, npServiceName);
          for (const trophy of incoming) {
            if (progress.has(trophy.externalId)) {
              trophy.unlocked = true;
              trophy.unlockedAt = progress.get(trophy.externalId);
            }
          }
        } catch (err) {
          warning = `Se importaron los trofeos, pero no se pudo leer tu progreso: ${err.message}`;
        }
      }
    } else {
      throw new ValidationError('El origen tiene que ser "steam", "retroachievements" o "playstation".');
    }

    if (incoming.length === 0) {
      return res.status(200).json({
        game: { ...summarise(game), trophies: game.trophies },
        imported: 0,
        warning: 'Ese juego no tiene logros publicados en ese servicio.',
      });
    }

    const updated = await store.updateGame(req.params.id, (g) => {
      hydrateGame(g);
      // Conserva lo que ya tenías marcado a mano y los trofeos manuales.
      const previous = new Map(
        g.trophies.filter((t) => t.source === source && t.externalId).map((t) => [t.externalId, t]),
      );
      const manual = g.trophies.filter((t) => t.source === 'manual');
      const others = g.trophies.filter((t) => t.source !== source && t.source !== 'manual');

      const merged = incoming.map((raw, index) => {
        const trophy = buildTrophy(raw, index);
        const old = previous.get(trophy.externalId);
        if (old) {
          trophy.id = old.id;
          // El progreso descargado manda; si no vino nada, respeta tu marca.
          trophy.unlocked = trophy.unlocked || old.unlocked;
          trophy.unlockedAt = trophy.unlockedAt ?? old.unlockedAt;
        }
        return trophy;
      });

      g.trophies = [...others, ...merged, ...manual];
      Object.assign(g.sources, sourcePatch);
    });

    res.json({
      game: { ...summarise(updated), trophies: updated.trophies },
      imported: incoming.length,
      warning,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Sincroniza el progreso de TODOS los juegos que tengan trofeos enganchados.
 *
 * Es lo que convierte los trofeos en algo del día a día: abres la app, le das
 * una vez, y ves moverse las barras. Los que estás jugando van primero, porque
 * son los que de verdad cambian; el resto se sincroniza si queda margen.
 *
 * Va de cuatro en cuatro y con un tope de juegos por llamada, para no agotar el
 * tiempo que da el alojamiento ni castigar a los servicios externos.
 */
/** Los orígenes que saben releer tu progreso solos. */
const SINCRONIZABLES = ['steam', 'retroachievements', 'playstation'];
const SYNC_MAX_JUEGOS = 24;
const SYNC_EN_PARALELO = 4;

libraryRouter.post('/games/trophies/sync-all', async (_req, res, next) => {
  try {
    const todos = (await store.listGames()).map(hydrateGame);
    const candidatos = todos
      .filter((game) => game.trophies.some((t) => SINCRONIZABLES.includes(t.source)))
      // Primero lo que estás jugando; dentro de cada grupo, lo más reciente.
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'playing' ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      })
      .slice(0, SYNC_MAX_JUEGOS);

    let nuevos = 0;
    const cambiados = [];
    const avisos = [];

    for (let i = 0; i < candidatos.length; i += SYNC_EN_PARALELO) {
      const tanda = candidatos.slice(i, i + SYNC_EN_PARALELO);
      const resultados = await Promise.all(
        tanda.map(async (game) => {
          try {
            return { game, ...(await sincronizarProgreso(game)) };
          } catch (err) {
            // Que un juego falle no puede tumbar la sincronización entera.
            avisos.push(`${game.title}: ${err.message}`);
            return null;
          }
        }),
      );
      for (const resultado of resultados) {
        if (!resultado || resultado.changed === 0) continue;
        nuevos += resultado.changed;
        cambiados.push({ id: resultado.game.id, title: resultado.game.title, nuevos: resultado.changed });
      }
    }

    res.json({
      revisados: candidatos.length,
      omitidos: todos.length - candidatos.length,
      nuevos,
      juegos: cambiados,
      // Sólo interesan unos pocos avisos: la lista entera no la va a leer nadie.
      avisos: avisos.slice(0, 3),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Relee el progreso de un juego y marca lo que falte.
 * @param {any} game
 * @returns {Promise<{changed: number}>}
 */
async function sincronizarProgreso(game) {
  /** @type {Array<[string, Map<string, any>]>} */
  const porOrigen = [];
  if (game.sources.steamAppId && game.trophies.some((t) => t.source === 'steam')) {
    const progreso = await steam.getPlayerProgress(game.sources.steamAppId);
    porOrigen.push([
      'steam',
      new Map([...progreso].map(([id, at]) => [id, at ? new Date(at * 1000).toISOString() : null])),
    ]);
  }
  if (game.sources.retroAchievementsId && game.trophies.some((t) => t.source === 'retroachievements')) {
    porOrigen.push(['retroachievements', await ra.getPlayerProgress(game.sources.retroAchievementsId)]);
  }
  if (game.sources.psnNpCommunicationId && game.trophies.some((t) => t.source === 'playstation')) {
    porOrigen.push([
      'playstation',
      await psn.getPlayerProgress(game.sources.psnNpCommunicationId, game.sources.psnServiceName ?? 'trophy'),
    ]);
  }
  if (porOrigen.length === 0) {
    throw new ValidationError('Este juego no tiene trofeos importados de Steam, RetroAchievements ni PlayStation.');
  }

  let changed = 0;
  await store.updateGame(game.id, (g) => {
    hydrateGame(g);
    for (const [origen, progreso] of porOrigen) {
      for (const trofeo of g.trophies) {
        if (trofeo.source !== origen || !trofeo.externalId) continue;
        if (progreso.has(trofeo.externalId) && !trofeo.unlocked) {
          trofeo.unlocked = true;
          trofeo.unlockedAt = progreso.get(trofeo.externalId) ?? null;
          changed += 1;
        }
      }
    }
  });
  return { changed };
}

/** Vuelve a leer tu progreso sin re-descargar el catálogo entero. */
libraryRouter.post('/games/:id/trophies/sync', async (req, res, next) => {
  try {
    const game = await store.getGame(req.params.id);
    if (!game) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    hydrateGame(game);
    const { changed } = await sincronizarProgreso(game);
    const updated = await store.getGame(req.params.id);
    hydrateGame(updated);
    res.json({ game: { ...summarise(updated), trophies: updated.trophies }, changed });
  } catch (err) {
    next(err);
  }
});

/** Marcar / desmarcar un trofeo, o editar uno manual. */
libraryRouter.patch('/games/:id/trophies/:trophyId', async (req, res, next) => {
  try {
    let missing = false;
    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      const trophy = game.trophies.find((t) => t.id === req.params.trophyId);
      if (!trophy) {
        missing = true;
        return;
      }
      const patch = req.body ?? {};
      if ('unlocked' in patch) {
        trophy.unlocked = Boolean(patch.unlocked);
        trophy.unlockedAt = trophy.unlocked ? patch.unlockedAt ?? trophy.unlockedAt ?? new Date().toISOString() : null;
      }
      if ('name' in patch && trophy.source === 'manual') trophy.name = String(patch.name).slice(0, 300);
      if ('description' in patch && trophy.source === 'manual') {
        trophy.description = String(patch.description).slice(0, 2000);
      }
    });
    if (!updated) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    if (missing) return res.status(404).json({ error: 'Ese trofeo no existe.' });
    res.json({ game: { ...summarise(updated), trophies: updated.trophies } });
  } catch (err) {
    next(err);
  }
});

/** Marcar o desmarcar todos de golpe. */
libraryRouter.post('/games/:id/trophies/mark-all', async (req, res, next) => {
  try {
    const unlocked = Boolean(req.body?.unlocked);
    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      const now = new Date().toISOString();
      for (const trophy of game.trophies) {
        trophy.unlocked = unlocked;
        trophy.unlockedAt = unlocked ? trophy.unlockedAt ?? now : null;
      }
    });
    if (!updated) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    res.json({ game: { ...summarise(updated), trophies: updated.trophies } });
  } catch (err) {
    next(err);
  }
});

/** Trofeo manual, para juegos sin logros en ningún servicio. */
libraryRouter.post('/games/:id/trophies', async (req, res, next) => {
  try {
    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      const trophy = buildTrophy({ ...req.body, source: 'manual' }, game.trophies.length);
      game.trophies.push(trophy);
    });
    if (!updated) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    res.status(201).json({ game: { ...summarise(updated), trophies: updated.trophies } });
  } catch (err) {
    next(err);
  }
});

libraryRouter.delete('/games/:id/trophies/:trophyId', async (req, res, next) => {
  try {
    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      game.trophies = game.trophies.filter((t) => t.id !== req.params.trophyId);
    });
    if (!updated) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    res.json({ game: { ...summarise(updated), trophies: updated.trophies } });
  } catch (err) {
    next(err);
  }
});

/** Borra todos los trofeos de un origen (para reimportar desde cero). */
libraryRouter.delete('/games/:id/trophies', async (req, res, next) => {
  try {
    const source = req.query.source ? String(req.query.source) : null;
    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      game.trophies = source ? game.trophies.filter((t) => t.source !== source) : [];
    });
    if (!updated) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    res.json({ game: { ...summarise(updated), trophies: updated.trophies } });
  } catch (err) {
    next(err);
  }
});

// --- Copia de seguridad ----------------------------------------------------

libraryRouter.get('/export', async (_req, res, next) => {
  try {
    const games = await store.listGames();
    res.setHeader('Content-Disposition', `attachment; filename="trophycase-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json({ version: 1, exportedAt: new Date().toISOString(), games });
  } catch (err) {
    next(err);
  }
});

libraryRouter.post('/import', async (req, res, next) => {
  try {
    const games = req.body?.games;
    if (!Array.isArray(games)) throw new ValidationError('El fichero no tiene una lista de juegos.');
    const cleaned = games.map((game) => hydrateGame({ ...game, id: game.id ?? store.newId() }));
    const count = await store.replaceGames(cleaned);
    res.json({ imported: count });
  } catch (err) {
    next(err);
  }
});
