import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Gamepad2,
  ImageIcon,
  Info,
  PenLine,
  Pencil,
  Play,
  Plus,
  Repeat2,
  RotateCcw,
  Star,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { aparienciaDe, formatDate, formatHoras, minutosDe, partidasDe } from '../lib/format';
import type { ArtType, GameDetail, Platform, ProviderStatus } from '../lib/types';
import { ArtPicker } from './ArtPicker';
import { AspectoPartida } from './AspectoPartida';
import { Sheet } from './Sheet';
import { StarInput } from './StarRating';
import { SelectorConsola } from './SelectorConsola';
import { TrophyPanel } from './TrophyPanel';
import { VecesPasado } from './VecesPasado';
import { TiempoJugado } from './TiempoJugado';
import type { Notify } from './Toasts';
import { img } from '../lib/imagen';

interface Props {
  game: GameDetail;
  platforms: Platform[];
  families: string[];
  providers: ProviderStatus;
  onChange: (game: GameDetail) => void;
  /**
   * Para guardar lo que quedaba pendiente al cerrar la ficha: actualiza la
   * biblioteca sin volver a abrirla, que es lo que haría `onChange`.
   */
  onSavedInBackground?: (game: GameDetail) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
  notify: Notify;
  /** Cuál de las veces que te lo pasaste se está mirando (1 = la primera). */
  vez?: number;
  onVez?: (vez: number) => void;
}

/** La ficha completa: portada grande, tu nota, tu opinión y los trofeos. */
export function GameSheet({
  game,
  platforms,
  families,
  providers,
  onChange,
  onSavedInBackground,
  onDelete,
  onClose,
  notify,
  vez = 1,
  onVez,
}: Props) {
  const [review, setReview] = useState(game.review);
  const [savingReview, setSavingReview] = useState(false);
  const [editingPlatform, setEditingPlatform] = useState(false);
  const [changingArt, setChangingArt] = useState<ArtType | null>(null);
  const [anadiendoVersion, setAnadiendoVersion] = useState(false);
  // Qué versión se está mirando. Se guarda la plataforma, no el índice: al
  // añadir o quitar versiones los índices bailan.
  const [versionActiva, setVersionActiva] = useState(game.platform);
  const saveTimer = useRef<number | undefined>(undefined);

  const version = game.versions.find((v) => v.platform === versionActiva) ?? game.versions[0];
  const colorDe = (slug: string) => platforms.find((p) => p.slug === slug)?.accent;
  // Cada vez que te lo pasaste puede tener su nombre y sus imágenes (los
  // recopilatorios): la ficha enseña los de la que se ha abierto.
  const partidas = partidasDe(game);
  const partida = partidas.find((p) => p.vez === vez) ?? partidas[0];
  const ap = aparienciaDe(game, partida.aspecto);
  const varias = partidas.length > 1;
  // En un juego con varias veces, «Imágenes» cambia las de esta vez o las del
  // juego entero (las que salen en el inicio, la lista y la vitrina).
  const [ambito, setAmbito] = useState<'vez' | 'juego'>('vez');
  // Muchos juegos sólo tienen carátula vertical. Estirarla como banner queda
  // fatal, así que en ese caso se difumina de fondo y la carátula se enseña
  // entera, como un póster.
  const banner = ap.hero;
  const backdrop = banner ?? ap.grid;

  /**
   * Si cierras la ficha antes de que salte el guardado, lo último que
   * escribiste se perdía: el temporizador moría con la ficha. Ahora se guarda
   * en ese momento, sin esperar.
   */
  const pendiente = useRef<string | null>(null);

  // La opinión se guarda sola un momento después de dejar de escribir.
  useEffect(() => {
    if (review === game.review) return;
    setSavingReview(true);
    pendiente.current = review;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      pendiente.current = null;
      api
        .updateGame(game.id, { review })
        .then(onChange)
        .catch((err: ApiError) => notify(err.message, 'bad'))
        .finally(() => setSavingReview(false));
    }, 900);
    return () => window.clearTimeout(saveTimer.current);
    // `game.review` cambia al guardar; sólo nos interesa reaccionar al texto local.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [review]);

  const guardarAlSalir = useRef(onSavedInBackground);
  guardarAlSalir.current = onSavedInBackground;
  useEffect(
    () => () => {
      if (pendiente.current === null) return;
      const texto = pendiente.current;
      pendiente.current = null;
      api
        .updateGame(game.id, { review: texto })
        .then((g) => guardarAlSalir.current?.(g))
        .catch((err: ApiError) => notify(err.message, 'bad'));
    },
    // Sólo al desmontar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // La caja de la reseña crece con el texto: un texto recortado a media frase
  // con su asa de redimensionar parecía un formulario, no algo que escribiste.
  const cajaResena = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const caja = cajaResena.current;
    if (!caja) return;
    caja.style.height = 'auto';
    caja.style.height = `${caja.scrollHeight + 2}px`;
  }, [review]);

  const patch = (body: Record<string, unknown>) =>
    api.updateGame(game.id, body).then(onChange).catch((err: ApiError) => notify(err.message, 'bad'));

  const estadoPill =
    game.status === 'playing' ? (
      <span className="pill">
        <Gamepad2 aria-hidden /> Jugando
      </span>
    ) : game.status === 'pending' ? (
      <span className="pill">
        <Bookmark aria-hidden /> Pendiente
      </span>
    ) : (
      <span className="pill">{game.year ?? 'Año desconocido'}</span>
    );

  return (
    <Sheet title={ap.titulo} onClose={onClose} bare>
      <div className="hero">
        {backdrop && <img className={`hero__bg${banner ? '' : ' hero__bg--blur'}`} src={img(backdrop)} alt="" />}
        <div className="hero__veil" />
        <div className="hero__content">
          {ap.grid && <img className="hero__poster" src={img(ap.grid)} alt="" />}
          <div className="hero__texto">
            {ap.logo ? (
              <img className="hero__logo" src={img(ap.logo)} alt={ap.titulo} />
            ) : (
              <h1 className="hero__title">{ap.titulo}</h1>
            )}
            {/* Si esta vez tiene nombre propio, se dice de qué juego es. */}
            {ap.titulo !== game.title && (
              <p className="hero__parte">
                Dentro de {game.title} · {partida.vez}.ª vez
              </p>
            )}
            <div className="hero__meta">
              {estadoPill}
              {game.replayingOn && (
                <span className="pill">
                  <Repeat2 aria-hidden /> Rejugando
                </span>
              )}
              {game.status === 'beaten' && game.replays.length > 0 && (
                <span className="pill">{game.replays.length + 1} veces</span>
              )}
              {minutosDe(game) > 0 && <span className="pill">{formatHoras(minutosDe(game))}</span>}
              {/* Las plataformas en neutro, con su color sólo en el punto:
                  antes cada una era una pastilla de su color y la cabecera
                  parecía un arcoíris. */}
              {game.versions.map((v) => (
                <span key={v.platform} className="pill">
                  <span className="chip__dot" style={{ background: colorDe(v.platform) ?? '#888' }} />
                  {v.platformName}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="hero__facts">
          <button
            type="button"
            className="btn btn--icon hero__fav"
            aria-pressed={game.favorite}
            aria-label={game.favorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
            title={game.favorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
            onClick={() => void patch({ favorite: !game.favorite })}
          >
            <Star />
          </button>
          <button type="button" className="btn btn--icon hero__close" onClick={onClose} aria-label="Cerrar">
            <X />
          </button>
        </div>
      </div>

      <div className="detail">
        {/* --- columna izquierda: tu ficha --- */}
        <div className="detail__col">
          {game.status === 'pending' && (
            <div className="card card--destacada">
              <div className="card__title">
                <Bookmark aria-hidden /> Lo tienes pendiente
              </div>
              <p className="muted" style={{ marginBottom: 14 }}>
                Cuando lo empieces, pasa a «Ahora jugando».
              </p>
              <button type="button" className="btn btn--primary" onClick={() => void patch({ status: 'playing' })}>
                <Play aria-hidden /> Empezar a jugarlo
              </button>
            </div>
          )}

          {game.status === 'playing' && (
            <div className="card card--destacada">
              <div className="card__title">
                <Gamepad2 aria-hidden /> Lo estás jugando
              </div>
              <p className="muted" style={{ marginBottom: 14 }}>
                Cuando lo termines se archiva en su año y le podrás poner nota.
              </p>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  const hoy = new Date();
                  void patch({
                    status: 'beaten',
                    year: hoy.getFullYear(),
                    beatenAt: hoy.toISOString().slice(0, 10),
                  });
                }}
              >
                <Trophy aria-hidden /> Ya me lo he pasado
              </button>
            </div>
          )}

          <section className="card">
            <h3 className="card__title">
              <Star aria-hidden /> Tu nota
            </h3>
            <StarInput value={game.rating} onChange={(value) => void patch({ rating: value })} />
          </section>

          <section className="card">
            <h3 className="card__title">
              <PenLine aria-hidden /> Tu opinión
            </h3>
            <textarea
              ref={cajaResena}
              className="review"
              value={review}
              onChange={(event) => setReview(event.target.value)}
              placeholder="Qué te pareció, lo que más te gustó, lo que menos…"
              aria-label="Tu opinión"
            />
            <div className="review__estado" aria-live="polite">
              {savingReview ? (
                <>
                  <span className="spinner" style={{ width: 11, height: 11 }} /> Guardando…
                </>
              ) : review ? (
                <>
                  <Check aria-hidden style={{ width: 13, height: 13 }} /> Guardado
                </>
              ) : (
                'Opcional. Se guarda solo.'
              )}
            </div>
          </section>

          {game.status === 'beaten' && (
            <VecesPasado
              game={game}
              platforms={platforms}
              families={families}
              onChange={onChange}
              notify={notify}
              vezActiva={partida.vez}
              onVez={(v) => {
                setAmbito('vez');
                onVez?.(v);
              }}
            />
          )}

          <section className="card">
            <h3 className="card__title">
              <Info aria-hidden /> Datos
            </h3>
            <div className="meta-grid">
              <div className="meta">
                <div className="meta__label">Plataforma principal</div>
                <div className="meta__value">
                  <button type="button" onClick={() => setEditingPlatform((v) => !v)}>
                    <span className="chip__dot" style={{ background: colorDe(game.platform) ?? '#888' }} />
                    {game.platformName}
                    <Pencil aria-hidden />
                  </button>
                </div>
              </div>
              <div className="meta">
                <div className="meta__label">Añadido</div>
                <div className="meta__value">{formatDate(game.createdAt)}</div>
              </div>
            </div>

            <div className="meta__label" style={{ marginTop: 16 }}>
              Tiempo jugado
            </div>
            <TiempoJugado game={game} onChange={onChange} notify={notify} />

            {editingPlatform && (
              <div style={{ marginTop: 16 }}>
                <p className="muted" style={{ marginBottom: 12 }}>
                  Se lleva consigo sus trofeos y las veces que te lo pasaste en ella.
                </p>
                <SelectorConsola
                  platforms={platforms}
                  families={families}
                  valor={game.platform}
                  sugeridas={game.availablePlatforms.map((slug) => ({ slug, sources: ['steamgriddb'] }))}
                  onChange={(slug) => {
                    setEditingPlatform(false);
                    void patch({ platform: slug });
                  }}
                />
              </div>
            )}
          </section>

          <section className="card">
            <h3 className="card__title">
              <ImageIcon aria-hidden /> {varias ? 'Nombre e imágenes' : 'Imágenes'}
            </h3>
            {varias && (
              <div className="segmented segmented--sm segmented--ancho" role="group" aria-label="Qué cambiar" style={{ marginBottom: 14 }}>
                <button
                  type="button"
                  className="segmented__opcion"
                  aria-pressed={ambito === 'vez'}
                  onClick={() => setAmbito('vez')}
                >
                  Sólo la {partida.vez}.ª vez
                </button>
                <button
                  type="button"
                  className="segmented__opcion"
                  aria-pressed={ambito === 'juego'}
                  onClick={() => setAmbito('juego')}
                >
                  Todo el juego
                </button>
              </div>
            )}
            {varias && ambito === 'vez' ? (
              <AspectoPartida game={game} partida={partida} onChange={onChange} notify={notify} />
            ) : (
              <>
            {game.sources.steamgriddbId ? (
              <div className="row row--wrap">
                {(['grid', 'hero', 'logo'] as ArtType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    className="chip"
                    aria-pressed={changingArt === type}
                    onClick={() => setChangingArt(changingArt === type ? null : type)}
                  >
                    {type === 'grid' ? 'Carátula' : type === 'hero' ? 'Banner' : 'Logo'}
                  </button>
                ))}
              </div>
            ) : (
              <p className="muted">Este juego no está enlazado a SteamGridDB, así que no hay otras imágenes que elegir.</p>
            )}
            {changingArt && game.sources.steamgriddbId && (
              <ArtPicker
                sgdbId={game.sources.steamgriddbId}
                type={changingArt}
                onPick={(url, thumb) => {
                  setChangingArt(null);
                  // Al cambiar la carátula se guarda también su miniatura, que
                  // es la que se pinta en la estantería.
                  void patch({
                    art: changingArt === 'grid' ? { grid: url, gridThumb: thumb } : { [changingArt]: url },
                  });
                }}
                onCancel={() => setChangingArt(null)}
                notify={notify}
              />
            )}
              </>
            )}
          </section>

          <div className="acciones-ficha">
            {game.status === 'beaten' && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => void patch({ status: 'playing' })}
              >
                <RotateCcw aria-hidden /> Volver a «jugando»
              </button>
            )}
            <div className="spacer" />
            <button
              type="button"
              className="btn btn--danger btn--sm"
              onClick={() => {
                if (!confirm(`¿Quitar «${game.title}» de la estantería? No se puede deshacer.`)) return;
                api
                  .deleteGame(game.id)
                  .then(() => onDelete(game.id))
                  .catch((err: ApiError) => notify(err.message, 'bad'));
              }}
            >
              <Trash2 aria-hidden /> Quitar de la estantería
            </button>
          </div>
        </div>

        {/* --- columna derecha: trofeos, una pestaña por plataforma --- */}
        <div className="detail__col">
          {(game.versions.length > 1 || anadiendoVersion) && (
            <div className="versiones" role="tablist" aria-label="Plataformas">
              <div className="chips">
                {game.versions.map((v) => (
                  <button
                    key={v.platform}
                    type="button"
                    role="tab"
                    className="chip"
                    aria-selected={v.platform === version.platform}
                    aria-pressed={v.platform === version.platform}
                    onClick={() => setVersionActiva(v.platform)}
                  >
                    <span className="chip__dot" style={{ background: colorDe(v.platform) ?? '#888' }} />
                    {v.platformName}
                    {v.trophyStats.total > 0 && (
                      <span className="chip__contador">
                        {v.trophyStats.unlocked}/{v.trophyStats.total}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {anadiendoVersion && (
            <section className="card">
              <h3 className="card__title">¿En qué otra plataforma te lo has jugado?</h3>
              <p className="muted" style={{ marginBottom: 14 }}>
                Tendrá sus propios logros y su propio progreso, sin tocar los que ya tienes.
              </p>
              <SelectorConsola
                platforms={platforms}
                families={families}
                valor={null}
                sugeridas={game.availablePlatforms
                  .filter((slug) => !game.versions.some((v) => v.platform === slug))
                  .map((slug) => ({ slug, sources: ['steamgriddb'] }))}
                onChange={(slug) => {
                  setAnadiendoVersion(false);
                  api
                    .addVersion(game.id, slug)
                    .then((actualizado) => {
                      onChange(actualizado);
                      setVersionActiva(slug);
                    })
                    .catch((err: ApiError) => notify(err.message, 'bad'));
                }}
              />
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                style={{ marginTop: 12 }}
                onClick={() => setAnadiendoVersion(false)}
              >
                Cancelar
              </button>
            </section>
          )}

          <TrophyPanel game={game} version={version} providers={providers} onChange={onChange} notify={notify} />

          <div className="acciones-ficha">
            {!anadiendoVersion && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAnadiendoVersion(true)}>
                <Plus aria-hidden /> Otra plataforma
              </button>
            )}
            {game.versions.length > 1 && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  if (
                    !confirm(
                      `¿Quitar la versión de ${version.platformName} con sus trofeos? Las veces que te lo pasaste en ` +
                        `ella pasarán a la de ${game.versions[0].platformName}.`,
                    )
                  ) {
                    return;
                  }
                  api
                    .deleteVersion(game.id, version.platform)
                    .then((actualizado) => {
                      onChange(actualizado);
                      setVersionActiva(actualizado.versions[0].platform);
                    })
                    .catch((err: ApiError) => notify(err.message, 'bad'));
                }}
              >
                <X aria-hidden /> Quitar la de {version.platformName}
              </button>
            )}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
