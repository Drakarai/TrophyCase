import express from 'express';
import * as store from '../store.js';
import * as steam from '../providers/steam.js';
import * as ra from '../providers/retroachievements.js';
import * as psn from '../providers/playstation.js';
import * as sgdb from '../providers/steamgriddb.js';
import {
  buildGame,
  applyPatch,
  buildTrophy,
  hydrateGame,
  mezclarAspecto,
  parseTiempo,
  ValidationError,
} from '../model.js';
import { getCredentials } from '../config.js';
import { isPlatform, platformName, trophySourceFor } from '../platforms.js';

export const libraryRouter = express.Router();

const TIPOS = ['bronze', 'silver', 'gold', 'platinum'];

/**
 * Las cuentas de un puñado de trofeos: cuántos hay, cuántos tienes, de qué
 * tipo, y si está completado o platinado y desde cuándo.
 */
function estadisticas(trophies) {
  const unlocked = trophies.filter((t) => t.unlocked).length;
  const porTipo = (lista) => Object.fromEntries(TIPOS.map((tipo) => [tipo, lista.filter((t) => t.tier === tipo).length]));
  const platino = trophies.find((t) => t.tier === 'platinum') ?? null;
  const completo = trophies.length > 0 && unlocked === trophies.length;
  // La fecha en que quedó completo es la del último trofeo que conseguiste.
  const ultima = trophies.reduce((max, t) => (t.unlocked && t.unlockedAt && t.unlockedAt > max ? t.unlockedAt : max), '');
  return {
    total: trophies.length,
    unlocked,
    percent: trophies.length ? Math.round((unlocked / trophies.length) * 100) : 0,
    points: trophies.reduce((sum, t) => sum + (t.unlocked ? t.points ?? 0 : 0), 0),
    totalPoints: trophies.reduce((sum, t) => sum + (t.points ?? 0), 0),
    sources: [...new Set(trophies.map((t) => t.source))],
    tiers: { defined: porTipo(trophies), earned: porTipo(trophies.filter((t) => t.unlocked)) },
    // Sólo los juegos de PlayStation tienen platino (y no todos: los pequeños no).
    platinum: platino
      ? { earned: platino.unlocked, at: platino.unlockedAt ?? null, rarity: platino.rarity ?? null, icon: platino.icon ?? null }
      : null,
    completedAt: completo ? ultima || null : null,
  };
}

/**
 * Resumen que se manda en los listados: sin la lista de trofeos, para no
 * inflar la respuesta, pero con las cuentas de cada versión, que es lo que
 * pinta cada baldosa de la estantería.
 */
function summarise(game) {
  const trophies = game.trophies ?? [];
  const { trophies: _omit, ...rest } = game;
  return {
    ...rest,
    platformName: platformName(game.platform),
    versions: (game.versions ?? []).map((version) => ({
      ...version,
      platformName: platformName(version.platform),
      trophySource: trophySourceFor(version.platform),
      trophyStats: estadisticas(trophies.filter((t) => t.platform === version.platform)),
    })),
    // El total del juego, sumando todas sus versiones: es lo que tiene sentido
    // en las estadísticas y al ordenar por trofeos.
    trophyStats: estadisticas(trophies),
  };
}

/**
 * La versión sobre la que actúa una petición. Sin decir nada, la principal.
 * @param {any} game @param {unknown} platform
 */
function versionDe(game, platform) {
  if (platform === undefined || platform === null || platform === '') return game.versions[0];
  const version = game.versions.find((v) => v.platform === platform);
  if (!version) {
    throw new ValidationError('Este juego no tiene ninguna versión en esa plataforma.');
  }
  return version;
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

// --- Imágenes rotas ----------------------------------------------------------

/**
 * ¿Sigue existiendo esta imagen? En SteamGridDB los autores pueden borrar o
 * sustituir sus imágenes, y entonces la dirección guardada deja de valer.
 *
 * Sólo se da por muerta con una respuesta clara: 404 o 410. Un 403 no vale
 * (puede ser un cortafuegos que bloquea peticiones de servidores, y entonces
 * se cambiarían carátulas buenas), y un error de red o un tiempo agotado
 * tampoco dicen nada: mejor no tocar una imagen que quizá funciona.
 *
 * @param {string} url
 * @returns {Promise<boolean>} true si está muerta seguro
 */
async function imagenMuerta(url) {
  const probar = async (method, headers = {}) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      return await fetch(url, {
        method,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TrophyCase)', Accept: 'image/*', ...headers },
        signal: controller.signal,
        redirect: 'follow',
      });
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    let r = await probar('HEAD');
    // Hay servidores que no aceptan HEAD: se pide sólo el primer byte.
    if (r.status === 405 || r.status === 501) r = await probar('GET', { Range: 'bytes=0-0' });
    return r.status === 404 || r.status === 410;
  } catch {
    return false;
  }
}

/**
 * Busca otra imagen del mismo tipo en SteamGridDB para sustituir una muerta.
 * @param {number|null} sgdbId @param {'grid'|'hero'|'logo'|'icon'} tipo @param {string} muerta
 */
async function sustituta(sgdbId, tipo, muerta) {
  if (!sgdbId) return null;
  const imagenes = await sgdb.getArt(sgdbId, tipo).catch(() => []);
  return imagenes.find((img) => img.url !== muerta) ?? null;
}

/**
 * Revisa las imágenes de un juego —las suyas y las propias de cada vez que te
 * lo pasaste— y cambia las que ya no existen por otras del mismo juego. Si no
 * hay con qué sustituirlas, se quitan: mejor el nombre que una imagen rota.
 *
 * @param {any} game ya hidratado
 * @returns {Promise<number>} cuántas se han arreglado
 */
async function repararImagenes(game) {
  /** @type {Array<{art: any, sgdbId: number|null, ruta: any[]}>} */
  const juegos = [
    { art: game.art, sgdbId: game.sources.steamgriddbId, ruta: [] },
    ...(game.aspectoPrimera ? [{ art: game.aspectoPrimera.art, sgdbId: game.aspectoPrimera.sgdbId ?? game.sources.steamgriddbId, ruta: ['primera'] }] : []),
    ...game.replays
      .map((r, i) => (r.aspecto ? { art: r.aspecto.art, sgdbId: r.aspecto.sgdbId ?? game.sources.steamgriddbId, ruta: ['replay', i] } : null))
      .filter(Boolean),
  ];

  /** @type {Array<{ruta: any[], cambios: Record<string, string|null>}>} */
  const parches = [];
  for (const { art, sgdbId, ruta } of juegos) {
    /** @type {Record<string, string|null>} */
    const cambios = {};
    const tipos = ['grid', 'hero', 'logo', ...(ruta.length === 0 ? ['icon'] : [])];
    await Promise.all(
      tipos.map(async (tipo) => {
        const url = art?.[tipo];
        if (!url || !(await imagenMuerta(url))) return;
        const otra = await sustituta(sgdbId, tipo, url);
        cambios[tipo] = otra?.url ?? null;
        if (tipo === 'grid') cambios.gridThumb = otra?.thumb ?? null;
      }),
    );
    // La miniatura puede haber muerto sola, con la carátula grande viva.
    if (!('grid' in cambios) && art?.gridThumb && art.gridThumb !== art.grid && (await imagenMuerta(art.gridThumb))) {
      cambios.gridThumb = (sgdbId && (await sgdb.thumbDe(sgdbId, art.grid).catch(() => null))) || art.grid;
    }
    if (Object.keys(cambios).length > 0) parches.push({ ruta, cambios });
  }
  if (parches.length === 0) return 0;

  let arregladas = 0;
  await store.updateGame(game.id, (g) => {
    hydrateGame(g);
    for (const { ruta, cambios } of parches) {
      const destino =
        ruta.length === 0 ? g.art : ruta[0] === 'primera' ? g.aspectoPrimera?.art : g.replays[ruta[1]]?.aspecto?.art;
      if (!destino) continue;
      Object.assign(destino, cambios);
      // La miniatura no cuenta aparte de su carátula.
      arregladas += Object.keys(cambios).filter((k) => k !== 'gridThumb').length || 1;
    }
  });
  return arregladas;
}

/** Revisa y arregla las imágenes de un juego. La app lo pide al ver una rota. */
libraryRouter.post('/games/:id/art/reparar', async (req, res, next) => {
  try {
    const game = await store.getGame(req.params.id);
    if (!game) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    hydrateGame(game);
    const arregladas = await repararImagenes(game);
    const actualizado = arregladas > 0 ? hydrateGame(await store.getGame(req.params.id)) : game;
    res.json({ game: { ...summarise(actualizado), trophies: actualizado.trophies }, arregladas });
  } catch (err) {
    next(err);
  }
});

/**
 * Revisa las imágenes de toda la biblioteca, por tandas: en la nube cada
 * petición tiene 30 segundos, y comprobar cientos de imágenes lleva más. La
 * app va pidiendo tandas con `desde` hasta que `quedan` llega a cero.
 */
libraryRouter.post('/games/art/reparar', async (req, res, next) => {
  try {
    const desde = Math.max(Number(req.body?.desde) || 0, 0);
    const todos = (await store.listGames()).map(hydrateGame);
    const inicio = Date.now();
    let i = desde;
    let arregladas = 0;
    const juegos = [];
    // Se para antes de los 30 s de Vercel, dejando margen para contestar.
    while (i < todos.length && Date.now() - inicio < 18_000) {
      const tanda = todos.slice(i, i + 6);
      const resultados = await Promise.all(tanda.map((g) => repararImagenes(g).catch(() => 0)));
      resultados.forEach((n, k) => {
        if (n > 0) {
          arregladas += n;
          juegos.push(tanda[k].title);
        }
      });
      i += tanda.length;
    }
    res.json({ revisados: i - desde, siguiente: i, quedan: todos.length - i, arregladas, juegos });
  } catch (err) {
    next(err);
  }
});

// --- Aspecto de cada partida -----------------------------------------------

/**
 * Cambia el nombre o las imágenes propios de UNA de las veces que te pasaste
 * el juego. `indice` es su posición en `replays`, o `null` para la primera.
 * Con `aspecto: null` se borra y vuelve a verse como el juego.
 */
libraryRouter.put('/games/:id/aspecto', async (req, res, next) => {
  try {
    const { indice = null, aspecto } = req.body ?? {};
    if (aspecto === undefined) throw new ValidationError('Falta el aspecto que cambiar.');
    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      if (indice === null) {
        game.aspectoPrimera = mezclarAspecto(game.aspectoPrimera, aspecto);
        return;
      }
      const partida = Number.isInteger(indice) ? game.replays[indice] : undefined;
      if (!partida) throw new ValidationError('Esa partida no existe.');
      partida.aspecto = mezclarAspecto(partida.aspecto, aspecto);
    });
    if (!updated) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    res.json({ game: { ...summarise(updated), trophies: updated.trophies } });
  } catch (err) {
    next(err);
  }
});

// --- Horas jugadas ----------------------------------------------------------

/**
 * Apunta a mano cuánto has jugado a una versión. `null` lo borra, y entonces
 * la próxima sincronización vuelve a traerlo de Steam o PlayStation si puede.
 */
libraryRouter.put('/games/:id/playtime', async (req, res, next) => {
  try {
    const cuerpo = req.body ?? {};
    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      const version = versionDe(game, cuerpo.platform);
      Object.assign(version, parseTiempo({ minutos: cuerpo.minutos, minutosOrigen: 'manual' }));
    });
    if (!updated) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    res.json({ game: { ...summarise(updated), trophies: updated.trophies } });
  } catch (err) {
    next(err);
  }
});

/**
 * Trae las horas de Steam y PlayStation para las versiones enlazadas.
 * Lo apuntado a mano no se toca.
 *
 * @param {any[]} juegos ya hidratados
 * @returns {Promise<{actualizados: number, avisos: string[]}>}
 */
async function sincronizarHoras(juegos) {
  const avisos = [];
  const credenciales = await getCredentials();
  const automatica = (v) => v.minutosOrigen !== 'manual';

  /** @type {Map<number, number>} */
  let deSteam = new Map();
  const conSteam = juegos.some((g) => g.versions.some((v) => v.steamAppId && automatica(v)));
  if (conSteam && credenciales.steamApiKey && credenciales.steamId) {
    try {
      deSteam = await steam.getOwnedPlaytimes();
    } catch (err) {
      avisos.push(`Horas de Steam: ${err.message}`);
    }
  }

  /** @type {Map<string, number>} */
  let dePsn = new Map();
  const buscados = juegos.flatMap((g) =>
    g.versions.filter((v) => v.psnNpCommunicationId && automatica(v)).map((v) => v.psnNpCommunicationId),
  );
  if (buscados.length > 0 && credenciales.playstationNpsso) {
    try {
      dePsn = await psn.getPlaytimes(buscados);
    } catch (err) {
      avisos.push(`Horas de PlayStation: ${err.message}`);
    }
  }

  let actualizados = 0;
  for (const juego of juegos) {
    const cambios = [];
    for (const v of juego.versions) {
      if (!automatica(v)) continue;
      const steamMin = v.steamAppId ? deSteam.get(v.steamAppId) : undefined;
      const psnMin = v.psnNpCommunicationId ? dePsn.get(v.psnNpCommunicationId) : undefined;
      const [minutos, origen] = steamMin ? [steamMin, 'steam'] : psnMin ? [psnMin, 'playstation'] : [null, null];
      if (minutos && minutos !== v.minutos) cambios.push([v.platform, minutos, origen]);
    }
    if (cambios.length === 0) continue;
    await store.updateGame(juego.id, (g) => {
      hydrateGame(g);
      for (const [plataforma, minutos, origen] of cambios) {
        const version = g.versions.find((v) => v.platform === plataforma);
        if (version && version.minutosOrigen !== 'manual') Object.assign(version, { minutos, minutosOrigen: origen });
      }
    });
    actualizados += 1;
  }
  return { actualizados, avisos };
}

// --- Trofeos recientes -------------------------------------------------------

/** Los últimos trofeos que has conseguido, de toda la biblioteca. Para el inicio. */
libraryRouter.get('/games/trophies/recent', async (req, res, next) => {
  try {
    const limite = Math.min(Math.max(Number(req.query.limit) || 12, 1), 50);
    const juegos = (await store.listGames()).map(hydrateGame);
    const recientes = [];
    for (const game of juegos) {
      for (const t of game.trophies) {
        if (!t.unlocked || !t.unlockedAt) continue;
        recientes.push({
          gameId: game.id,
          title: game.title,
          art: { grid: game.art.grid, gridThumb: game.art.gridThumb, icon: game.art.icon },
          platform: t.platform,
          platformName: platformName(t.platform),
          trophy: {
            id: t.id,
            name: t.name,
            description: t.description,
            icon: t.icon,
            tier: t.tier,
            rarity: t.rarity,
            unlockedAt: t.unlockedAt,
            source: t.source,
          },
        });
      }
    }
    recientes.sort((a, b) => b.trophy.unlockedAt.localeCompare(a.trophy.unlockedAt));
    res.json({ recientes: recientes.slice(0, limite) });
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

    // Rejugarlo en otra plataforma es otra versión del juego, con sus propios
    // trofeos. Si es la primera vez que la mencionas, se crea aquí mismo.
    const platform = cuerpo.platform;
    if (platform !== undefined && platform !== null && !isPlatform(platform)) {
      throw new ValidationError('Esa plataforma no existe.');
    }

    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      // Rejugar algo implica que lo has terminado: si estaba en curso o
      // pendiente, deja de estarlo.
      game.status = 'beaten';
      const donde = platform ?? game.replayingOn ?? game.platform;
      if (!game.versions.some((v) => v.platform === donde)) {
        applyPatch(game, { versions: [...game.versions, { platform: donde }] });
      }
      applyPatch(game, {
        replays: [...game.replays, { year, date, platform: donde, note: cuerpo.note }],
      });
      // Apuntar la partida es darla por terminada: ya no la estás rejugando.
      if (game.replayingOn === donde) applyPatch(game, { replayingOn: null });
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

// --- Cazador de platinos ---------------------------------------------------

/**
 * Lo que te falta para completar cada versión, ordenado por lo cerca que
 * estás.
 *
 * Es la pregunta que uno se hace de verdad —«¿qué puedo rematar hoy?»— y que
 * no se puede responder abriendo fichas de una en una. Sólo salen las que
 * tienen trofeos y algo pendiente; las que están al 100% ya no son caza.
 */
const CAZA_MAX_TROFEOS = 8;

libraryRouter.get('/games/trophies/pending', async (req, res, next) => {
  try {
    // Cuántos pueden faltar como mucho para que cuente como «casi hecho».
    const tope = Number(req.query.max) > 0 ? Math.min(Number(req.query.max), 99) : 99;
    const juegos = (await store.listGames()).map(hydrateGame);

    const objetivos = [];
    for (const game of juegos) {
      for (const version of game.versions) {
        const suyos = game.trophies.filter((t) => t.platform === version.platform);
        if (suyos.length === 0) continue;
        const faltan = suyos.filter((t) => !t.unlocked);
        if (faltan.length === 0 || faltan.length > tope) continue;

        objetivos.push({
          gameId: game.id,
          title: game.title,
          art: game.art,
          platform: version.platform,
          platformName: platformName(version.platform),
          total: suyos.length,
          unlocked: suyos.length - faltan.length,
          percent: Math.round(((suyos.length - faltan.length) / suyos.length) * 100),
          // Los más comunes primero: son los que se rematan antes.
          trophies: [...faltan]
            .sort((a, b) => (b.rarity ?? -1) - (a.rarity ?? -1) || a.order - b.order)
            .slice(0, CAZA_MAX_TROFEOS)
            .map(({ id, name, description, icon, iconLocked, rarity, tier, hidden, source }) => ({
              id,
              name,
              description,
              icon,
              iconLocked,
              rarity,
              tier,
              hidden,
              source,
            })),
        });
      }
    }

    // Lo que está a un trofeo, arriba del todo; a igualdad, lo más avanzado.
    objetivos.sort((a, b) => a.total - a.unlocked - (b.total - b.unlocked) || b.percent - a.percent);
    res.json({ objetivos });
  } catch (err) {
    next(err);
  }
});

// --- Miniaturas ------------------------------------------------------------

/**
 * Rellena las miniaturas de las carátulas que se guardaron antes de que se
 * guardaran también en pequeño.
 *
 * La estantería pinta la carátula a 140 px de ancho; sin miniatura se descarga
 * la de 600×900 para eso, que en el móvil son megas tirados. Se busca la
 * miniatura por la URL de la carátula que tengas puesta, no deduciéndola del
 * nombre del fichero: si te habías quedado con una que no era la primera,
 * deducir te daría la de otra imagen.
 */
const MINIATURAS_POR_TANDA = 40;

libraryRouter.post('/games/art/thumbs', async (_req, res, next) => {
  try {
    const todos = (await store.listGames()).map(hydrateGame);
    const pendientes = todos
      .filter((g) => g.art.grid && !g.art.gridThumb && g.sources.steamgriddbId)
      .slice(0, MINIATURAS_POR_TANDA);

    let hechas = 0;
    const avisos = [];
    for (let i = 0; i < pendientes.length; i += 4) {
      await Promise.all(
        pendientes.slice(i, i + 4).map(async (game) => {
          try {
            const thumb = await sgdb.thumbDe(game.sources.steamgriddbId, game.art.grid);
            if (!thumb) return;
            await store.updateGame(game.id, (g) => {
              hydrateGame(g);
              g.art.gridThumb = thumb;
            });
            hechas += 1;
          } catch (err) {
            avisos.push(`${game.title}: ${err.message}`);
          }
        }),
      );
    }

    const sinMiniatura = todos.filter((g) => g.art.grid && !g.art.gridThumb && g.sources.steamgriddbId).length;
    res.json({
      hechas,
      // Lo que queda para otra tanda: la biblioteca puede ser más larga que el
      // tiempo que da el alojamiento para una sola petición.
      quedan: Math.max(sinMiniatura - hechas, 0),
      avisos: avisos.slice(0, 3),
    });
  } catch (err) {
    next(err);
  }
});

// --- Versiones -------------------------------------------------------------

/**
 * Añade una versión: la misma partida en otra plataforma. Es lo que permite
 * tener los trofeos de PS4 y los de Steam del mismo juego a la vez, cada uno
 * en su pestaña y con su propio progreso.
 */
libraryRouter.post('/games/:id/versions', async (req, res, next) => {
  try {
    const platform = req.body?.platform;
    if (!isPlatform(platform)) throw new ValidationError('Tienes que elegir una plataforma válida.');

    let repetida = false;
    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      if (game.versions.some((v) => v.platform === platform)) {
        repetida = true;
        return;
      }
      applyPatch(game, { versions: [...game.versions, { platform }] });
    });
    if (!updated) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    if (repetida) {
      return res.status(409).json({ error: `Ya tienes la versión de ${platformName(platform)} de este juego.` });
    }
    res.status(201).json({ game: { ...summarise(updated), trophies: updated.trophies } });
  } catch (err) {
    next(err);
  }
});

/**
 * Quita una versión con sus trofeos. Las veces que te lo pasaste en ella no se
 * pierden: se recolocan en la versión principal, que es donde estarían si
 * nunca hubieras separado las plataformas.
 */
libraryRouter.delete('/games/:id/versions/:platform', async (req, res, next) => {
  try {
    const platform = req.params.platform;
    let error = null;
    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      if (!game.versions.some((v) => v.platform === platform)) {
        error = { status: 404, message: 'Este juego no tiene ninguna versión en esa plataforma.' };
        return;
      }
      if (game.versions.length === 1) {
        error = { status: 400, message: 'Un juego necesita al menos una plataforma.' };
        return;
      }
      game.versions = game.versions.filter((v) => v.platform !== platform);
      game.platform = game.versions[0].platform;
      game.trophies = game.trophies.filter((t) => t.platform !== platform);
      for (const partida of game.replays) {
        if (partida.platform === platform) partida.platform = game.platform;
      }
      if (game.replayingOn === platform) game.replayingOn = game.platform;
    });
    if (!updated) return res.status(404).json({ error: 'Ese juego no está en tu biblioteca.' });
    if (error) return res.status(error.status).json({ error: error.message });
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

    hydrateGame(game);
    const source = String(req.body?.source ?? '');
    const syncProgress = req.body?.syncProgress !== false;
    // Los logros se importan a UNA versión del juego: la de PS4 y la de Steam
    // del mismo juego son listas distintas y no se pisan.
    const version = versionDe(game, req.body?.platform);

    let incoming;
    /** @type {Record<string, number|string>} */
    const sourcePatch = {};
    let warning = null;

    if (source === 'steam') {
      const appId = Number(req.body?.appId ?? version.steamAppId);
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
      const gameId = Number(req.body?.gameId ?? version.retroAchievementsId);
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
      const npCommunicationId = String(req.body?.npCommunicationId ?? version.psnNpCommunicationId ?? '').trim();
      if (!npCommunicationId) {
        throw new ValidationError('Hace falta el identificador del juego en PlayStation.');
      }
      const npServiceName =
        req.body?.npServiceName === 'trophy2' || req.body?.npServiceName === 'trophy'
          ? req.body.npServiceName
          : version.psnServiceName ?? 'trophy';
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
      const donde = version.platform;
      // Todo lo que se toca aquí es de esta versión: lo de las demás ni se mira.
      const deOtras = g.trophies.filter((t) => t.platform !== donde);
      const deEsta = g.trophies.filter((t) => t.platform === donde);

      // Conserva lo que ya tenías marcado a mano y los trofeos manuales.
      const previous = new Map(
        deEsta.filter((t) => t.source === source && t.externalId).map((t) => [t.externalId, t]),
      );
      const manual = deEsta.filter((t) => t.source === 'manual');
      const others = deEsta.filter((t) => t.source !== source && t.source !== 'manual');

      const merged = incoming.map((raw, index) => {
        const trophy = buildTrophy({ ...raw, platform: donde }, index);
        const old = previous.get(trophy.externalId);
        if (old) {
          trophy.id = old.id;
          // El progreso descargado manda; si no vino nada, respeta tu marca.
          trophy.unlocked = trophy.unlocked || old.unlocked;
          trophy.unlockedAt = trophy.unlockedAt ?? old.unlockedAt;
        }
        return trophy;
      });

      g.trophies = [...deOtras, ...others, ...merged, ...manual];
      const suya = g.versions.find((v) => v.platform === donde);
      if (suya) Object.assign(suya, sourcePatch);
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

    // Lo primero, los tipos de trofeo que se perdieron antes de que se
    // guardaran: al final se quedaba sin tiempo en la nube (Vercel corta a los
    // 30 s) y los platinos de antes nunca llegaban a recuperarse.
    await rellenarTipos(todos).catch((err) => avisos.push(`Tipos de trofeo: ${err.message}`));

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

    // Las horas van de una vez para toda la biblioteca: Steam las da todas en
    // una sola llamada y PlayStation en unas pocas.
    const horas = await sincronizarHoras(todos);
    avisos.push(...horas.avisos);

    res.json({
      revisados: candidatos.length,
      omitidos: todos.length - candidatos.length,
      nuevos,
      juegos: cambiados,
      horas: horas.actualizados,
      // Sólo interesan unos pocos avisos: la lista entera no la va a leer nadie.
      avisos: avisos.slice(0, 3),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Recupera el tipo (bronce, plata, oro, platino) de los trofeos de PlayStation
 * que se guardaron sin él: antes no se guardaba y se perdía al escribir. Sale
 * del catálogo del juego, que se guarda un mes en caché, así que cuesta una
 * llamada por juego la primera vez y ninguna después.
 *
 * @param {any[]} juegos ya hidratados
 * @returns {Promise<number>} cuántos juegos se han arreglado
 */
async function rellenarTipos(juegos) {
  const credenciales = await getCredentials();
  if (!credenciales.playstationNpsso) return 0;
  let arreglados = 0;
  for (const juego of juegos) {
    const versiones = juego.versions.filter(
      (v) =>
        v.psnNpCommunicationId &&
        juego.trophies.some((t) => t.platform === v.platform && t.source === 'playstation' && !t.tier),
    );
    if (versiones.length === 0) continue;
    /** @type {Array<[string, Map<string, string|null>]>} */
    const catalogos = [];
    for (const v of versiones) {
      try {
        const catalogo = await psn.getTrophies(v.psnNpCommunicationId, v.psnServiceName ?? 'trophy');
        catalogos.push([v.platform, new Map(catalogo.map((t) => [t.externalId, t.tier]))]);
      } catch {
        /* sin catálogo se queda como estaba; se reintentará la próxima vez */
      }
    }
    if (catalogos.length === 0) continue;
    await store.updateGame(juego.id, (g) => {
      hydrateGame(g);
      for (const [plataforma, tipos] of catalogos) {
        for (const t of g.trophies) {
          if (t.platform === plataforma && t.source === 'playstation' && !t.tier && t.externalId) {
            t.tier = tipos.get(t.externalId) ?? null;
          }
        }
      }
    });
    arreglados += 1;
  }
  return arreglados;
}

/**
 * Relee el progreso de un juego y marca lo que falte.
 * @param {any} game
 * @returns {Promise<{changed: number}>}
 */
async function sincronizarProgreso(game) {
  /** @type {Array<[string, string, Map<string, any>]>} plataforma, origen, progreso */
  const porVersion = [];

  // Cada versión se relee por su cuenta: si te has vuelto a pasar el juego en
  // Steam, eso no toca lo que tienes en PS4, y al revés.
  for (const version of game.versions) {
    const suyos = game.trophies.filter((t) => t.platform === version.platform);
    if (version.steamAppId && suyos.some((t) => t.source === 'steam')) {
      const progreso = await steam.getPlayerProgress(version.steamAppId);
      porVersion.push([
        version.platform,
        'steam',
        new Map([...progreso].map(([id, at]) => [id, at ? new Date(at * 1000).toISOString() : null])),
      ]);
    }
    if (version.retroAchievementsId && suyos.some((t) => t.source === 'retroachievements')) {
      porVersion.push([version.platform, 'retroachievements', await ra.getPlayerProgress(version.retroAchievementsId)]);
    }
    if (version.psnNpCommunicationId && suyos.some((t) => t.source === 'playstation')) {
      porVersion.push([
        version.platform,
        'playstation',
        await psn.getPlayerProgress(version.psnNpCommunicationId, version.psnServiceName ?? 'trophy'),
      ]);
    }
  }

  if (porVersion.length === 0) {
    throw new ValidationError('Este juego no tiene trofeos importados de Steam, RetroAchievements ni PlayStation.');
  }

  let changed = 0;
  await store.updateGame(game.id, (g) => {
    hydrateGame(g);
    for (const [plataforma, origen, progreso] of porVersion) {
      for (const trofeo of g.trophies) {
        if (trofeo.platform !== plataforma || trofeo.source !== origen || !trofeo.externalId) continue;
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
    // Las horas, de paso; que fallen no impide releer los trofeos.
    await sincronizarHoras([game]).catch(() => null);
    await rellenarTipos([game]).catch(() => null);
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

/** Marcar o desmarcar todos de golpe, dentro de una versión. */
libraryRouter.post('/games/:id/trophies/mark-all', async (req, res, next) => {
  try {
    const unlocked = Boolean(req.body?.unlocked);
    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      const donde = versionDe(game, req.body?.platform).platform;
      const now = new Date().toISOString();
      for (const trophy of game.trophies) {
        if (trophy.platform !== donde) continue;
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
      const donde = versionDe(game, req.body?.platform).platform;
      game.trophies.push(
        buildTrophy({ ...req.body, source: 'manual', platform: donde }, game.trophies.length),
      );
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

/** Vacía los trofeos de una versión (o sólo los de un origen dentro de ella). */
libraryRouter.delete('/games/:id/trophies', async (req, res, next) => {
  try {
    const source = req.query.source ? String(req.query.source) : null;
    const updated = await store.updateGame(req.params.id, (game) => {
      hydrateGame(game);
      const donde = versionDe(game, req.query.platform).platform;
      game.trophies = game.trophies.filter(
        (t) => t.platform !== donde || (source !== null && t.source !== source),
      );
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
