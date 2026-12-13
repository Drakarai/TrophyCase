import type {
  ArtImage,
  Aspecto,
  ArtType,
  CandidateDetail,
  Game,
  GameDetail,
  Platform,
  Objetivo,
  ProviderStatus,
  PsnMatch,
  RaMatch,
  SearchResult,
  AuthState,
  SettingsView,
  SyncAllResult,
  TrophySource,
  TrofeoReciente,
} from './types';

/**
 * Se avisa aquí cuando el servidor responde 401: la app entera vuelve a la
 * pantalla de acceso sin que cada llamada tenga que ocuparse de ello.
 */
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

/** Error de la API con el mensaje que manda el servidor, ya en castellano. */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      headers: init?.body ? { 'Content-Type': 'application/json', ...init?.headers } : init?.headers,
    });
  } catch {
    throw new ApiError('No se puede hablar con el servidor de TrophyCase. ¿Sigue arrancado?', 0);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    // Casi siempre es una página de error del alojamiento en vez de la API.
    // Merece la pena decir qué llegó: si no, este mensaje no sirve de nada
    // para averiguar qué pasó.
    const parecePagina = /^\s*<(!doctype|html)/i.test(text);
    throw new ApiError(
      parecePagina
        ? `El servidor devolvió una página web (HTTP ${res.status}) en vez de datos. Normalmente significa que la API no está respondiendo, o que las rutas /api no llegan a ella.`
        : `El servidor devolvió una respuesta que no es JSON (HTTP ${res.status}): ${text.slice(0, 120)}`,
      res.status,
    );
  }
  if (!res.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : `Error ${res.status}`;
    // La sesión ha caducado o nunca la hubo: que la app lo sepa una sola vez.
    if (res.status === 401 && !path.startsWith('/auth/')) onUnauthorized?.();
    throw new ApiError(message, res.status);
  }
  return payload as T;
}

const json = (body: unknown) => JSON.stringify(body);

export const api = {
  // --- acceso ---
  authState: () => request<AuthState>('/auth/state'),
  setup: (password: string) => request<{ ok: true }>('/auth/setup', { method: 'POST', body: json({ password }) }),
  login: (password: string) => request<{ ok: true }>('/auth/login', { method: 'POST', body: json({ password }) }),
  logout: () => request<{ ok: true }>('/auth/logout', { method: 'POST' }),
  changePassword: (current: string, next: string) =>
    request<{ ok: true }>('/auth/password', { method: 'POST', body: json({ current, next }) }),

  // --- biblioteca ---
  listGames: () => request<{ games: Game[] }>('/games').then((r) => r.games),
  getGame: (id: string) => request<{ game: GameDetail }>(`/games/${id}`).then((r) => r.game),
  createGame: (body: Record<string, unknown>) =>
    request<{ game: GameDetail }>('/games', { method: 'POST', body: json(body) }).then((r) => r.game),
  updateGame: (id: string, patch: Record<string, unknown>) =>
    request<{ game: GameDetail }>(`/games/${id}`, { method: 'PATCH', body: json(patch) }).then((r) => r.game),
  deleteGame: (id: string) => request<void>(`/games/${id}`, { method: 'DELETE' }),
  /** Revisa las imágenes de un juego y cambia las que ya no existen. */
  repararImagenes: (id: string) =>
    request<{ game: GameDetail; arregladas: number }>(`/games/${id}/art/reparar`, { method: 'POST' }),
  /** Lo mismo para toda la biblioteca, por tandas: se repite con `siguiente` hasta que `quedan` sea 0. */
  repararTodasLasImagenes: (desde = 0) =>
    request<{ revisados: number; siguiente: number; quedan: number; arregladas: number; juegos: string[] }>(
      '/games/art/reparar',
      { method: 'POST', body: json({ desde }) },
    ),
  /**
   * Cambia el nombre o las imágenes de una de las veces que te lo pasaste:
   * `indice` es su posición en `replays`, o `null` para la primera. Lo que no
   * se mande se queda como está; `null` lo borra todo.
   */
  setAspecto: (id: string, indice: number | null, aspecto: Partial<Omit<Aspecto, 'art'>> & { art?: Partial<Aspecto['art']> } | null) =>
    request<{ game: GameDetail }>(`/games/${id}/aspecto`, { method: 'PUT', body: json({ indice, aspecto }) }).then(
      (r) => r.game,
    ),

  // --- rejugadas ---
  // `year: null` significa «no me acuerdo»; omitir la clave significa «hoy».
  // `platform` dice en qué versión fue esta partida; si es una plataforma
  // nueva, el servidor crea su versión (con su propia pestaña de trofeos).
  addReplay: (
    id: string,
    body: { year?: number | null; date?: string | null; platform?: string; note?: string } = {},
  ) =>
    request<{ game: GameDetail }>(`/games/${id}/replays`, { method: 'POST', body: json(body) }).then((r) => r.game),
  deleteReplay: (id: string, indice: number) =>
    request<{ game: GameDetail }>(`/games/${id}/replays/${indice}`, { method: 'DELETE' }).then((r) => r.game),

  /** Rellena las miniaturas que falten. Va por tandas: devuelve cuántas quedan. */
  fillThumbs: () =>
    request<{ hechas: number; quedan: number; avisos: string[] }>('/games/art/thumbs', { method: 'POST' }),

  /** Empezar (o dejar) una rejugada en curso. `null` = ya no lo estoy rejugando. */
  setReplaying: (id: string, platform: string | null) =>
    request<{ game: GameDetail }>(`/games/${id}`, { method: 'PATCH', body: json({ replayingOn: platform }) }).then(
      (r) => r.game,
    ),

  // --- versiones (una por plataforma en la que te lo has jugado) ---
  addVersion: (id: string, platform: string) =>
    request<{ game: GameDetail }>(`/games/${id}/versions`, { method: 'POST', body: json({ platform }) }).then(
      (r) => r.game,
    ),
  deleteVersion: (id: string, platform: string) =>
    request<{ game: GameDetail }>(`/games/${id}/versions/${platform}`, { method: 'DELETE' }).then((r) => r.game),

  // --- trofeos ---
  importTrophies: (
    id: string,
    body: {
      source: TrophySource;
      appId?: number;
      gameId?: number;
      npCommunicationId?: string;
      npServiceName?: 'trophy' | 'trophy2';
      /** A qué versión del juego van estos logros. Por omisión, la principal. */
      platform?: string;
      syncProgress?: boolean;
    },
  ) =>
    request<{ game: GameDetail; imported: number; warning: string | null }>(`/games/${id}/trophies/import`, {
      method: 'POST',
      body: json(body),
    }),
  /** Apunta a mano las horas de una versión; `null` las borra. */
  setPlaytime: (id: string, platform: string, minutos: number | null) =>
    request<{ game: GameDetail }>(`/games/${id}/playtime`, {
      method: 'PUT',
      body: json({ platform, minutos }),
    }).then((r) => r.game),
  recentTrophies: (limit = 12) =>
    request<{ recientes: TrofeoReciente[] }>(`/games/trophies/recent?limit=${limit}`).then((r) => r.recientes),
  syncAllTrophies: () => request<SyncAllResult>('/games/trophies/sync-all', { method: 'POST' }),
  /** Lo que te falta para completar cada versión, lo más cerca primero. */
  pendingTrophies: (max?: number) =>
    request<{ objetivos: Objetivo[] }>(`/games/trophies/pending${max ? `?max=${max}` : ''}`).then((r) => r.objetivos),
  syncTrophies: (id: string) =>
    request<{ game: GameDetail; changed: number }>(`/games/${id}/trophies/sync`, { method: 'POST' }),
  setTrophy: (id: string, trophyId: string, patch: Record<string, unknown>) =>
    request<{ game: GameDetail }>(`/games/${id}/trophies/${trophyId}`, { method: 'PATCH', body: json(patch) }).then(
      (r) => r.game,
    ),
  markAllTrophies: (id: string, unlocked: boolean, platform?: string) =>
    request<{ game: GameDetail }>(`/games/${id}/trophies/mark-all`, {
      method: 'POST',
      body: json({ unlocked, platform }),
    }).then((r) => r.game),
  addTrophy: (id: string, body: { name: string; description?: string; platform?: string }) =>
    request<{ game: GameDetail }>(`/games/${id}/trophies`, { method: 'POST', body: json(body) }).then((r) => r.game),
  deleteTrophy: (id: string, trophyId: string) =>
    request<{ game: GameDetail }>(`/games/${id}/trophies/${trophyId}`, { method: 'DELETE' }).then((r) => r.game),
  clearTrophies: (id: string, platform: string, source?: TrophySource) => {
    const query = new URLSearchParams({ platform });
    if (source) query.set('source', source);
    return request<{ game: GameDetail }>(`/games/${id}/trophies?${query}`, { method: 'DELETE' }).then((r) => r.game);
  },

  // --- descubrimiento ---
  platforms: () => request<{ platforms: Platform[]; families: string[] }>('/discover/platforms'),
  search: (q: string) => request<{ results: SearchResult[] }>(`/discover/search?q=${encodeURIComponent(q)}`).then((r) => r.results),
  candidate: (sgdbId: number) => request<CandidateDetail>(`/discover/games/${sgdbId}`),
  art: (sgdbId: number, type: ArtType, page = 0) =>
    request<{ images: ArtImage[] }>(`/discover/games/${sgdbId}/art/${type}?page=${page}`).then((r) => r.images),
  searchRetroAchievements: (q: string, platform?: string) =>
    request<{ results: RaMatch[] }>(
      `/discover/retroachievements/search?q=${encodeURIComponent(q)}${platform ? `&platform=${platform}` : ''}`,
    ).then((r) => r.results),
  // Sin término devuelve tus últimos juegos de PlayStation, que es lo normal.
  searchPlaystation: (q: string) =>
    request<{ results: PsnMatch[] }>(`/discover/playstation/search?q=${encodeURIComponent(q)}`).then((r) => r.results),
  searchSteam: (q: string) =>
    request<{ results: Array<{ appId: number; name: string; image: string | null }> }>(
      `/discover/steam/search?q=${encodeURIComponent(q)}`,
    ).then((r) => r.results),

  // --- ajustes ---
  settings: () => request<SettingsView>('/settings'),
  saveSettings: (patch: Record<string, string | number>) =>
    request<SettingsView>('/settings', { method: 'PUT', body: json(patch) }),
  testProvider: (provider: string) =>
    request<{ ok: boolean; message: string }>(`/settings/test/${provider}`, { method: 'POST' }),
  providers: () => request<ProviderStatus>('/settings/providers'),
  preferences: () => request<{ objetivoAnual: number }>('/settings/preferences'),

  // --- copia de seguridad ---
  exportUrl: '/api/export',
  importLibrary: (games: unknown[]) =>
    request<{ imported: number }>('/import', { method: 'POST', body: json({ games }) }),
};
