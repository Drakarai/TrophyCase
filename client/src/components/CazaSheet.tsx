import { useEffect, useMemo, useState } from 'react';
import { Award, Gamepad2, Medal } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { SOURCE_LABEL } from '../lib/format';
import type { Game, Objetivo } from '../lib/types';
import { Sheet } from './Sheet';
import type { Notify } from './Toasts';
import { img } from '../lib/imagen';

interface Props {
  /** La biblioteca ya cargada: para poder abrir la ficha de lo que elijas. */
  games: Game[];
  onOpen: (game: Game) => void;
  onClose: () => void;
  notify: Notify;
}

/** Cuántos pueden faltar como mucho en cada corte. */
const CORTES = [
  { clave: 'uno', etiqueta: 'A uno', max: 1 },
  { clave: 'tres', etiqueta: 'A tres o menos', max: 3 },
  { clave: 'todos', etiqueta: 'Todo lo que falta', max: 99 },
] as const;

const COLOR_TIER: Record<string, string> = { bronze: '#c47c3e', silver: '#9aa6b2', gold: '#d4a017', platinum: '#7fa7c9' };

/**
 * El cazador de platinos: qué juegos tienes a punto de completar y qué trofeo
 * concreto te falta en cada uno.
 *
 * Es la pregunta que uno se hace de verdad al abrir la app —«¿qué puedo
 * rematar hoy?»— y que hasta ahora sólo se podía responder abriendo fichas de
 * una en una.
 */
export function CazaSheet({ games, onOpen, onClose, notify }: Props) {
  const [corte, setCorte] = useState<(typeof CORTES)[number]['clave']>('tres');
  const [objetivos, setObjetivos] = useState<Objetivo[] | null>(null);

  useEffect(() => {
    let vigente = true;
    setObjetivos(null);
    api
      .pendingTrophies(CORTES.find((c) => c.clave === corte)!.max)
      .then((datos) => {
        if (vigente) setObjetivos(datos);
      })
      .catch((err: ApiError) => {
        if (vigente) setObjetivos([]);
        notify(err.message, 'bad');
      });
    return () => {
      vigente = false;
    };
  }, [corte, notify]);

  const porJuego = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);

  return (
    <Sheet title="Cazador de platinos" onClose={onClose}>
      <div className="sheet__body">
        <p className="muted" style={{ marginBottom: 12 }}>
          Lo que te falta para completar cada juego, lo más cerca primero. Dentro de cada uno, los trofeos que más
          gente tiene arriba: suelen ser los más fáciles de rematar.
        </p>

        <div className="chips" style={{ marginBottom: 14 }}>
          {CORTES.map((opcion) => (
            <button
              key={opcion.clave}
              type="button"
              className="chip"
              aria-pressed={corte === opcion.clave}
              onClick={() => setCorte(opcion.clave)}
            >
              {opcion.etiqueta}
            </button>
          ))}
        </div>

        {objetivos === null && <span className="spinner" />}

        {objetivos !== null && objetivos.length === 0 && (
          <div className="empty">
            <div className="empty__mark">
              <Award aria-hidden />
            </div>
            <h2>Nada a tiro</h2>
            <p>
              {corte === 'todos'
                ? 'O no tienes trofeos importados todavía, o los tienes todos. Las dos son buenas noticias.'
                : 'Nada tan cerca. Prueba a ensanchar el corte de arriba.'}
            </p>
          </div>
        )}

        <div className="caza">
          {(objetivos ?? []).map((objetivo) => {
            const faltan = objetivo.total - objetivo.unlocked;
            const juego = porJuego.get(objetivo.gameId);
            return (
              <section className="caza__juego" key={`${objetivo.gameId}-${objetivo.platform}`}>
                <header className="caza__cabeza">
                  {objetivo.art.gridThumb ?? objetivo.art.grid ? (
                    <img
                      className="caza__cara"
                      src={img((objetivo.art.gridThumb ?? objetivo.art.grid) as string)}
                      alt=""
                      loading="lazy"
                    />
                  ) : (
                    <span className="caza__cara caza__cara--vacia">
                      <Gamepad2 aria-hidden />
                    </span>
                  )}
                  <div className="caza__quien">
                    <button
                      type="button"
                      className="caza__titulo"
                      disabled={!juego}
                      onClick={() => juego && onOpen(juego)}
                    >
                      {objetivo.title}
                    </button>
                    <p className="caza__pie">
                      {objetivo.platformName} · {objetivo.unlocked}/{objetivo.total}
                    </p>
                    <div className="progress" style={{ marginTop: 6 }}>
                      <div className="progress__fill" style={{ width: `${objetivo.percent}%` }} />
                    </div>
                  </div>
                  <span className={`caza__faltan${faltan === 1 ? ' caza__faltan--uno' : ''}`}>
                    <b>{faltan}</b>
                    {faltan === 1 ? 'falta' : 'faltan'}
                  </span>
                </header>

                <ul className="caza__lista">
                  {objetivo.trophies.map((trofeo) => (
                    <li key={trofeo.id}>
                      {trofeo.iconLocked ?? trofeo.icon ? (
                        <img src={img((trofeo.iconLocked ?? trofeo.icon) as string)} alt="" loading="lazy" />
                      ) : (
                        <span className="caza__sinicono">
                          <Award aria-hidden />
                        </span>
                      )}
                      <span className="caza__texto">
                        <b>{trofeo.name}</b>
                        <span>{trofeo.description || (trofeo.hidden ? 'Oculto' : SOURCE_LABEL[trofeo.source])}</span>
                      </span>
                      <span className="caza__rareza">
                        {trofeo.tier && (
                          <Medal aria-hidden style={{ width: 14, height: 14, color: COLOR_TIER[trofeo.tier] }} />
                        )}
                        {/* Cuánta gente lo tiene: cuanto más alto, más fácil. */}
                        {trofeo.rarity !== null && <span>{trofeo.rarity.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %</span>}
                      </span>
                    </li>
                  ))}
                  {objetivo.trophies.length < faltan && (
                    <li className="caza__mas">y {faltan - objetivo.trophies.length} más</li>
                  )}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}
