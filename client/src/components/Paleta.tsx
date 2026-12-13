import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CornerDownLeft, Search } from 'lucide-react';
import type { Game, Platform } from '../lib/types';
import { img } from '../lib/imagen';

export interface Orden {
  id: string;
  titulo: string;
  /** Lo que sale en gris a la derecha: un atajo o una pista. */
  pista?: string;
  icono: ReactNode;
  /** Palabras extra con las que también se encuentra. */
  claves?: string;
  hacer: () => void;
}

const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/**
 * La paleta de órdenes (Ctrl+K): escribes y saltas a un juego, a una pantalla
 * o a una acción, sin tocar el ratón.
 */
export function Paleta({
  ordenes,
  games,
  platforms,
  onOpen,
  onClose,
}: {
  ordenes: Orden[];
  games: Game[];
  platforms: Map<string, Platform>;
  onOpen: (game: Game) => void;
  onClose: () => void;
}) {
  const [texto, setTexto] = useState('');
  const [activo, setActivo] = useState(0);
  const lista = useRef<HTMLDivElement>(null);
  // Sin entrada de historial, a diferencia de los paneles: es cosa del teclado
  // del ordenador, y su «volver» atrasado pisaría la pantalla a la que saltas.

  const resultados = useMemo(() => {
    const aguja = normalizar(texto.trim());
    const acciones = ordenes.filter((o) => !aguja || normalizar(`${o.titulo} ${o.claves ?? ''}`).includes(aguja));
    const juegos = aguja
      ? games
          .filter((g) => normalizar(g.title).includes(aguja))
          .sort((a, b) => Number(!normalizar(a.title).startsWith(aguja)) - Number(!normalizar(b.title).startsWith(aguja)))
          .slice(0, 8)
      : [];
    return { acciones, juegos };
  }, [texto, ordenes, games]);

  // Una sola lista para moverse con las flechas: primero los juegos (es lo
  // que más se busca), luego las acciones.
  const items: Array<{ clave: string; hacer: () => void }> = [
    ...resultados.juegos.map((g) => ({ clave: `j-${g.id}`, hacer: () => onOpen(g) })),
    ...resultados.acciones.map((o) => ({ clave: `o-${o.id}`, hacer: o.hacer })),
  ];
  const indice = Math.min(activo, Math.max(items.length - 1, 0));

  useEffect(() => {
    lista.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [indice]);

  const ejecutar = (i: number) => {
    const item = items[i];
    if (!item) return;
    onClose();
    // Después de cerrar: la acción puede abrir otro panel.
    setTimeout(item.hacer, 0);
  };

  let posicion = -1;
  const fila = (clave: string, contenido: ReactNode) => {
    posicion += 1;
    const yo = posicion;
    return (
      <button
        key={clave}
        type="button"
        role="option"
        aria-selected={yo === indice}
        className="paleta__item"
        onMouseMove={() => setActivo(yo)}
        onClick={() => ejecutar(yo)}
      >
        {contenido}
      </button>
    );
  };

  return (
    <div
      className="overlay overlay--paleta"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="paleta" role="dialog" aria-modal="true" aria-label="Buscar y hacer">
        <div className="paleta__busca">
          <Search aria-hidden />
          <input
            autoFocus
            value={texto}
            placeholder="Busca un juego, una pantalla o una acción…"
            aria-label="Buscar"
            role="combobox"
            aria-expanded="true"
            aria-controls="paleta-lista"
            onChange={(event) => {
              setTexto(event.target.value);
              setActivo(0);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActivo((indice + 1) % Math.max(items.length, 1));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActivo((indice - 1 + items.length) % Math.max(items.length, 1));
              } else if (event.key === 'Enter') {
                event.preventDefault();
                ejecutar(indice);
              } else if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
              } else if (event.key === 'Tab') {
                // Aquí no hay a dónde ir con el tabulador: se queda en el buscador.
                event.preventDefault();
              }
            }}
          />
          <span className="kbd">Esc</span>
        </div>

        <div className="paleta__lista" id="paleta-lista" role="listbox" ref={lista}>
          {resultados.juegos.length > 0 && <div className="paleta__grupo">Juegos</div>}
          {resultados.juegos.map((g) => {
            const p = platforms.get(g.platform);
            return fila(
              `j-${g.id}`,
              <>
                <span className="paleta__cara">
                  {g.art.grid && <img src={img(g.art.gridThumb ?? g.art.grid)} alt="" />}
                </span>
                <span className="paleta__titulo">{g.title}</span>
                <span className="paleta__pista">
                  <span className="chip__dot" style={{ background: p?.accent ?? '#888' }} />
                  {p?.short ?? g.platformName}
                  {g.year ? ` · ${g.year}` : ''}
                </span>
              </>,
            );
          })}

          {resultados.acciones.length > 0 && <div className="paleta__grupo">Ir y hacer</div>}
          {resultados.acciones.map((o) =>
            fila(
              `o-${o.id}`,
              <>
                <span className="paleta__icono">{o.icono}</span>
                <span className="paleta__titulo">{o.titulo}</span>
                {o.pista && <span className="kbd">{o.pista}</span>}
              </>,
            ),
          )}

          {items.length === 0 && <p className="paleta__vacio">Nada con «{texto}».</p>}
        </div>

        <div className="paleta__pie">
          <span>
            <span className="kbd">↑</span> <span className="kbd">↓</span> moverse
          </span>
          <span>
            <span className="kbd">
              <CornerDownLeft aria-hidden />
            </span>{' '}
            abrir
          </span>
          <span>
            <span className="kbd">/</span> buscar en la estantería
          </span>
          <span>
            <span className="kbd">N</span> añadir
          </span>
        </div>
      </div>
    </div>
  );
}
