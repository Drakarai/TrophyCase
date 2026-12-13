import { useState } from 'react';
import { Check, History, Pencil, Play, Repeat2, Trophy, X } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { formatDate, partidasDe, type Partida } from '../lib/format';
import type { GameDetail, Platform } from '../lib/types';
import { SelectorConsola } from './SelectorConsola';
import type { Notify } from './Toasts';

interface Props {
  game: GameDetail;
  platforms: Platform[];
  families: string[];
  onChange: (game: GameDetail) => void;
  notify: Notify;
  /** La vez que se está mirando en la ficha, y cómo cambiar a otra. */
  vezActiva?: number;
  onVez?: (vez: number) => void;
}

/** Qué está haciendo el formulario: nada, apuntar una nueva, o editar una. */
type Formulario =
  | null
  | { modo: 'nueva' }
  | { modo: 'editar'; partida: Partida }
  /** Eligiendo en qué plataforma la estás rejugando ahora mismo. */
  | { modo: 'rejugando' };

/** Cómo se lee una partida: con día si lo hay, si no el año, si no nada. */
function describirPartida(partida: Partida): string {
  if (partida.date) return formatDate(partida.date);
  if (partida.year !== null) return `en ${partida.year}`;
  return 'Año desconocido';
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
export function VecesPasado({ game, platforms, families, onChange, notify, vezActiva, onVez }: Props) {
  const [formulario, setFormulario] = useState<Formulario>(null);
  const [anio, setAnio] = useState<number | null>(new Date().getFullYear());
  const [dia, setDia] = useState('');
  const [donde, setDonde] = useState(game.platform);
  const [nota, setNota] = useState('');
  const [eligiendoConsola, setEligiendoConsola] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const partidas = partidasDe(game);
  const varias = partidas.length > 1;

  const nombreDe = (slug: string) => platforms.find((p) => p.slug === slug)?.name ?? slug;
  const colorDe = (slug: string) => platforms.find((p) => p.slug === slug)?.accent ?? '#888';

  const fallo = (err: ApiError) => notify(err.message, 'bad');
  const cerrar = () => {
    setFormulario(null);
    setDia('');
    setAnio(new Date().getFullYear());
    setEligiendoConsola(false);
    setNota('');
  };

  function abrirNueva() {
    setAnio(new Date().getFullYear());
    setDia(new Date().toISOString().slice(0, 10));
    // Si venías rejugándolo, es esa partida la que estás cerrando; si no, lo
    // normal es rejugarlo donde ya lo tienes.
    setDonde(game.replayingOn ?? game.platform);
    setEligiendoConsola(false);
    setNota('');
    setFormulario({ modo: 'nueva' });
  }

  function abrirEdicion(partida: Partida) {
    setAnio(partida.year);
    setDia(partida.date ?? '');
    setDonde(partida.platform);
    setEligiendoConsola(false);
    setNota(partida.note);
    setFormulario({ modo: 'editar', partida });
  }

  function guardar() {
    // El de «rejugando» no guarda nada: se resuelve al elegir la plataforma.
    if (!formulario || formulario.modo === 'rejugando') return;
    setGuardando(true);
    const fecha = dia || null;

    const peticion =
      formulario.modo === 'nueva'
        ? api.addReplay(game.id, { year: anio, date: fecha, platform: donde, note: nota })
        : formulario.partida.indice === null
          ? // La primera vez es la de la versión principal: su plataforma se
            // cambia desde «Datos», no desde aquí.
            api.updateGame(game.id, { year: anio, beatenAt: fecha, beatenNote: nota })
          : api.updateGame(game.id, {
              replays: game.replays.map((replay, i) =>
                i === formulario.partida.indice
                  ? // Con su nombre e imágenes: cambiar la fecha no los borra.
                    { ...replay, year: anio, date: fecha, platform: donde, note: nota }
                  : replay,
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
    const a = primera.aspecto;
    api
      .updateGame(game.id, {
        year: primera.year,
        beatenAt: primera.date,
        beatenNote: primera.note ?? '',
        // Su nombre e imágenes van con ella; las de la que se borra, no.
        aspectoPrimera: a
          ? {
              titulo: a.titulo,
              sgdbId: a.sgdbId,
              art: { grid: a.art.grid, gridThumb: a.art.gridThumb, hero: a.art.hero, logo: a.art.logo },
            }
          : null,
        replays: resto,
      })
      .then(onChange)
      .catch(fallo);
  }

  return (
    <section className="card">
      <h3 className="card__title">
        <History aria-hidden /> Veces que te lo has pasado
      </h3>

      <ol className="veces">
        {partidas.map((partida, posicion) => (
          <li key={partida.indice ?? 'base'} className={varias && partida.vez === vezActiva ? 'veces__activa' : undefined}>
            {varias && onVez ? (
              // El número abre la página de esa vez, con su nombre e imágenes.
              <button
                type="button"
                className="veces__num veces__ver"
                aria-pressed={partida.vez === vezActiva}
                title={partida.vez === vezActiva ? 'Es la que estás viendo' : 'Ver esta vez'}
                onClick={() => onVez(partida.vez)}
              >
                {posicion + 1}.ª
              </button>
            ) : (
              <span className="veces__num">{posicion + 1}.ª</span>
            )}
            {partida.aspecto?.titulo && <span className="veces__titulo">{partida.aspecto.titulo}</span>}
            <button
              type="button"
              className="veces__fecha veces__editar"
              onClick={() => abrirEdicion(partida)}
              title="Cambiar la fecha o la plataforma"
            >
              {describirPartida(partida)}
              <Pencil aria-hidden />
            </button>
            {game.versions.length > 1 && (
              <span className="pill">
                <span className="chip__dot" style={{ background: colorDe(partida.platform) ?? '#888' }} />
                {nombreDe(partida.platform)}
              </span>
            )}
            {partidas.length > 1 && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                aria-label={`Quitar la ${posicion + 1}.ª vez`}
                onClick={() => borrar(partida)}
              >
                <X aria-hidden />
              </button>
            )}
            {partida.note && <p className="veces__nota">{partida.note}</p>}
          </li>
        ))}
      </ol>

      {game.replayingOn && (
        <div className="rejugando-ahora">
          <span className="playing__pulse" />
          <span>
            Lo estás rejugando en <b>{nombreDe(game.replayingOn)}</b>. Sigue en su año de siempre, y además sale en
            «Ahora jugando» hasta que lo termines.
          </span>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => api.setReplaying(game.id, null).then(onChange).catch(fallo)}
          >
            Ya no
          </button>
        </div>
      )}

      {formulario === null ? (
        <div className="row row--wrap" style={{ marginTop: 10 }}>
          <button type="button" className="btn btn--sm" onClick={abrirNueva}>
            {game.replayingOn ? <Trophy aria-hidden /> : <Repeat2 aria-hidden />}
            {game.replayingOn ? 'Ya me lo he vuelto a pasar' : 'Me lo he vuelto a pasar'}
          </button>
          {!game.replayingOn && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setFormulario({ modo: 'rejugando' })}
            >
              <Play aria-hidden /> Lo estoy rejugando
            </button>
          )}
        </div>
      ) : formulario.modo === 'rejugando' ? (
        <div className="rejugada">
          <span className="setting__label">¿Dónde lo estás rejugando?</span>
          <p className="muted" style={{ margin: '4px 0 10px' }}>
            No pierde su sitio en la estantería: sigue estando pasado en su año. Sólo se marca que lo tienes entre
            manos, y sus trofeos de esa plataforma se pueden ir sincronizando mientras juegas.
          </p>
          <SelectorConsola
            platforms={platforms}
            families={families}
            valor={game.platform}
            sugeridas={game.availablePlatforms.map((slug) => ({ slug, sources: ['steamgriddb'] }))}
            onChange={(slug) => {
              cerrar();
              api.setReplaying(game.id, slug).then(onChange).catch(fallo);
            }}
          />
          <button type="button" className="btn btn--ghost btn--sm" style={{ marginTop: 10 }} onClick={cerrar}>
            Cancelar
          </button>
        </div>
      ) : (
        <div className="rejugada">
          {/* Los campos nunca se deshabilitan. Antes, una partida sin año los
              dejaba los dos bloqueados y la única forma de poder escribir era
              adivinar que el texto «No me acuerdo del año» era un botón: quien
              quería ponerle fecha a algo que tenía en «desconocido» no podía. */}
          <div className="row row--wrap">
            <label className="setting" style={{ flex: 1, minWidth: 130, marginBottom: 0 }}>
              <span className="setting__label">Año</span>
              <input
                type="number"
                min={1970}
                max={2100}
                value={anio ?? ''}
                placeholder="Desconocido"
                onChange={(event) => {
                  // Vaciarlo es decir «no me acuerdo», no el año cero.
                  const valor = event.target.value.trim();
                  setAnio(valor === '' ? null : Number(valor));
                  if (valor === '') setDia('');
                }}
              />
            </label>
            <label className="setting" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
              <span className="setting__label">
                Día <span style={{ fontWeight: 400, color: 'var(--text-faint)' }}>(opcional)</span>
              </span>
              <input
                type="date"
                value={dia}
                onChange={(event) => {
                  setDia(event.target.value);
                  // Si pones el día, el año se deduce solo.
                  const deducido = Number(event.target.value.slice(0, 4));
                  if (deducido >= 1970 && deducido <= 2100) setAnio(deducido);
                }}
              />
            </label>
          </div>

          {/* La primera vez va siempre en la versión principal: moverla sería
              mover el juego entero, y eso se hace en «Datos». */}
          {(formulario.modo === 'nueva' || formulario.partida.indice !== null) && (
            <div style={{ marginTop: 12 }}>
              <span className="setting__label">¿Dónde te lo pasaste esta vez?</span>
              {eligiendoConsola ? (
                <SelectorConsola
                  platforms={platforms}
                  families={families}
                  valor={donde}
                  sugeridas={game.availablePlatforms.map((slug) => ({ slug, sources: ['steamgriddb'] }))}
                  onChange={(slug) => {
                    setDonde(slug);
                    setEligiendoConsola(false);
                  }}
                />
              ) : (
                <div className="row row--wrap" style={{ marginTop: 6 }}>
                  <span className="pill">
                    <span className="chip__dot" style={{ background: colorDe(donde) ?? '#888' }} />
                    {nombreDe(donde)}
                  </span>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEligiendoConsola(true)}>
                    Cambiar
                  </button>
                  {!game.versions.some((v) => v.platform === donde) && (
                    <span className="muted">Se creará su pestaña de trofeos.</span>
                  )}
                </div>
              )}
            </div>
          )}

          <label className="setting" style={{ marginTop: 12, marginBottom: 0 }}>
            <span className="setting__label">
              Cómo fue esta vez <span style={{ fontWeight: 400, color: 'var(--text-faint)' }}>(opcional)</span>
            </span>
            <textarea
              className="veces__campo"
              rows={2}
              value={nota}
              placeholder="En difícil, sin morir, con el amigo…"
              onChange={(event) => setNota(event.target.value)}
            />
          </label>

          {/* Un atajo para vaciar los dos campos de golpe; el estado de verdad
              lo manda el campo del año, que se puede dejar en blanco a mano. */}
          <button
            type="button"
            className="chip"
            style={{ marginTop: 10 }}
            aria-pressed={anio === null}
            onClick={() => {
              setAnio(anio === null ? new Date().getFullYear() : null);
              setDia('');
            }}
          >
            No me acuerdo del año
          </button>

          <div className="row" style={{ marginTop: 12 }}>
            <button type="button" className="btn btn--primary btn--sm" disabled={guardando} onClick={guardar}>
              {guardando ? <span className="spinner" /> : formulario.modo === 'nueva' ? <Repeat2 aria-hidden /> : <Check aria-hidden />}{' '}
              {formulario.modo === 'nueva' ? 'Apuntar' : 'Guardar'}
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={cerrar}>
              Cancelar
            </button>
          </div>
        </div>
      )}

    </section>
  );
}
