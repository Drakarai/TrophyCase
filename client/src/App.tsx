import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowUpDown,
  Bookmark,
  ChartColumn,
  Gamepad2,
  KeyRound,
  LibraryBig,
  Moon,
  Plus,
  RefreshCw,
  Search,
  SearchX,
  Settings,
  SlidersHorizontal,
  Star,
  Sun,
  PartyPopper,
  Target,
  Trophy,
  WifiOff,
  X,
} from 'lucide-react';
import { api, ApiError, setUnauthorizedHandler } from './lib/api';
import {
  claveAparicion,
  compararAnios,
  etiquetaAnio,
  expandirApariciones,
  versionDe,
  groupByPlatformThenYear,
  groupByYearThenPlatform,
  type SortMode,
} from './lib/format';
import type { Game, GameDetail, Platform, ProviderStatus } from './lib/types';
import { AccionesRapidas } from './components/AccionesRapidas';
import { AddGameWizard } from './components/AddGameWizard';
import { CazaSheet } from './components/CazaSheet';
import { AuthGate } from './components/AuthGate';
import { Channel } from './components/Channel';
import { GameSheet } from './components/GameSheet';
import { SettingsSheet } from './components/SettingsSheet';
import { StatsSheet } from './components/StatsSheet';
import { Toasts, useToasts } from './components/Toasts';

/** Lo que eliges en Ajustes. «Sistema» sigue al modo claro u oscuro del móvil o del PC. */
export type Tema = 'claro' | 'oscuro' | 'sistema';
type Grouping = 'year' | 'platform';
/** Los pendientes viven aparte: mezclarlos con lo pasado ahogaría la estantería. */
type Vista = 'estanteria' | 'pendientes';
type Overlay = 'add' | 'settings' | 'stats' | 'caza' | null;

/**
 * Rastro de «aquí había sesión». No es una credencial —la de verdad es la
 * cookie firmada, que el navegador guarda aparte— sino la única forma de saber,
 * estando sin cobertura, si tiene sentido enseñar la biblioteca cacheada.
 */
const SESSION_HINT = 'trophycase:sesion';
const rememberSession = () => {
  try {
    localStorage.setItem(SESSION_HINT, '1');
  } catch {
    /* modo incógnito o almacenamiento bloqueado: se sigue igual */
  }
};
const forgetSession = () => {
  try {
    localStorage.removeItem(SESSION_HINT);
  } catch {
    /* ídem */
  }
};
const rememberedSession = () => {
  try {
    return localStorage.getItem(SESSION_HINT) === '1';
  } catch {
    return false;
  }
};

/** El tema guardado. Los nombres de la versión anterior se traducen solos. */
function leerTema(): Tema {
  try {
    const guardado = localStorage.getItem('trophycase:theme');
    if (guardado === 'claro' || guardado === 'oscuro' || guardado === 'sistema') return guardado;
    if (guardado === 'wii') return 'claro';
    if (guardado === 'steam') return 'oscuro';
  } catch {
    /* almacenamiento bloqueado */
  }
  return 'sistema';
}

const SORT_LABELS: Record<SortMode, string> = {
  title: 'Título',
  rating: 'Nota',
  recent: 'Más reciente',
  trophies: 'Trofeos',
};

export function App() {
  const { toasts, notify, dismiss } = useToasts();

  // `null` mientras se consulta al servidor: no se pinta nada hasta saber si
  // hay sesión, para no enseñar la biblioteca vacía por un instante.
  const [auth, setAuth] = useState<{ hasAccount: boolean; loggedIn: boolean } | null>(null);

  const [tema, setTema] = useState<Tema>(leerTema);
  const [sistemaOscuro, setSistemaOscuro] = useState(
    () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
  );
  const oscuro = tema === 'oscuro' || (tema === 'sistema' && sistemaOscuro);
  const [grouping, setGrouping] = useState<Grouping>(
    () => (localStorage.getItem('trophycase:grouping') as Grouping) || 'year',
  );
  const [sort, setSort] = useState<SortMode>(() => (localStorage.getItem('trophycase:sort') as SortMode) || 'title');

  const [games, setGames] = useState<Game[]>([]);
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [families, setFamilies] = useState<string[]>([]);
  // Cuántos juegos te has propuesto pasarte este año. 0 = sin objetivo.
  const [objetivoAnual, setObjetivoAnual] = useState(0);
  const [providers, setProviders] = useState<ProviderStatus>({
    steamgriddb: false,
    steam: false,
    steamProgress: false,
    retroachievements: false,
    playstation: false,
    igdb: false,
  });
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(() => !navigator.onLine);

  const [query, setQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<string | null>(null);
  // `null` = todos los años; `'desconocido'` = sólo los que no tienen año.
  const [yearFilter, setYearFilter] = useState<number | 'desconocido' | null>(null);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [busquedaAbierta, setBusquedaAbierta] = useState(false);
  // El juego cuyo menú de pulsación larga está abierto.
  const [accionesDe, setAccionesDe] = useState<Game | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [arribaVisible, setArribaVisible] = useState(false);
  // Para plegar los años una sola vez por modo de agrupación, y no volver a
  // hacerlo cada vez que cambian los datos.
  const plegadoInicial = useRef<Set<string>>(new Set());

  const [vista, setVista] = useState<Vista>('estanteria');
  const [sincronizando, setSincronizando] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [openGame, setOpenGame] = useState<GameDetail | null>(null);

  const platformMap = useMemo(() => new Map(platforms.map((p) => [p.slug, p])), [platforms]);

  // Atajo del icono en Android: mantener pulsado → «Añadir un juego».
  useEffect(() => {
    if (!auth?.loggedIn) return;
    const parametros = new URLSearchParams(window.location.search);
    if (parametros.get('accion') !== 'anadir') return;
    setOverlay('add');
    // Se limpia la URL para que recargar no vuelva a abrirlo.
    window.history.replaceState({}, '', window.location.pathname);
  }, [auth?.loggedIn]);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      forgetSession();
      setAuth((current) => (current ? { ...current, loggedIn: false } : current));
    });
    api
      .authState()
      .then((state) => {
        if (state.loggedIn) rememberSession();
        else forgetSession();
        setAuth(state);
      })
      .catch((err: ApiError) => {
        // Sin conexión no se puede preguntar al servidor. Si la última vez
        // habías entrado, se da por buena la sesión y se enseña la estantería
        // que guardó el service worker; en cuanto vuelva la red, cualquier
        // 401 devuelve a la pantalla de acceso.
        const offline = err.status === 0 && rememberedSession();
        setAuth({ hasAccount: true, loggedIn: offline });
      });
  }, []);

  useEffect(() => {
    const consulta = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!consulta) return;
    const alCambiar = (event: MediaQueryListEvent) => setSistemaOscuro(event.matches);
    consulta.addEventListener('change', alCambiar);
    return () => consulta.removeEventListener('change', alCambiar);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = oscuro ? 'dark' : 'light';
    try {
      localStorage.setItem('trophycase:theme', tema);
    } catch {
      /* sin almacenamiento: el tema dura lo que la pestaña */
    }
    // Que la barra de estado del móvil acompañe al tema.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#0b0b0d' : '#f6f6f7');
  }, [tema, oscuro]);
  useEffect(() => localStorage.setItem('trophycase:grouping', grouping), [grouping]);
  useEffect(() => localStorage.setItem('trophycase:sort', sort), [sort]);

  const refresh = useCallback(async () => {
    try {
      setGames(await api.listGames());
    } catch (err) {
      // Sin cobertura y sin copia guardada no hay nada que enseñar; el aviso
      // de «sin conexión» ya lo explica, así que no se repite en un mensaje.
      if ((err as ApiError).status !== 0) notify((err as ApiError).message, 'bad');
    } finally {
      setLoading(false);
    }
    try {
      // Estas no se cachean: sin red simplemente conservamos lo último que había.
      const [estado, prefs] = await Promise.all([api.providers(), api.preferences()]);
      setProviders(estado);
      setObjetivoAnual(prefs.objetivoAnual);
    } catch {
      /* se mantiene el estado anterior */
    }
  }, [notify]);

  useEffect(() => {
    if (!auth?.loggedIn) return;
    api
      .platforms()
      .then((data) => {
        setPlatforms(data.platforms);
        setFamilies(data.families);
      })
      .catch((err: ApiError) => notify(err.message, 'bad'));
    void refresh();
  }, [auth?.loggedIn, refresh, notify]);

  // Un juego se abre pidiendo su ficha completa (los listados no traen trofeos).
  const openDetail = useCallback(
    (game: Game) => {
      api
        .getGame(game.id)
        .then(setOpenGame)
        .catch((err: ApiError) => notify(err.message, 'bad'));
    },
    [notify],
  );

  /** Un cambio en la ficha se refleja en la estantería sin recargar todo. */
  const applyGame = useCallback((updated: GameDetail) => {
    setOpenGame(updated);
    setGames((current) => current.map((game) => (game.id === updated.id ? { ...updated } : game)));
  }, []);

  /**
   * Un cambio suelto desde el menú de la pulsación larga. Se pinta antes de
   * que conteste el servidor: son cambios de un bit y la espera se nota mucho
   * cuando lo único que querías era marcar un favorito.
   */
  const cambioRapido = useCallback(
    (game: Game, patch: Record<string, unknown>, mensaje: string) => {
      const previo = games;
      setGames((current) => current.map((g) => (g.id === game.id ? { ...g, ...(patch as Partial<Game>) } : g)));
      api
        .updateGame(game.id, patch)
        .then((actualizado) => {
          setGames((current) => current.map((g) => (g.id === actualizado.id ? { ...actualizado } : g)));
          notify(mensaje, 'good');
        })
        .catch((err: ApiError) => {
          setGames(previo);
          notify(err.message, 'bad');
        });
    },
    [games, notify],
  );

  const removeGame = useCallback((id: string) => {
    setGames((current) => current.filter((game) => game.id !== id));
    setOpenGame(null);
  }, []);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return games.filter((game) => {
      if (needle && !game.title.toLowerCase().includes(needle) && !game.review.toLowerCase().includes(needle)) {
        return false;
      }
      // Un juego pasado en PS4 y rejugado en Steam sale con las dos.
      if (platformFilter && !game.versions.some((v) => v.platform === platformFilter)) return false;
      if (yearFilter !== null) {
        const buscado = yearFilter === 'desconocido' ? null : yearFilter;
        const coincide =
          game.year === buscado || game.replays.some((replay) => replay.year === buscado);
        if (!coincide) return false;
      }
      if (onlyFavorites && !game.favorite) return false;
      return true;
    });
  }, [games, query, platformFilter, yearFilter, onlyFavorites]);

  /**
   * Lo que tienes entre manos, arriba de la estantería: lo que estás jugando
   * por primera vez (que no tiene año todavía) y lo que estás rejugando.
   *
   * Una rejugada NO le quita su sitio en la estantería al juego: ya te lo
   * pasaste en su año, y eso no deja de ser verdad porque lo hayas vuelto a
   * empezar. Sale en los dos lados.
   */
  const jugando = useMemo(
    () =>
      visible
        .filter((game) => game.status === 'playing' || Boolean(game.replayingOn))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [visible],
  );
  const pendientes = useMemo(
    () => visible.filter((game) => game.status === 'pending').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [visible],
  );
  // Un juego rejugado aparece en todos los años en que te lo pasaste.
  const apariciones = useMemo(
    () => expandirApariciones(visible.filter((game) => game.status === 'beaten')),
    [visible],
  );

  const yearSections = useMemo(
    () => (grouping === 'year' ? groupByYearThenPlatform(apariciones, platformMap, sort) : []),
    [grouping, apariciones, platformMap, sort],
  );
  const platformSections = useMemo(
    () => (grouping === 'platform' ? groupByPlatformThenYear(apariciones, platformMap, sort) : []),
    [grouping, apariciones, platformMap, sort],
  );

  const usedPlatforms = useMemo(() => {
    const slugs = new Set(games.flatMap((g) => g.versions.map((v) => v.platform)));
    return platforms.filter((p) => slugs.has(p.slug));
  }, [games, platforms]);

  const usedYears = useMemo(() => {
    const años = new Set<number | null>();
    for (const game of games) {
      if (game.status !== 'beaten') continue;
      años.add(game.year);
      for (const replay of game.replays) años.add(replay.year);
    }
    return [...años].sort(compararAnios);
  }, [games]);

  // En móvil los filtros van plegados, así que el botón lleva la cuenta de
  // cuántos están puestos: si no, no se ve que la lista está recortada.
  const pendientesTotal = useMemo(() => games.filter((g) => g.status === 'pending').length, [games]);
  const pasadosTotal = useMemo(() => games.filter((g) => g.status === 'beaten').length, [games]);
  const jugandoTotal = useMemo(
    () => games.filter((g) => g.status === 'playing' || Boolean(g.replayingOn)).length,
    [games],
  );

  // «/» lleva al buscador, como en casi cualquier web con uno.
  const buscador = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const alPulsar = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      const donde = event.target as HTMLElement | null;
      if (donde && (donde.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(donde.tagName))) return;
      if (!buscador.current || document.querySelector('.overlay')) return;
      event.preventDefault();
      buscador.current.focus();
    };
    document.addEventListener('keydown', alPulsar);
    return () => document.removeEventListener('keydown', alPulsar);
  }, []);

  // Las consolas que más aparecen en tu biblioteca. Al añadir un juego suelen
  // ser las que buscas, y así no hay que recorrer la lista entera cada vez.
  const consolasFrecuentes = useMemo(() => {
    const cuenta = new Map<string, number>();
    for (const game of games) {
      for (const version of game.versions) cuenta.set(version.platform, (cuenta.get(version.platform) ?? 0) + 1);
    }
    return [...cuenta.entries()].sort((a, b) => b[1] - a[1]).map(([slug]) => slug);
  }, [games]);

  const activeFilters = (yearFilter ? 1 : 0) + (platformFilter ? 1 : 0) + (onlyFavorites ? 1 : 0);

  /**
   * Cuántas veces te has pasado algo este año. Cuenta partidas, no juegos: si
   * te pasaste dos veces el mismo, son dos. Y se cuenta sobre la biblioteca
   * entera, no sobre lo que dejen ver los filtros.
   */
  const pasadosEsteAnio = useMemo(() => {
    const anio = new Date().getFullYear();
    let cuenta = 0;
    for (const game of games) {
      if (game.status !== 'beaten') continue;
      if (game.year === anio) cuenta += 1;
      for (const replay of game.replays) if (replay.year === anio) cuenta += 1;
    }
    return cuenta;
  }, [games]);

  /** Relee de una vez el progreso de todos los juegos con trofeos enganchados. */
  const sincronizarTodo = useCallback(async () => {
    setSincronizando(true);
    try {
      const resultado = await api.syncAllTrophies();
      await refresh();
      if (resultado.nuevos > 0) {
        const cabeza = resultado.juegos.slice(0, 3).map((j) => `${j.title} (+${j.nuevos})`).join(', ');
        const resto = resultado.juegos.length > 3 ? ` y ${resultado.juegos.length - 3} más` : '';
        notify(`${resultado.nuevos} trofeos nuevos: ${cabeza}${resto}.`, 'good');
      } else if (resultado.revisados === 0) {
        notify('Ningún juego tiene trofeos de Steam, RetroAchievements o PlayStation enganchados todavía.');
      } else {
        notify(`Al día: ${resultado.revisados} juegos revisados, nada nuevo.`, 'good');
      }
      for (const aviso of resultado.avisos) notify(aviso, 'bad');
    } catch (err) {
      notify((err as ApiError).message, 'bad');
    } finally {
      setSincronizando(false);
    }
  }, [notify, refresh]);

  const toggleSection = (key: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const esMovil = () => window.matchMedia('(max-width: 760px)').matches;

  /**
   * En el móvil la estantería entera son varias pantallas de scroll. Se abre
   * sólo la sección más reciente y el resto quedan plegadas: así lo que ves al
   * entrar es un índice corto de años en el que tocas el que buscas.
   *
   * Sólo la primera vez de cada agrupación; a partir de ahí manda lo que hayas
   * abierto o cerrado tú.
   */
  useEffect(() => {
    if (!esMovil() || plegadoInicial.current.has(grouping)) return;
    const claves =
      grouping === 'year'
        ? yearSections.map((s) => `y-${s.year ?? 'desconocido'}`)
        : platformSections.map((s) => `p-${s.slug}`);
    if (claves.length === 0) return;
    plegadoInicial.current.add(grouping);
    setCollapsed((actual) => {
      const siguiente = new Set(actual);
      for (const clave of claves.slice(1)) siguiente.add(clave);
      return siguiente;
    });
  }, [grouping, yearSections, platformSections]);

  // El botón de volver arriba sólo aparece cuando de verdad hace falta.
  useEffect(() => {
    const alDesplazar = () => setArribaVisible(window.scrollY > 900);
    alDesplazar();
    window.addEventListener('scroll', alDesplazar, { passive: true });
    return () => window.removeEventListener('scroll', alDesplazar);
  }, []);


  if (auth === null) {
    return (
      <div className="gate">
        <span className="spinner" />
      </div>
    );
  }

  if (!auth.loggedIn) {
    return (
      <AuthGate
        hasAccount={auth.hasAccount}
        onDone={() => {
          rememberSession();
          setAuth({ hasAccount: true, loggedIn: true });
        }}
      />
    );
  }

  const titulo = vista === 'estanteria' ? 'Estantería' : 'Pendientes';
  const subtitulo =
    vista === 'estanteria'
      ? `${pasadosTotal} ${pasadosTotal === 1 ? 'juego pasado' : 'juegos pasados'}${
          jugandoTotal > 0 ? ` · ${jugandoTotal} jugando ahora` : ''
        }`
      : `${pendientesTotal} ${pendientesTotal === 1 ? 'juego por jugar' : 'juegos por jugar'}`;
  const cambiarVista = (siguiente: Vista) => {
    setVista(siguiente);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="app">
      {/* Escritorio: la navegación vive en una barra lateral fija. */}
      <aside className="sidebar" aria-label="Navegación">
        <div className="sidebar__marca">
          <span className="marca" aria-hidden>
            <Trophy />
          </span>
          TrophyCase
        </div>

        <button type="button" className="btn btn--primary sidebar__anadir" onClick={() => setOverlay('add')}>
          <Plus aria-hidden /> Añadir juego
        </button>

        <nav className="nav">
          <span className="nav__seccion">Biblioteca</span>
          <button
            type="button"
            className="nav__item"
            aria-current={vista === 'estanteria' ? 'page' : undefined}
            onClick={() => cambiarVista('estanteria')}
          >
            <LibraryBig aria-hidden /> Estantería
            <span className="nav__cuenta">{pasadosTotal}</span>
          </button>
          <button
            type="button"
            className="nav__item"
            aria-current={vista === 'pendientes' ? 'page' : undefined}
            onClick={() => cambiarVista('pendientes')}
          >
            <Bookmark aria-hidden /> Pendientes
            {pendientesTotal > 0 && <span className="nav__cuenta">{pendientesTotal}</span>}
          </button>

          <span className="nav__seccion">Trofeos</span>
          <button
            type="button"
            className="nav__item"
            aria-pressed={overlay === 'caza'}
            onClick={() => setOverlay('caza')}
          >
            <Trophy aria-hidden /> Cazador de platinos
          </button>
          <button
            type="button"
            className="nav__item"
            aria-pressed={overlay === 'stats'}
            onClick={() => setOverlay('stats')}
          >
            <ChartColumn aria-hidden /> Tus números
          </button>
        </nav>

        <div className="sidebar__pie">
          <button
            type="button"
            className="nav__item"
            onClick={() => setTema(oscuro ? 'claro' : 'oscuro')}
            aria-label={oscuro ? 'Cambiar al tema claro' : 'Cambiar al tema oscuro'}
          >
            {oscuro ? <Sun aria-hidden /> : <Moon aria-hidden />} {oscuro ? 'Tema claro' : 'Tema oscuro'}
          </button>
          <button
            type="button"
            className="nav__item"
            aria-pressed={overlay === 'settings'}
            onClick={() => setOverlay('settings')}
          >
            <Settings aria-hidden /> Ajustes
          </button>
        </div>
      </aside>

      <div className="app__main">
        <header className="pagehead">
          <div className="pagehead__inner">
            {busquedaAbierta ? (
              // En el móvil la cabecera es de una sola fila, así que el
              // buscador ocupa su sitio en lugar de añadir otra.
              <div className="pagehead__busqueda">
                <div className="field field--grow">
                  <Search aria-hidden />
                  <input
                    autoFocus
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Buscar en tu estantería…"
                    aria-label="Buscar en tu estantería"
                  />
                </div>
                <button
                  type="button"
                  className="btn btn--icon btn--ghost"
                  aria-label="Cerrar la búsqueda"
                  onClick={() => {
                    setQuery('');
                    setBusquedaAbierta(false);
                  }}
                >
                  <X />
                </button>
              </div>
            ) : (
              <>
                <span className="marca" aria-hidden>
                  <Trophy />
                </span>
                <div className="pagehead__titulos">
                  <h1 className="pagehead__titulo">{titulo}</h1>
                  {!loading && <p className="pagehead__sub">{subtitulo}</p>}
                </div>

                {games.length > 0 && (
                  <div className="field pagehead__buscar">
                    <Search aria-hidden />
                    <input
                      ref={buscador}
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          setQuery('');
                          event.currentTarget.blur();
                        }
                      }}
                      placeholder="Buscar en tu estantería…"
                      aria-label="Buscar en tu estantería"
                    />
                    {!query && (
                      <span className="kbd" aria-hidden>
                        /
                      </span>
                    )}
                  </div>
                )}

                {/* Móvil y tableta: lo que en el escritorio está en la barra lateral. */}
                <div className="pagehead__acciones">
                  {games.length > 0 && (
                    <button
                      type="button"
                      className="btn btn--icon btn--ghost pagehead__lupa"
                      aria-label={query ? `Buscar (ahora: ${query})` : 'Buscar'}
                      aria-pressed={Boolean(query)}
                      onClick={() => setBusquedaAbierta(true)}
                    >
                      <Search />
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--icon btn--ghost"
                    aria-label="Ajustes"
                    title="Ajustes"
                    onClick={() => setOverlay('settings')}
                  >
                    <Settings />
                  </button>
                </div>
              </>
            )}
          </div>
        </header>

      <main className="contenido">
        {offline && (
          <div className="note note--warn">
            <WifiOff aria-hidden />
            <span>
              Sin conexión. Puedes mirar tu estantería, pero no añadir juegos ni guardar cambios hasta que vuelva la red.
            </span>
          </div>
        )}

        {!loading && !offline && !providers.steamgriddb && (
          <div className="note note--warn">
            <KeyRound aria-hidden />
            <span style={{ flex: 1 }}>
              Falta la clave de SteamGridDB: sin ella no se pueden buscar juegos ni traer carátulas.
            </span>
            <button type="button" className="btn btn--sm" onClick={() => setOverlay('settings')}>
              Configurarla
            </button>
          </div>
        )}

        {games.length > 0 && (
          <>
            <div className="toolbar">
              {vista === 'estanteria' && (
                <div className="segmented segmented--sm" role="group" aria-label="Agrupar la estantería">
                  <button
                    type="button"
                    className="segmented__opcion"
                    aria-pressed={grouping === 'year'}
                    onClick={() => setGrouping('year')}
                  >
                    Año
                  </button>
                  <button
                    type="button"
                    className="segmented__opcion"
                    aria-pressed={grouping === 'platform'}
                    onClick={() => setGrouping('platform')}
                  >
                    Consola
                  </button>
                </div>
              )}

              <label className="toolbar__orden">
                <ArrowUpDown aria-hidden />
                <select value={sort} onChange={(event) => setSort(event.target.value as SortMode)} aria-label="Ordenar">
                  {(Object.keys(SORT_LABELS) as SortMode[]).map((mode) => (
                    <option key={mode} value={mode}>
                      {SORT_LABELS[mode]}
                    </option>
                  ))}
                </select>
              </label>

              <div className="spacer" />

              <button
                type="button"
                className="btn btn--sm filters__toggle"
                aria-expanded={filtersOpen}
                aria-label={activeFilters > 0 ? `Filtros (${activeFilters} puestos)` : 'Filtros'}
                onClick={() => setFiltersOpen((v) => !v)}
              >
                <SlidersHorizontal aria-hidden />
                <span className="toolbar__filtros-texto">Filtros</span>
                {activeFilters > 0 && <span className="chip__contador">{activeFilters}</span>}
              </button>

              {(providers.steamProgress || providers.retroachievements || providers.playstation) && (
                <button
                  type="button"
                  className="btn btn--sm btn--icon"
                  disabled={sincronizando || offline}
                  onClick={() => void sincronizarTodo()}
                  title="Sincronizar los trofeos de todos los juegos"
                  aria-label="Sincronizar los trofeos de todos los juegos"
                >
                  {sincronizando ? <span className="spinner" /> : <RefreshCw />}
                </button>
              )}
            </div>

            {filtersOpen && (
              <div className="filtros">
                {vista === 'estanteria' && usedYears.length > 0 && (
                  <div className="filtros__grupo">
                    <span className="etiqueta">Año</span>
                    <div className="chips">
                      <button
                        type="button"
                        className="chip"
                        aria-pressed={yearFilter === null}
                        onClick={() => setYearFilter(null)}
                      >
                        Todos
                      </button>
                      {usedYears.map((year) => {
                        const clave = year === null ? ('desconocido' as const) : year;
                        return (
                          <button
                            key={clave}
                            type="button"
                            className="chip"
                            aria-pressed={yearFilter === clave}
                            onClick={() => setYearFilter(yearFilter === clave ? null : clave)}
                          >
                            {etiquetaAnio(year)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {usedPlatforms.length > 1 && (
                  <div className="filtros__grupo">
                    <span className="etiqueta">Consola</span>
                    <div className="chips">
                      {usedPlatforms.map((platform) => (
                        <button
                          key={platform.slug}
                          type="button"
                          className="chip"
                          aria-pressed={platformFilter === platform.slug}
                          onClick={() => setPlatformFilter(platformFilter === platform.slug ? null : platform.slug)}
                        >
                          <span className="chip__dot" style={{ background: platform.accent }} />
                          {platform.short}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="filtros__pie">
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={onlyFavorites}
                    onClick={() => setOnlyFavorites((v) => !v)}
                  >
                    <Star aria-hidden />
                    Sólo favoritos
                  </button>
                  <div className="spacer" />
                  {activeFilters > 0 && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => {
                        setYearFilter(null);
                        setPlatformFilter(null);
                        setOnlyFavorites(false);
                      }}
                    >
                      Quitar filtros
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {loading && (
          <div className="channels">
            {Array.from({ length: 10 }, (_, i) => (
              <div key={i} className="skeleton" style={{ aspectRatio: '2 / 3.35' }} />
            ))}
          </div>
        )}

        {!loading && vista === 'estanteria' && games.length === 0 && (
          <div className="empty">
            <div className="empty__mark">
              <Gamepad2 aria-hidden />
            </div>
            <h2>Tu estantería está vacía</h2>
            <p>
              Añade el primer juego que te hayas pasado: se busca por nombre, se queda con su carátula y lo colocas
              en su año y su consola.
            </p>
            <button type="button" className="btn btn--primary" onClick={() => setOverlay('add')}>
              Añadir mi primer juego
            </button>
          </div>
        )}

        {!loading && vista === 'estanteria' && games.length > 0 && apariciones.length === 0 && jugando.length === 0 && (
          <div className="empty">
            <div className="empty__mark">
              <SearchX aria-hidden />
            </div>
            <h2>Nada coincide con eso</h2>
            <p>Prueba a quitar algún filtro.</p>
          </div>
        )}

        {vista === 'pendientes' && (
          <>
            {pendientes.length === 0 ? (
              <div className="empty">
                <div className="empty__mark">
                  <Bookmark aria-hidden />
                </div>
                <h2>{pendientesTotal === 0 ? 'Nada pendiente' : 'Nada coincide con eso'}</h2>
                <p>
                  {pendientesTotal === 0
                    ? 'Aquí van los juegos que quieres jugar. Al añadir uno, elige «Lo tengo pendiente»; cuando lo empieces, un toque y pasa a «Ahora jugando».'
                    : 'Prueba a quitar algún filtro.'}
                </p>
                {pendientesTotal === 0 && (
                  <button type="button" className="btn btn--primary" onClick={() => setOverlay('add')}>
                    Añadir un pendiente
                  </button>
                )}
              </div>
            ) : (
              <section className="year">
                <div className="year__head" style={{ cursor: 'default' }}>
                  <span className="year__plate">
                    Pendientes
                    <small>
                      {pendientes.length} {pendientes.length === 1 ? 'juego' : 'juegos'}
                    </small>
                  </span>
                  <span className="year__rule" />
                </div>
                <div className="channels">
                  {pendientes.map((game) => (
                    <Channel
                      key={game.id}
                      game={game}
                      platform={platformMap.get(game.platform)}
                      onOpen={openDetail}
                      onQuickActions={setAccionesDe}
                      showPlatform
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {vista === 'estanteria' && objetivoAnual > 0 && (
          <Objetivo hechos={pasadosEsteAnio} meta={objetivoAnual} />
        )}

        {vista === 'estanteria' && jugando.length > 0 && (
          <section className="year playing">
            <div className="year__head" style={{ cursor: 'default' }}>
              <span className="year__plate year__plate--playing">
                <span className="playing__pulse" />
                Ahora jugando
                <small>
                  {jugando.length} {jugando.length === 1 ? 'juego' : 'juegos'}
                </small>
              </span>
              <span className="year__rule" />
            </div>
            <div className="channels">
              {jugando.map((game) => (
                <Channel
                  key={game.id}
                  game={game}
                  // Si lo estás rejugando, lo que importa es la versión que
                  // tienes entre manos, no la principal.
                  platform={platformMap.get(game.replayingOn ?? game.platform)}
                  stats={versionDe(game, game.replayingOn ?? game.platform)?.trophyStats}
                  rejugando={Boolean(game.replayingOn)}
                  onOpen={openDetail}
                  onQuickActions={setAccionesDe}
                  showPlatform
                />
              ))}
            </div>
          </section>
        )}

        {vista === 'estanteria' &&
          grouping === 'year' &&
          yearSections.map((section) => {
            const key = `y-${section.year}`;
            const isOpen = !collapsed.has(key);
            return (
              <section className="year" key={key}>
                <div className="year__head" onClick={() => toggleSection(key)}>
                  <span className={`year__caret${isOpen ? '' : ' year__caret--closed'}`}>▼</span>
                  <span className={`year__plate${section.year === null ? ' year__plate--sinanio' : ''}`}>
                    {etiquetaAnio(section.year)}
                    <small>
                      {section.total} {section.total === 1 ? 'juego' : 'juegos'}
                    </small>
                  </span>
                  <span className="year__rule" />
                </div>
                {isOpen &&
                  section.groups.map((group) => {
                    const platform = platformMap.get(group.slug);
                    return (
                      <div className="console" key={group.slug}>
                        <div className="console__head">
                          <span className="console__badge">
                            <span className="console__dot" style={{ background: platform?.accent ?? '#888' }} />
                            {platform?.name ?? group.slug}
                          </span>
                          <span className="console__count">{group.apariciones.length}</span>
                        </div>
                        <div className="channels">
                          {group.apariciones.map((aparicion) => (
                            <Channel
                              key={claveAparicion(aparicion)}
                              game={aparicion.game}
                              platform={platform}
                              onOpen={openDetail}
                              onQuickActions={setAccionesDe}
                              vez={aparicion.vez}
                              veces={aparicion.veces}
                              stats={aparicion.trophyStats}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
              </section>
            );
          })}

        {vista === 'estanteria' &&
          grouping === 'platform' &&
          platformSections.map((section) => {
            const key = `p-${section.slug}`;
            const isOpen = !collapsed.has(key);
            const platform = platformMap.get(section.slug);
            return (
              <section className="year" key={key}>
                <div className="year__head" onClick={() => toggleSection(key)}>
                  <span className={`year__caret${isOpen ? '' : ' year__caret--closed'}`}>▼</span>
                  <span className="year__plate">
                    <span
                      className="console__dot"
                      style={{ background: platform?.accent ?? '#888', width: 15, height: 15 }}
                    />
                    {platform?.name ?? section.slug}
                    <small>
                      {section.total} {section.total === 1 ? 'juego' : 'juegos'}
                    </small>
                  </span>
                  <span className="year__rule" />
                </div>
                {isOpen &&
                  section.groups.map((group) => (
                    <div className="console" key={group.year ?? 'desconocido'}>
                      <div className="console__head">
                        <span className="console__badge">{etiquetaAnio(group.year)}</span>
                        <span className="console__count">{group.apariciones.length}</span>
                      </div>
                      <div className="channels">
                        {group.apariciones.map((aparicion) => (
                          <Channel
                            key={claveAparicion(aparicion)}
                            game={aparicion.game}
                            platform={platform}
                            onOpen={openDetail}
                            onQuickActions={setAccionesDe}
                            vez={aparicion.vez}
                            veces={aparicion.veces}
                            stats={aparicion.trophyStats}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
              </section>
            );
          })}
      </main>
      </div>

      {arribaVisible && vista === 'estanteria' && (
        <button
          type="button"
          className="subir"
          aria-label="Volver arriba"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <ArrowUp />
        </button>
      )}

      {/* Móvil y tableta: pestañas abajo, al alcance del pulgar. */}
      <nav className="tabbar" aria-label="Navegación">
        <button
          type="button"
          className="tab"
          aria-current={vista === 'estanteria' && !overlay ? 'page' : undefined}
          onClick={() => cambiarVista('estanteria')}
        >
          <LibraryBig aria-hidden />
          <span>Estantería</span>
        </button>
        <button
          type="button"
          className="tab"
          aria-current={vista === 'pendientes' && !overlay ? 'page' : undefined}
          onClick={() => cambiarVista('pendientes')}
        >
          <Bookmark aria-hidden />
          <span>Pendientes</span>
        </button>
        <button type="button" className="tab tab--anadir" onClick={() => setOverlay('add')} aria-label="Añadir un juego">
          <span className="tab__burbuja">
            <Plus aria-hidden />
          </span>
        </button>
        <button type="button" className="tab" aria-pressed={overlay === 'caza'} onClick={() => setOverlay('caza')}>
          <Trophy aria-hidden />
          <span>Cazador</span>
        </button>
        <button type="button" className="tab" aria-pressed={overlay === 'stats'} onClick={() => setOverlay('stats')}>
          <ChartColumn aria-hidden />
          <span>Números</span>
        </button>
      </nav>

      {overlay === 'add' && (
        <AddGameWizard
          platforms={platforms}
          families={families}
          consolasFrecuentes={consolasFrecuentes}
          notify={notify}
          onClose={() => setOverlay(null)}
          onCreated={(game) => {
            setOverlay(null);
            setGames((current) => [...current, game]);
            setOpenGame(game);
            notify(`«${game.title}» a la estantería.`, 'good');
          }}
        />
      )}

      {overlay === 'settings' && (
        <SettingsSheet
          tema={tema}
          onTema={setTema}
          onClose={() => setOverlay(null)}
          onSaved={() => void refresh()}
          onLoggedOut={() => {
            forgetSession();
            navigator.serviceWorker?.controller?.postMessage({ type: 'clear-private-cache' });
            setAuth({ hasAccount: true, loggedIn: false });
          }}
          notify={notify}
        />
      )}

      {overlay === 'caza' && (
        <CazaSheet
          games={games}
          onOpen={(game) => {
            setOverlay(null);
            openDetail(game);
          }}
          onClose={() => setOverlay(null)}
          notify={notify}
        />
      )}

      {overlay === 'stats' && (
        <StatsSheet games={games} platforms={platformMap} onClose={() => setOverlay(null)} />
      )}

      {accionesDe && (
        <AccionesRapidas
          game={accionesDe}
          platform={platformMap.get(accionesDe.platform)}
          onClose={() => setAccionesDe(null)}
          onOpen={openDetail}
          onPatch={cambioRapido}
        />
      )}

      {openGame && (
        <GameSheet
          game={openGame}
          platforms={platforms}
          families={families}
          providers={providers}
          notify={notify}
          onChange={applyGame}
          onSavedInBackground={(updated) =>
            setGames((current) => current.map((g) => (g.id === updated.id ? { ...updated } : g)))
          }
          onDelete={removeGame}
          onClose={() => setOpenGame(null)}
        />
      )}

      <Toasts toasts={toasts} dismiss={dismiss} />
    </div>
  );
}

/** El objetivo del año: cuántos juegos te propusiste pasarte y cuántos llevas. */
function Objetivo({ hechos, meta }: { hechos: number; meta: number }) {
  const anio = new Date().getFullYear();
  const cumplido = hechos >= meta;
  // Al pasarte de la meta la barra se queda llena en vez de desbordarse.
  const porcentaje = Math.min(Math.round((hechos / meta) * 100), 100);

  // Cuánto llevas del año, para saber si vas sobrado o a rebufo.
  const inicio = new Date(anio, 0, 1).getTime();
  const transcurrido = (Date.now() - inicio) / (new Date(anio + 1, 0, 1).getTime() - inicio);
  const esperados = meta * transcurrido;

  return (
    <section className={`objetivo${cumplido ? ' objetivo--cumplido' : ''}`}>
      <div className="objetivo__cabeza">
        <span className="objetivo__titulo">
          {cumplido ? <PartyPopper aria-hidden /> : <Target aria-hidden />} Objetivo de {anio}
        </span>
        <span className="objetivo__cuenta">
          <b>{hechos}</b> de {meta}
        </span>
      </div>
      <div className="progress objetivo__barra">
        <div
          className={`progress__fill${cumplido ? ' progress__fill--done' : ''}`}
          style={{ width: `${porcentaje}%` }}
        />
        {/* Dónde deberías ir a estas alturas del año. */}
        {!cumplido && <span className="objetivo__marca" style={{ left: `${Math.min(transcurrido * 100, 100)}%` }} />}
      </div>
      <p className="objetivo__pie">
        {cumplido
          ? hechos > meta
            ? `Te has pasado ${hechos - meta} más de los que te propusiste.`
            : '¡Cumplido! Puedes subirlo en Ajustes.'
          : hechos >= esperados
            ? `Vas bien: a estas alturas del año tocaban ${Math.floor(esperados)}.`
            : `Te faltan ${meta - hechos}. A estas alturas del año tocaban ${Math.floor(esperados)}.`}
      </p>
    </section>
  );
}
