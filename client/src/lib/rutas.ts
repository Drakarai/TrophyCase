/**
 * Las direcciones de la app. No hace falta un enrutador entero: son cuatro
 * pantallas y la ficha de cada juego, y el servidor (y Vercel) devuelven la
 * app para cualquier ruta que no sea de la API.
 *
 *   /             inicio
 *   /estanteria   la estantería
 *   /pendientes   lo que quieres jugar
 *   /vitrina      tus platinos y juegos completados
 *   /juego/hollow-knight-3f2a91bc   la ficha de un juego
 */

export type Vista = 'inicio' | 'estanteria' | 'pendientes' | 'vitrina';

export const RUTA: Record<Vista, string> = {
  inicio: '/',
  estanteria: '/estanteria',
  pendientes: '/pendientes',
  vitrina: '/vitrina',
};

export function vistaDeRuta(ruta: string): Vista {
  const limpia = ruta.replace(/\/+$/, '') || '/';
  const encontrada = (Object.keys(RUTA) as Vista[]).find((v) => RUTA[v] === limpia);
  return encontrada ?? 'inicio';
}

/** «Hollow Knight: Silksong» → «hollow-knight-silksong». */
export function slug(texto: string): string {
  return (
    texto
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'juego'
  );
}

/**
 * La dirección de la ficha: el nombre para que se lea y los ocho primeros
 * caracteres del identificador para encontrarlo aunque cambies el título.
 * Las veces siguientes a la primera llevan su número detrás, y su propio
 * nombre si lo tienen: `/juego/shadow-generations-3f2a91bc/2`.
 */
export const rutaDeJuego = (game: { id: string; title: string }, vez = 1, titulo = game.title) =>
  `/juego/${slug(titulo)}-${game.id.replace(/-/g, '').slice(0, 8)}${vez > 1 ? `/${vez}` : ''}`;

/** El trocito de identificador (y la vez) de una dirección de ficha, o `null`. */
export function idDeRuta(ruta: string): { trozo: string; vez: number } | null {
  // El identificador es siempre lo que va detrás del último guion.
  const m = /^\/juego\/(?:.*-)?([0-9a-z]{1,32})(?:\/(\d{1,3}))?\/?$/i.exec(ruta);
  return m ? { trozo: m[1].toLowerCase(), vez: m[2] ? Number(m[2]) : 1 } : null;
}

const compacto = (id: string) => id.replace(/-/g, '').toLowerCase();

/**
 * El juego de una dirección: el que tenga ese identificador exacto y, si no,
 * el que empiece por él (los ocho primeros caracteres de un UUID).
 */
export function juegoDeRuta<T extends { id: string }>(juegos: T[], trozo: string): T | undefined {
  return juegos.find((g) => compacto(g.id) === trozo) ?? juegos.find((g) => compacto(g.id).startsWith(trozo));
}
