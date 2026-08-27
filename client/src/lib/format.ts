import type { Game, Platform } from './types';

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

function sortGames(games: Game[], mode: SortMode): Game[] {
  const sorted = [...games];
  switch (mode) {
    case 'rating':
      return sorted.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.sortKey.localeCompare(b.sortKey, 'es'));
    case 'recent':
      return sorted.sort((a, b) => (b.beatenAt ?? b.createdAt).localeCompare(a.beatenAt ?? a.createdAt));
    case 'trophies':
      return sorted.sort(
        (a, b) => b.trophyStats.percent - a.trophyStats.percent || b.trophyStats.total - a.trophyStats.total,
      );
    default:
      return sorted.sort((a, b) => a.sortKey.localeCompare(b.sortKey, 'es'));
  }
}

/** Las consolas se ordenan por su año de salida: la línea temporal se lee sola. */
function byReleaseYear(platforms: Map<string, Platform>) {
  return (a: string, b: string) =>
    (platforms.get(a)?.year ?? 9999) - (platforms.get(b)?.year ?? 9999) || a.localeCompare(b);
}

export interface YearSection {
  year: number;
  total: number;
  groups: Array<{ slug: string; games: Game[] }>;
}

/** Agrupa por año (el más reciente arriba) y, dentro de cada año, por consola. */
export function groupByYearThenPlatform(
  games: Game[],
  platforms: Map<string, Platform>,
  sort: SortMode,
): YearSection[] {
  const years = new Map<number, Map<string, Game[]>>();
  for (const game of games) {
    if (!years.has(game.year)) years.set(game.year, new Map());
    const byPlatform = years.get(game.year)!;
    if (!byPlatform.has(game.platform)) byPlatform.set(game.platform, []);
    byPlatform.get(game.platform)!.push(game);
  }
  const order = byReleaseYear(platforms);
  return [...years.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, byPlatform]) => ({
      year,
      total: [...byPlatform.values()].reduce((sum, list) => sum + list.length, 0),
      groups: [...byPlatform.entries()]
        .sort((a, b) => order(a[0], b[0]))
        .map(([slug, list]) => ({ slug, games: sortGames(list, sort) })),
    }));
}

export interface PlatformSection {
  slug: string;
  total: number;
  groups: Array<{ year: number; games: Game[] }>;
}

/** Al revés: consola primero, años dentro. */
export function groupByPlatformThenYear(
  games: Game[],
  platforms: Map<string, Platform>,
  sort: SortMode,
): PlatformSection[] {
  const bySlug = new Map<string, Game[]>();
  for (const game of games) {
    if (!bySlug.has(game.platform)) bySlug.set(game.platform, []);
    bySlug.get(game.platform)!.push(game);
  }
  const order = byReleaseYear(platforms);
  return [...bySlug.entries()]
    .sort((a, b) => order(a[0], b[0]))
    .map(([slug, list]) => {
      const byYear = new Map<number, Game[]>();
      for (const game of list) {
        if (!byYear.has(game.year)) byYear.set(game.year, []);
        byYear.get(game.year)!.push(game);
      }
      return {
        slug,
        total: list.length,
        groups: [...byYear.entries()]
          .sort((a, b) => b[0] - a[0])
          .map(([year, entries]) => ({ year, games: sortGames(entries, sort) })),
      };
    });
}
