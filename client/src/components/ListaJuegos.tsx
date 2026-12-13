import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Star } from 'lucide-react';
import { etiquetaAnio, formatHoras, minutosDe } from '../lib/format';
import type { Game, Platform } from '../lib/types';
import { Stars } from './StarRating';
import { img } from '../lib/imagen';

type Columna = 'titulo' | 'consola' | 'anio' | 'nota' | 'trofeos' | 'horas';
interface Orden {
  columna: Columna;
  descendente: boolean;
}

const CLAVE_ORDEN = 'trophycase:lista-orden';

function leerOrden(): Orden {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_ORDEN) ?? 'null');
    if (guardado && typeof guardado.columna === 'string') return guardado;
  } catch {
    /* nada guardado o almacenamiento bloqueado */
  }
  return { columna: 'anio', descendente: true };
}

/** Las columnas numéricas empiezan de mayor a menor; el texto, de la A a la Z. */
const EMPIEZA_DESCENDENTE: Record<Columna, boolean> = {
  titulo: false,
  consola: false,
  anio: true,
  nota: true,
  trofeos: true,
  horas: true,
};

/**
 * La estantería en tabla: una fila por juego y columnas que se ordenan
 * pulsando su cabecera. Con muchos juegos se recorre mucho antes que las
 * carátulas.
 */
export function ListaJuegos({
  games,
  platforms,
  onOpen,
}: {
  games: Game[];
  platforms: Map<string, Platform>;
  onOpen: (game: Game) => void;
}) {
  const [orden, setOrden] = useState<Orden>(leerOrden);

  const ordenados = useMemo(() => {
    const valor = (g: Game): string | number => {
      switch (orden.columna) {
        case 'titulo':
          return g.sortKey;
        case 'consola':
          return platforms.get(g.platform)?.name ?? g.platform;
        case 'anio':
          return g.year ?? -1;
        case 'nota':
          return g.rating ?? -1;
        case 'trofeos':
          return g.trophyStats.total > 0 ? g.trophyStats.percent : -1;
        case 'horas':
          return minutosDe(g) || -1;
      }
    };
    const signo = orden.descendente ? -1 : 1;
    return [...games].sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'es');
      // A igualdad, por título: que el orden no baile.
      return c * signo || a.sortKey.localeCompare(b.sortKey);
    });
  }, [games, orden, platforms]);

  const ordenarPor = (columna: Columna) => {
    const siguiente =
      orden.columna === columna
        ? { columna, descendente: !orden.descendente }
        : { columna, descendente: EMPIEZA_DESCENDENTE[columna] };
    setOrden(siguiente);
    try {
      localStorage.setItem(CLAVE_ORDEN, JSON.stringify(siguiente));
    } catch {
      /* el orden dura lo que la pestaña */
    }
  };

  // Una función, no un componente: definido dentro, React lo daría por uno
  // nuevo en cada render y el botón perdería el foco al pulsarlo.
  const cabeza = (columna: Columna, children: string, className?: string) => {
    const activa = orden.columna === columna;
    return (
      <th
        scope="col"
        className={className}
        aria-sort={activa ? (orden.descendente ? 'descending' : 'ascending') : 'none'}
      >
        <button type="button" className={`tabla__orden${activa ? ' tabla__orden--activa' : ''}`} onClick={() => ordenarPor(columna)}>
          {children}
          {activa && (orden.descendente ? <ArrowDown aria-hidden /> : <ArrowUp aria-hidden />)}
        </button>
      </th>
    );
  };

  return (
    <div className="tabla-marco">
      <table className="tabla">
        <thead>
          <tr>
            {cabeza('titulo', 'Juego')}
            {cabeza('consola', 'Consola', 'tabla__ancha')}
            {cabeza('anio', 'Año', 'tabla__ancha')}
            {cabeza('nota', 'Nota')}
            {cabeza('trofeos', 'Trofeos', 'tabla__ancha')}
            {cabeza('horas', 'Horas', 'tabla__num')}
          </tr>
        </thead>
        <tbody>
          {ordenados.map((game) => {
            const plataforma = platforms.get(game.platform);
            const s = game.trophyStats;
            const minutos = minutosDe(game);
            return (
              <tr key={game.id} onClick={() => onOpen(game)}>
                <td>
                  {/* El botón es lo que se enfoca con el teclado; la fila entera
                      también se puede pulsar con el ratón. */}
                  <button
                    type="button"
                    className="tabla__juego"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpen(game);
                    }}
                  >
                    <span className="tabla__cara">
                      {game.art.grid && <img src={img(game.art.gridThumb ?? game.art.grid)} alt="" loading="lazy" />}
                    </span>
                    <span className="tabla__nombre">
                      <span className="tabla__titulo">
                        {game.title}
                        {game.favorite && <Star aria-label="Favorito" className="tabla__fav" fill="currentColor" />}
                      </span>
                      {/* En el móvil, lo de las columnas que no caben va aquí. */}
                      <span className="tabla__sub">
                        {plataforma?.short ?? game.platformName} · {etiquetaAnio(game.year)}
                        {s.total > 0 && ` · ${s.unlocked}/${s.total}`}
                      </span>
                    </span>
                  </button>
                </td>
                <td className="tabla__ancha">
                  <span className="tabla__consola">
                    <span className="chip__dot" style={{ background: plataforma?.accent ?? '#888' }} />
                    {plataforma?.name ?? game.platformName}
                  </span>
                </td>
                <td className="tabla__ancha tabla__apagado">{etiquetaAnio(game.year)}</td>
                <td>{game.rating !== null ? <Stars value={game.rating} className="tabla__estrellas" /> : <span className="tabla__apagado">—</span>}</td>
                <td className="tabla__ancha">
                  {s.total > 0 ? (
                    <span className="tabla__trofeos">
                      <span className="progress">
                        <span
                          className={`progress__fill${s.unlocked === s.total ? ' progress__fill--done' : ''}`}
                          style={{ width: `${s.percent}%` }}
                        />
                      </span>
                      <span>
                        {s.unlocked}/{s.total}
                      </span>
                    </span>
                  ) : (
                    <span className="tabla__apagado">—</span>
                  )}
                </td>
                <td className="tabla__num">{minutos > 0 ? formatHoras(minutos) : <span className="tabla__apagado">—</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
