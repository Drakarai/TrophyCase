import type { Game, Platform, TrophyStats, Version } from './types';

export const RATING_STEPS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

/** "4,5" con coma, que es como se escribe en castellano. */
export function formatRating(rating: number | null): string {
  if (rating === null) return 'Sin nota';
  return rating.toLocaleString('es-ES', { minimumFractionDigits: rating % 1 ? 1 : 0 });
}

export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export const SOURCE_LABEL: Record<string, string> = {
  steam: 'Steam',
  retroachievements: 'RetroAchievements',
  playstation: 'PlayStation',
  manual: 'Manual',
  steamgriddb: 'SteamGridDB',
  igdb: 'IGDB',
};

/** Texto que explica de dónde ha salido una plataforma sugerida. */
export function describeSources(sources: string[]): string {
  const names = sources.map((s) => SOURCE_LABEL[s] ?? s);
  if (names.length === 0) return '';
  if (names.length === 1) return `según ${names[0]}`;
  return `según ${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;
}

export type SortMode = 'title' | 'rating' | 'recent' | 'trophies';

/**
 * Una vez que te pasaste un juego, en un año concreto.
 *
 * Un juego rejugado produce varias apariciones —una por año— sin que haya que
 * duplicar el registro. La estantería se construye sobre esto, no sobre los
 * juegos directamente.
 */
export interface Aparicion {
  game: Game;
  /** `null` = te lo pasaste pero no recuerdas cuándo. */
  year: number | null;
  /** 1 = la primera vez que te lo pasaste, 2 = la segunda… */
  vez: number;
  /** Cuántas veces te lo has pasado en total. */
  veces: number;
  /** En qué plataforma fue esta vez: es la que decide dónde se archiva. */
  platform: string;
  /** Los trofeos de esa versión, que son los que enseña su baldosa. */
  trophyStats: TrophyStats;
}

const SIN_TROFEOS: TrophyStats = {
  total: 0,
  unlocked: 0,
  percent: 0,
  points: 0,
  totalPoints: 0,
  sources: [],
  tiers: {
    defined: { bronze: 0, silver: 0, gold: 0, platinum: 0 },
    earned: { bronze: 0, silver: 0, gold: 0, platinum: 0 },
  },
  platinum: null,
  completedAt: null,
};

/** La versión de un juego en una plataforma, si la hay. */
export const versionDe = (game: Game, platform: string): Version | undefined =>
  game.versions?.find((v) => v.platform === platform);

/**
 * Convierte cada juego pasado en una aparición por cada vez que lo terminaste.
 *
 * La numeración es cronológica, no el orden en que apuntaste las rejugadas: si
 * añades a posteriori una partida anterior a la que ya había, esa pasa a ser la
 * primera. Numerar por orden de apuntado enseñaba cosas como un «2.ª vez» en un
 * año anterior al «1.ª vez».
 */
export function expandirApariciones(games: Game[]): Aparicion[] {
  const apariciones: Aparicion[] = [];
  for (const game of games) {
    const partidas = [
      { year: game.year, date: game.beatenAt, platform: game.platform },
      ...game.replays.map((replay) => ({
        year: replay.year,
        date: replay.date,
        platform: replay.platform ?? game.platform,
      })),
    ].sort(
      (a, b) =>
        // Las partidas sin año cuentan como las más antiguas: si no te acuerdas
        // de cuándo fue, es que hace tiempo.
        (a.year ?? -Infinity) - (b.year ?? -Infinity) ||
        // Sin fecha exacta, la que la tiene va antes dentro del mismo año.
        String(a.date ?? '9999').localeCompare(String(b.date ?? '9999')),
    );
    const veces = partidas.length;
    partidas.forEach((partida, i) => {
      apariciones.push({
        game,
        year: partida.year,
        vez: i + 1,
        veces,
        platform: partida.platform,
        // Cada baldosa enseña el progreso de SU versión: si te lo pasaste en
        // PS4 y luego en Steam, cada una lleva su cuenta.
        trophyStats: versionDe(game, partida.platform)?.trophyStats ?? SIN_TROFEOS,
      });
    });
  }
  return apariciones;
}

/** Identificador único de una aparición: un juego puede salir en varios años. */
export const claveAparicion = (a: Aparicion) => `${a.game.id}-${a.vez}-${a.platform}`;

/** Cómo se llama un año en pantalla. */
export const etiquetaAnio = (year: number | null) => (year === null ? 'Desconocido' : String(year));

function ordenar(apariciones: Aparicion[], mode: SortMode): Aparicion[] {
  const lista = [...apariciones];
  switch (mode) {
    case 'rating':
      return lista.sort(
        (a, b) => (b.game.rating ?? -1) - (a.game.rating ?? -1) || a.game.sortKey.localeCompare(b.game.sortKey, 'es'),
      );
    case 'recent':
      return lista.sort((a, b) =>
        (b.game.beatenAt ?? b.game.createdAt).localeCompare(a.game.beatenAt ?? a.game.createdAt),
      );
    case 'trophies':
      return lista.sort(
        (a, b) => b.trophyStats.percent - a.trophyStats.percent || b.trophyStats.total - a.trophyStats.total,
      );
    default:
      return lista.sort((a, b) => a.game.sortKey.localeCompare(b.game.sortKey, 'es'));
  }
}

/** Las consolas se ordenan por su año de salida: la línea temporal se lee sola. */
function byReleaseYear(platforms: Map<string, Platform>) {
  return (a: string, b: string) =>
    (platforms.get(a)?.year ?? 9999) - (platforms.get(b)?.year ?? 9999) || a.localeCompare(b);
}

/**
 * Ordena años de más reciente a más antiguo.
 *
 * «Desconocido» cuenta como el más antiguo, así que en este orden queda el
 * último: al final de la estantería. Es la misma regla que en la lista de veces
 * de un juego, sólo que allí el orden es al revés y por eso sale la primera.
 */
export function compararAnios(a: number | null, b: number | null): number {
  if (a === null) return b === null ? 0 : 1;
  if (b === null) return -1;
  return b - a;
}

export interface YearSection {
  year: number | null;
  total: number;
  groups: Array<{ slug: string; apariciones: Aparicion[] }>;
}

/** Agrupa por año (el más reciente arriba) y, dentro de cada año, por consola. */
export function groupByYearThenPlatform(
  apariciones: Aparicion[],
  platforms: Map<string, Platform>,
  sort: SortMode,
): YearSection[] {
  const years = new Map<number | null, Map<string, Aparicion[]>>();
  for (const aparicion of apariciones) {
    if (!years.has(aparicion.year)) years.set(aparicion.year, new Map());
    const byPlatform = years.get(aparicion.year)!;
    const slug = aparicion.platform;
    if (!byPlatform.has(slug)) byPlatform.set(slug, []);
    byPlatform.get(slug)!.push(aparicion);
  }
  const order = byReleaseYear(platforms);
  return [...years.entries()]
    .sort((a, b) => compararAnios(a[0], b[0]))
    .map(([year, byPlatform]) => ({
      year,
      total: [...byPlatform.values()].reduce((sum, list) => sum + list.length, 0),
      groups: [...byPlatform.entries()]
        .sort((a, b) => order(a[0], b[0]))
        .map(([slug, list]) => ({ slug, apariciones: ordenar(list, sort) })),
    }));
}

export interface PlatformSection {
  slug: string;
  total: number;
  groups: Array<{ year: number | null; apariciones: Aparicion[] }>;
}

/** Al revés: consola primero, años dentro. */
export function groupByPlatformThenYear(
  apariciones: Aparicion[],
  platforms: Map<string, Platform>,
  sort: SortMode,
): PlatformSection[] {
  const bySlug = new Map<string, Aparicion[]>();
  for (const aparicion of apariciones) {
    const slug = aparicion.platform;
    if (!bySlug.has(slug)) bySlug.set(slug, []);
    bySlug.get(slug)!.push(aparicion);
  }
  const order = byReleaseYear(platforms);
  return [...bySlug.entries()]
    .sort((a, b) => order(a[0], b[0]))
    .map(([slug, list]) => {
      const byYear = new Map<number | null, Aparicion[]>();
      for (const aparicion of list) {
        if (!byYear.has(aparicion.year)) byYear.set(aparicion.year, []);
        byYear.get(aparicion.year)!.push(aparicion);
      }
      return {
        slug,
        total: list.length,
        groups: [...byYear.entries()]
          .sort((a, b) => compararAnios(a[0], b[0]))
          .map(([year, entradas]) => ({ year, apariciones: ordenar(entradas, sort) })),
      };
    });
}

// --- horas jugadas ----------------------------------------------------------

/** «123 h», «1 h 20 min», «45 min». Por encima de diez horas los minutos sobran. */
export function formatHoras(minutos: number | null | undefined): string {
  if (!minutos || minutos <= 0) return '—';
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas >= 10 || resto === 0) return `${horas.toLocaleString('es-ES')} h`;
  return `${horas} h ${resto} min`;
}

/** Lo jugado a un juego, sumando todas sus versiones. */
export const minutosDe = (game: Game): number =>
  game.versions.reduce((suma, v) => suma + (v.minutos ?? 0), 0);

// --- platinos y juegos completados -------------------------------------------

/**
 * Cómo se llama completar un juego en cada sitio: en PlayStation es el
 * platino, Steam no tiene nada parecido (se queda en el 100 %) y
 * RetroAchievements lo llama «dominado».
 */
export type TipoLogro = 'platino' | 'cien' | 'dominado';

export const NOMBRE_LOGRO: Record<TipoLogro, string> = {
  platino: 'Platino',
  cien: '100 %',
  dominado: 'Dominado',
};

export interface Logro {
  game: Game;
  version: Version;
  tipo: TipoLogro;
  /** Cuándo: la fecha del platino o la del último trofeo. */
  fecha: string | null;
  /** Lo raro que es el platino (porcentaje de jugadores que lo tienen). */
  rareza: number | null;
}

/**
 * Todos tus platinos y juegos completados, del más reciente al más antiguo.
 * Cada versión cuenta por separado: platinar el mismo juego en PS4 y en PS5
 * son dos platinos, como en tu perfil de PlayStation.
 */
export function logrosDe(games: Game[]): Logro[] {
  const logros: Logro[] = [];
  for (const game of games) {
    for (const version of game.versions) {
      const s = version.trophyStats;
      const completo = s.total > 0 && s.unlocked === s.total;
      if (esPlatino(s, version.trophySource)) {
        // Todo lo de PlayStation completado es un platino, sepa o no la app
        // cuál de sus trofeos lo es: los guardados antes de que se guardara el
        // tipo no lo saben, y salían como «100 %» en vez de como platino.
        logros.push({
          game,
          version,
          tipo: 'platino',
          fecha: s.platinum?.at ?? s.completedAt,
          rareza: s.platinum?.rarity ?? null,
        });
      } else if (completo) {
        const tipo: TipoLogro = s.sources.includes('retroachievements') ? 'dominado' : 'cien';
        logros.push({ game, version, tipo, fecha: s.completedAt, rareza: null });
      }
    }
  }
  return logros.sort((a, b) => String(b.fecha ?? '').localeCompare(String(a.fecha ?? '')));
}

/** «hace 3 días», «hace 2 meses»… para lo reciente. */
export function haceCuanto(iso: string | null): string {
  if (!iso) return '';
  const fecha = new Date(iso);
  const segundos = (Date.now() - fecha.getTime()) / 1000;
  if (!Number.isFinite(segundos)) return '';
  const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  const tramos: Array<[number, Intl.RelativeTimeFormatUnit]> = [
    [60, 'second'],
    [3600, 'minute'],
    [86400, 'hour'],
    [86400 * 30, 'day'],
    [86400 * 365, 'month'],
  ];
  const divisores: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86400, month: 86400 * 30 };
  for (const [limite, unidad] of tramos) {
    if (Math.abs(segundos) < limite) return rtf.format(-Math.round(segundos / divisores[unidad]), unidad);
  }
  return rtf.format(-Math.round(segundos / (86400 * 365)), 'year');
}

/**
 * ¿Es esto un platino? Lo es si se conoce su trofeo de platino y lo tienes, o
 * si es de PlayStation y lo tienes todo (lo guardado antes de que se guardara
 * el tipo de trofeo no sabe cuál es el platino).
 */
export function esPlatino(stats: TrophyStats, trophySource?: string): boolean {
  if (stats.platinum?.earned) return true;
  const completo = stats.total > 0 && stats.unlocked === stats.total;
  return completo && (trophySource === 'playstation' || stats.sources.includes('playstation'));
}
