import { useState } from 'react';
import { api, ApiError } from '../lib/api';
import { formatDate } from '../lib/format';
import type { GameDetail } from '../lib/types';
import type { Notify } from './Toasts';

interface Props {
  game: GameDetail;
  onChange: (game: GameDetail) => void;
  notify: Notify;
}

/** Una vez que te pasaste el juego, ya sea la primera o una rejugada. */
interface Partida {
  year: number | null;
  date: string | null;
  /**
   * Posición dentro de `game.replays`, o `null` si es la que vive en el propio
   * juego (`year` / `beatenAt`). Hace falta para saber a cuál afecta un cambio.
   */
  indice: number | null;
}

/** Qué está haciendo el formulario: nada, apuntar una nueva, o editar una. */
type Formulario = null | { modo: 'nueva' } | { modo: 'editar'; partida: Partida };

/** Cómo se lee una partida: con día si lo hay, si no el año, si no nada. */
function describirPartida(partida: Partida): string {
  if (partida.date) return formatDate(partida.date);
  if (partida.year !== null) return `en ${partida.year}`;
  return 'Año desconocido';
}

/**
 * De la más antigua a la más reciente.
 *
 * Las que no tienen año van las PRIMERAS: no acordarte de cuándo fue ya dice
 * algo, porque si fuera reciente lo sabrías.
 *
 * (Copia de `compararPartidas` en server/model.js; mantenlas a la par.)
 */
function compararPartidas(a: Partida, b: Partida): number {
  const anioA = a.year ?? Number.NEGATIVE_INFINITY;
  const anioB = b.year ?? Number.NEGATIVE_INFINITY;
  if (anioA !== anioB) return anioA - anioB;
  return String(a.date ?? '9999-99-99').localeCompare(String(b.date ?? '9999-99-99'));
}

/**
 * Las veces que te has pasado un juego, y el único sitio donde se tocan esas
 * fechas.
 *
 * La primera vive en el propio juego y las siguientes en `replays`, pero aquí
 * se muestran todas juntas y **ordenadas por fecha**, no por el orden en que
 * las apuntaste: si añades o corriges una partida y queda anterior a las que ya
 * había, pasa a ser la 1.ª y las demás corren.
 */
export function VecesPasado({ game, onChange, notify }: Props) {
  const [formulario, setFormulario] = useState<Formulario>(null);
  const [anio, setAnio] = useState<number | null>(new Date().getFullYear());
  const [dia, setDia] = useState('');
  const [guardando, setGuardando] = useState(false);

  const partidas: Partida[] = [
    { year: game.year, date: game.beatenAt, indice: null },
    ...game.replays.map((replay, indice) => ({ year: replay.year, date: replay.date, indice })),
  ].sort(compararPartidas);

  const fallo = (err: ApiError) => notify(err.message, 'bad');
  const cerrar = () => {
    setFormulario(null);
    setDia('');
    setAnio(new Date().getFullYear());
  };

  function abrirNueva() {
    setAnio(new Date().getFullYear());
    setDia('');
    setFormulario({ modo: 'nueva' });
  }

  function abrirEdicion(partida: Partida) {
    setAnio(partida.year);
    setDia(partida.date ?? '');
    setFormulario({ modo: 'editar', partida });
  }

  function guardar() {
    if (!formulario) return;
    setGuardando(true);
    const fecha = dia || null;

    const peticion =
      formulario.modo === 'nueva'
        ? api.addReplay(game.id, { year: anio, date: fecha })
        : formulario.partida.indice === null
          ? api.updateGame(game.id, { year: anio, beatenAt: fecha })
          : api.updateGame(game.id, {
              replays: game.replays.map((replay, i) =>
                i === formulario.partida.indice ? { year: anio, date: fecha } : replay,
              ),
            });

    peticion
      .then((actualizado) => {
        onChange(actualizado);
        cerrar();
        if (formulario.modo === 'nueva') {
          notify(`Apuntado: te lo has pasado ${actualizado.replays.length + 1} veces.`, 'good');
        }
      })
      .catch(fallo)
      .finally(() => setGuardando(false));
  }

  function borrar(partida: Partida) {
    if (partida.indice !== null) {
      api.deleteReplay(game.id, partida.indice).then(onChange).catch(fallo);
      return;
    }
    // Es la que vive en el propio juego: se asciende la rejugada más antigua
    // para ocupar su sitio, y así no queda un hueco.
    const [primera, ...resto] = game.replays;
    api
      .updateGame(game.id, { year: primera.year, beatenAt: primera.date, replays: resto })
      .then(onChange)
      .catch(fallo);
  }

  return (
    <div className="card">
      <div className="card__title">Veces que te lo has pasado</div>

      <ol className="veces">
        {partidas.map((partida, posicion) => (
          <li key={partida.indice ?? 'base'}>
            <span className="veces__num">{posicion + 1}.ª</span>
            <button
              type="button"
              className="veces__fecha veces__editar"
              onClick={() => abrirEdicion(partida)}
              title="Cambiar la fecha"
            >
              {describirPartida(partida)} ✎
            </button>
            {partidas.length > 1 && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                aria-label={`Quitar la ${posicion + 1}.ª vez`}
                onClick={() => borrar(partida)}
              >
                ✕
              </button>
            )}
          </li>
        ))}
      </ol>

      {formulario === null ? (
        <button type="button" className="btn btn--sm" style={{ marginTop: 10 }} onClick={abrirNueva}>
          🔁 Me lo he vuelto a pasar
        </button>
      ) : (
        <div className="rejugada">
          <div className="row row--wrap">
            <label className="setting" style={{ flex: 1, minWidth: 130, marginBottom: 0 }}>
              <span className="setting__label">Año</span>
              <input
                type="number"
                min={1970}
                max={2100}
                value={anio ?? ''}
                disabled={anio === null}
                placeholder="Desconocido"
                onChange={(event) => setAnio(Number(event.target.value))}
              />
            </label>
            <label
              className="setting"
              style={{ flex: 1, minWidth: 150, marginBottom: 0, opacity: anio === null ? 0.45 : 1 }}
            >
              <span className="setting__label">
                Día <span style={{ fontWeight: 400, color: 'var(--text-faint)' }}>(opcional)</span>
              </span>
              <input
                type="date"
                value={dia}
                disabled={anio === null}
                onChange={(event) => {
                  setDia(event.target.value);
                  // Si pones el día, el año se deduce solo.
                  const deducido = Number(event.target.value.slice(0, 4));
                  if (deducido >= 1970 && deducido <= 2100) setAnio(deducido);
                }}
              />
            </label>
          </div>

          <button
            type="button"
            className="chip"
            style={{ marginTop: 10 }}
            aria-pressed={anio === null}
            onClick={() => {
              if (anio === null) {
                setAnio(new Date().getFullYear());
              } else {
                setAnio(null);
                setDia('');
              }
            }}
          >
            No me acuerdo del año
          </button>

          <div className="row" style={{ marginTop: 12 }}>
            <button type="button" className="btn btn--primary btn--sm" disabled={guardando} onClick={guardar}>
              {guardando ? <span className="spinner" /> : formulario.modo === 'nueva' ? '🔁' : '💾'}{' '}
              {formulario.modo === 'nueva' ? 'Apuntar' : 'Guardar'}
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={cerrar}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      <p className="muted" style={{ marginTop: 8 }}>
        Cada vez aparece en su año dentro de la estantería. Si apuntas o corriges una y queda anterior a las que ya
        había, se recolocan solas.
      </p>
    </div>
  );
}
