export type ArtType = 'grid' | 'hero' | 'logo' | 'icon';
/**
 * `gridThumb` no se elige: es la versión pequeña de `grid`, y es la que pinta
 * la estantería. La grande se deja para la ficha.
 */
export type Art = Record<ArtType | 'gridThumb', string | null>;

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
  /** De qué versión del juego es este trofeo. */
  platform: string;
  order: number;
}

export interface TierCount {
  bronze: number;
  silver: number;
  gold: number;
  platinum: number;
}

export interface TrophyStats {
  total: number;
  unlocked: number;
  percent: number;
  points: number;
  totalPoints: number;
  sources: TrophySource[];
  /** Cuántos hay y cuántos tienes de cada tipo (sólo PlayStation los tiene). */
  tiers: { defined: TierCount; earned: TierCount };
  /** El platino de esta versión, si el juego tiene. */
  platinum: { earned: boolean; at: string | null; rarity: number | null; icon: string | null } | null;
  /** Cuándo quedó completo (el último trofeo que conseguiste), o `null`. */
  completedAt: string | null;
}

/** Lo que es del juego entero, da igual en qué plataforma te lo jugaras. */
export interface Sources {
  steamgriddbId: number | null;
  igdbId: number | null;
}

/** El servicio de logros que le toca a una plataforma. */
export type TrophyProvider = 'steam' | 'retroachievements' | 'playstation';

/**
 * Una versión del juego: la plataforma en la que te lo jugaste, con sus
 * propios trofeos y su propio enlace al servicio que los da. Los logros de
 * Steam y los de PS4 del mismo juego no son los mismos ni llevan el mismo
 * progreso, así que viven separados.
 */
export interface Version {
  platform: string;
  platformName: string;
  /** A quién se le piden los logros de esta plataforma. */
  trophySource: TrophyProvider;
  steamAppId: number | null;
  retroAchievementsId: number | null;
  psnNpCommunicationId: string | null;
  psnServiceName: 'trophy' | 'trophy2' | null;
  /** Cuánto has jugado a esta versión, en minutos. */
  minutos: number | null;
  /** De dónde sale: lo que apuntas a mano no lo pisa la sincronización. */
  minutosOrigen: 'steam' | 'playstation' | 'manual' | null;
  trophyStats: TrophyStats;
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
  /** En qué versión del juego fue esta partida. */
  platform: string;
  /** Cómo fue esta vez. Aparte de la reseña, que es del juego entero. */
  note: string;
  /** Su nombre e imágenes propios, si los tiene. */
  aspecto: Aspecto | null;
}

/**
 * El nombre y las imágenes propios de UNA de las veces que te pasaste un juego.
 * Sirve para los recopilatorios (Sonic X Shadow Generations son dos juegos en
 * uno): cada vez sale en la estantería con su carátula y su nombre. Lo que no
 * tenga se toma del juego.
 */
export interface Aspecto {
  titulo: string | null;
  art: { grid: string | null; gridThumb: string | null; hero: string | null; logo: string | null };
  /** El juego de SteamGridDB del que salen sus imágenes. */
  sgdbId: number | null;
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
  /** Cómo fue la primera vez; las siguientes llevan la suya en `replays`. */
  beatenNote: string;
  /** El nombre y las imágenes propios de la primera vez, si los tiene. */
  aspectoPrimera: Aspecto | null;
  replays: Replay[];
  /**
   * En qué plataforma lo estás rejugando ahora mismo, o `null`. Sigue contando
   * como pasado —no pierde su sitio en la estantería—, pero además sale en
   * «Ahora jugando» mientras dure.
   */
  replayingOn: string | null;
  art: Art;
  sources: Sources;
  /** Siempre al menos una; la primera es la principal. */
  versions: Version[];
  /** El total del juego, sumando todas sus versiones. */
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

/** Una versión de un juego a la que le falta poco, para el cazador de platinos. */
export interface Objetivo {
  gameId: string;
  title: string;
  art: Art;
  platform: string;
  platformName: string;
  total: number;
  unlocked: number;
  percent: number;
  /** Los que faltan, los más comunes primero. Vienen recortados. */
  trophies: Array<
    Pick<Trophy, 'id' | 'name' | 'description' | 'icon' | 'iconLocked' | 'rarity' | 'tier' | 'hidden' | 'source'>
  >;
}

export interface SyncAllResult {
  revisados: number;
  omitidos: number;
  nuevos: number;
  juegos: Array<{ id: string; title: string; nuevos: number }>;
  /** Cuántos juegos han actualizado sus horas. */
  horas: number;
  avisos: string[];
}

/** Un trofeo que conseguiste hace poco, con su juego. Para el inicio. */
export interface TrofeoReciente {
  gameId: string;
  title: string;
  art: Pick<Art, 'grid' | 'gridThumb' | 'icon'>;
  platform: string;
  platformName: string;
  trophy: Pick<Trophy, 'id' | 'name' | 'description' | 'icon' | 'tier' | 'rarity' | 'source'> & { unlockedAt: string };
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
  /** Cosas tuyas, no credenciales: viajan en claro. */
  preferences: { objetivoAnual: number };
  providers: ProviderStatus;
}
