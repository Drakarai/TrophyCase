export type ArtType = 'grid' | 'hero' | 'logo' | 'icon';
export type Art = Record<ArtType, string | null>;

export type TrophySource = 'steam' | 'retroachievements' | 'playstation' | 'manual';

/** PlayStation no da puntos, da rangos. Los demás orígenes lo dejan a null. */
export type TrophyTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export interface Trophy {
  id: string;
  externalId: string | null;
  name: string;
  description: string;
  icon: string | null;
  iconLocked: string | null;
  points: number | null;
  hidden: boolean;
  rarity: number | null;
  tier: TrophyTier | null;
  unlocked: boolean;
  unlockedAt: string | null;
  source: TrophySource;
  order: number;
}

export interface TrophyStats {
  total: number;
  unlocked: number;
  percent: number;
  points: number;
  totalPoints: number;
  sources: TrophySource[];
}

export interface Sources {
  steamgriddbId: number | null;
  steamAppId: number | null;
  retroAchievementsId: number | null;
  igdbId: number | null;
  psnNpCommunicationId: string | null;
  psnServiceName: 'trophy' | 'trophy2' | null;
}

/**
 * `pending`: quieres jugarlo, vive en su propio apartado.
 * `playing`: lo estás jugando.
 * `beaten`:  pasado, y ocupa su año en la estantería.
 */
export type GameStatus = 'pending' | 'playing' | 'beaten';

/** Una vez que te volviste a pasar el juego, además de la primera. */
export interface Replay {
  /** `null` = no recuerdas de cuándo. */
  year: number | null;
  date: string | null;
}

export interface Game {
  id: string;
  title: string;
  sortKey: string;
  /** Año en que te lo pasaste. `null` = no te acuerdas. */
  year: number | null;
  status: GameStatus;
  platform: string;
  platformName: string;
  availablePlatforms: string[];
  review: string;
  rating: number | null;
  favorite: boolean;
  beatenAt: string | null;
  replays: Replay[];
  art: Art;
  sources: Sources;
  trophyStats: TrophyStats;
  createdAt: string;
  updatedAt: string;
  /** Sólo viene en la ficha individual, no en los listados. */
  trophies?: Trophy[];
}

export type GameDetail = Game & { trophies: Trophy[] };

export interface Platform {
  slug: string;
  name: string;
  short: string;
  family: string;
  year: number;
  accent: string;
}

export interface SearchResult {
  sgdbId: number;
  name: string;
  releaseYear: number | null;
  platformHints: string[];
  steamAppId: number | null;
  verified: boolean;
  /** Miniatura de la carátula. `null` si el juego no tiene ninguna. */
  thumb?: string | null;
}

export interface RaMatch {
  id: number;
  title: string;
  consoleId: number;
  consoleName: string;
  platform: string | null;
  achievements: number;
  icon: string | null;
}

/** Un juego tuyo de PlayStation, tal y como lo devuelve tu lista de trofeos. */
export interface PsnMatch {
  npCommunicationId: string;
  npServiceName: 'trophy' | 'trophy2';
  title: string;
  platform: string;
  icon: string | null;
  defined: { bronze: number; silver: number; gold: number; platinum: number; total: number };
  earned: { bronze: number; silver: number; gold: number; platinum: number; total: number };
  progress: number;
  lastPlayed: string | null;
}

export interface PlatformCandidate {
  slug: string;
  sources: string[];
}

export interface CandidateDetail {
  game: SearchResult;
  art: Art;
  platforms: {
    candidates: PlatformCandidate[];
    notes: string[];
  };
}

export interface SyncAllResult {
  revisados: number;
  omitidos: number;
  nuevos: number;
  juegos: Array<{ id: string; title: string; nuevos: number }>;
  avisos: string[];
}

export interface AuthState {
  hasAccount: boolean;
  loggedIn: boolean;
}

export interface ArtImage {
  url: string;
  thumb: string;
  width: number | null;
  height: number | null;
  style: string | null;
  author: string | null;
}

export interface ProviderStatus {
  steamgriddb: boolean;
  steam: boolean;
  steamProgress: boolean;
  retroachievements: boolean;
  playstation: boolean;
  igdb: boolean;
}

export interface SettingsView {
  credentials: Record<string, string | boolean>;
  providers: ProviderStatus;
}
