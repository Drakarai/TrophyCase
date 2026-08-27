import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { etiquetaAnio, formatDate } from '../lib/format';
import type { ArtImage, ArtType, GameDetail, Platform, ProviderStatus } from '../lib/types';
import { Sheet } from './Sheet';
import { StarInput } from './StarRating';
import { TrophyPanel } from './TrophyPanel';
import type { Notify } from './Toasts';

interface Props {
  game: GameDetail;
  platforms: Platform[];
  families: string[];
  providers: ProviderStatus;
  onChange: (game: GameDetail) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
  notify: Notify;
}

/** La ficha completa: portada grande, tu nota, tu opinión y los trofeos. */
export function GameSheet({ game, platforms, families, providers, onChange, onDelete, onClose, notify }: Props) {
  const [review, setReview] = useState(game.review);
  const [savingReview, setSavingReview] = useState(false);
  const [editingPlatform, setEditingPlatform] = useState(false);
  const [changingArt, setChangingArt] = useState<ArtType | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);

  const platform = platforms.find((p) => p.slug === game.platform);
  // Muchos juegos sólo tienen carátula vertical. Estirarla como banner queda
  // fatal, así que en ese caso se difumina de fondo y la carátula se enseña
  // entera, como un póster.
  const banner = game.art.hero;
  const backdrop = banner ?? game.art.grid;

  // La opinión se guarda sola un segundo después de dejar de escribir.
  useEffect(() => {
    if (review === game.review) return;
    setSavingReview(true);
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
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

  const patch = (body: Record<string, unknown>) =>
    api.updateGame(game.id, body).then(onChange).catch((err: ApiError) => notify(err.message, 'bad'));

  return (
    <Sheet title={game.title} onClose={onClose} bare>
      <div className="hero">
        {backdrop && <img className={`hero__bg${banner ? '' : ' hero__bg--blur'}`} src={backdrop} alt="" />}
        <div className="hero__veil" />
        <div className="hero__content">
          {game.art.grid && <img className="hero__poster" src={game.art.grid} alt="" />}
          <div>
            {game.art.logo ? (
              <img className="hero__logo" src={game.art.logo} alt={game.title} />
            ) : (
              <h1 className="hero__title">{game.title}</h1>
            )}
            <div className="row" style={{ marginTop: 10 }}>
              {game.status === 'playing' && <span className="pill pill--playing">🎮 Jugando</span>}
              {game.status === 'pending' && <span className="pill pill--pending">📌 Pendiente</span>}
              {game.status === 'beaten' && <span className="pill pill--accent">{game.year}</span>}
              {game.status === 'beaten' && game.replays.length > 0 && (
                <span className="pill pill--repeat">{game.replays.length + 1} veces</span>
              )}
              <span className="pill" style={{ background: platform?.accent ?? undefined }}>
                {game.platformName}
              </span>
              {game.favorite && <span className="pill pill--gold">★ Favorito</span>}
            </div>
          </div>
          <div className="hero__facts">
            <button type="button" className="btn btn--icon hero__close" onClick={onClose} aria-label="Cerrar">
              ✕
            </button>
          </div>
        </div>
      </div>

      <div className="detail">
        {/* --- columna izquierda: tu ficha --- */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {game.status === 'pending' && (
            <div className="card card--destacada">
              <div className="card__title">Lo tienes pendiente</div>
              <p className="muted" style={{ marginBottom: 12 }}>
                Cuando lo empieces, dale aquí y pasa a «Ahora jugando».
              </p>
              <button type="button" className="btn btn--primary" onClick={() => void patch({ status: 'playing' })}>
                🎮 Empezar a jugarlo
              </button>
            </div>
          )}

          {game.status === 'playing' && (
            <div className="card card--destacada">
              <div className="card__title">Lo estás jugando</div>
              <p className="muted" style={{ marginBottom: 12 }}>
                Cuando lo termines, dale aquí: se archiva en su año y podrás ponerle nota y reseña.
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
                🏆 Ya me lo he pasado
              </button>
            </div>
          )}

          <div className="card">
            <div className="card__title">Tu nota</div>
            <StarInput value={game.rating} onChange={(value) => void patch({ rating: value })} />
          </div>

          <div className="card">
            <div className="card__title">
              Tu opinión {savingReview && <span className="spinner" style={{ verticalAlign: 'middle' }} />}
            </div>
            <textarea
              className="review"
              value={review}
              onChange={(event) => setReview(event.target.value)}
              placeholder="Opcional. Escribe lo que quieras: se guarda solo."
            />
          </div>

          <div className="card">
            <div className="card__title">Datos</div>
            <div className="meta-grid">
              <div className="meta">
                <div className="meta__label">Año en que lo pasaste</div>
                {game.year === null ? (
                  <button
                    type="button"
                    className="meta__value"
                    style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left' }}
                    onClick={() => void patch({ year: new Date().getFullYear() })}
                  >
                    Desconocido ✎
                  </button>
                ) : (
                  <input
                    className="meta__value"
                    type="number"
                    min={1970}
                    max={2100}
                    defaultValue={game.year}
                    style={{ width: '100%', border: 'none', background: 'transparent', outline: 'none' }}
                    onBlur={(event) => {
                      const year = Number(event.target.value);
                      if (year !== game.year) void patch({ year });
                    }}
                  />
                )}
                {game.year !== null && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    style={{ marginTop: 4, padding: '2px 0' }}
                    onClick={() => void patch({ year: null, beatenAt: null })}
                  >
                    No me acuerdo
                  </button>
                )}
              </div>
              <label className="meta">
                <div className="meta__label">Fecha exacta</div>
                <input
                  className="meta__value"
                  type="date"
                  defaultValue={game.beatenAt ?? ''}
                  style={{ width: '100%', border: 'none', background: 'transparent', outline: 'none' }}
                  onBlur={(event) => {
                    if ((event.target.value || null) !== game.beatenAt) void patch({ beatenAt: event.target.value || null });
                  }}
                />
              </label>
              <div className="meta">
                <div className="meta__label">Consola</div>
                <button
                  type="button"
                  className="meta__value"
                  style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left' }}
                  onClick={() => setEditingPlatform((v) => !v)}
                >
                  {game.platformName} ✎
                </button>
              </div>
              <div className="meta">
                <div className="meta__label">Añadido</div>
                <div className="meta__value" style={{ fontSize: 13 }}>
                  {formatDate(game.createdAt)}
                </div>
              </div>
            </div>

            {editingPlatform && (
              <div style={{ marginTop: 12 }}>
                <p className="muted" style={{ marginBottom: 8 }}>
                  Mover a otro subapartado. Marcadas en azul, las consolas en las que consta que salió el juego.
                </p>
                {families.map((family) => {
                  const list = platforms.filter((p) => p.family === family);
                  if (list.length === 0) return null;
                  return (
                    <div key={family} style={{ marginBottom: 10 }}>
                      <div className="card__title" style={{ marginBottom: 6 }}>
                        {family}
                      </div>
                      <div className="chips">
                        {list.map((p) => (
                          <button
                            key={p.slug}
                            type="button"
                            className="chip"
                            aria-pressed={game.platform === p.slug}
                            style={
                              game.availablePlatforms.includes(p.slug) && game.platform !== p.slug
                                ? { borderColor: 'var(--accent)', color: 'var(--accent-text)' }
                                : undefined
                            }
                            onClick={() => {
                              setEditingPlatform(false);
                              void patch({ platform: p.slug });
                            }}
                          >
                            <span className="chip__dot" style={{ background: p.accent }} />
                            {p.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {game.status === 'beaten' && (
            <div className="card">
              <div className="card__title">Veces que te lo has pasado</div>
              <ol className="veces">
                <li>
                  <span className="veces__num">1.ª</span>
                  <span className="veces__fecha">
                    {game.beatenAt ? formatDate(game.beatenAt) : `en ${etiquetaAnio(game.year).toLowerCase()}`}
                  </span>
                </li>
                {game.replays.map((replay, indice) => (
                  <li key={`${replay.year}-${replay.date}-${indice}`}>
                    <span className="veces__num">{indice + 2}.ª</span>
                    <span className="veces__fecha">
                      {replay.date ? formatDate(replay.date) : `en ${etiquetaAnio(replay.year).toLowerCase()}`}
                    </span>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      aria-label="Quitar esta vez"
                      onClick={() =>
                        api
                          .deleteReplay(game.id, indice)
                          .then(onChange)
                          .catch((err: ApiError) => notify(err.message, 'bad'))
                      }
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ol>
              <button
                type="button"
                className="btn btn--sm"
                style={{ marginTop: 10 }}
                onClick={() =>
                  api
                    .addReplay(game.id)
                    .then((actualizado) => {
                      onChange(actualizado);
                      notify(`Apuntado: te lo has pasado ${actualizado.replays.length + 1} veces.`, 'good');
                    })
                    .catch((err: ApiError) => notify(err.message, 'bad'))
                }
              >
                🔁 Me lo he vuelto a pasar
              </button>
              <p className="muted" style={{ marginTop: 8 }}>
                Aparecerá también en el año de cada rejugada.
              </p>
            </div>
          )}

          <div className="card">
            <div className="card__title">Imágenes</div>
            <div className="row row--wrap">
              <button type="button" className="chip" aria-pressed={game.favorite} onClick={() => void patch({ favorite: !game.favorite })}>
                ★ {game.favorite ? 'Quitar de favoritos' : 'Marcar favorito'}
              </button>
              {game.sources.steamgriddbId ? (
                (['grid', 'hero', 'logo'] as ArtType[]).map((type) => (
                  <button key={type} type="button" className="btn btn--sm" onClick={() => setChangingArt(type)}>
                    Cambiar {type === 'grid' ? 'carátula' : type === 'hero' ? 'banner' : 'logo'}
                  </button>
                ))
              ) : (
                <span className="muted">Este juego no está enlazado a SteamGridDB.</span>
              )}
            </div>
            {changingArt && game.sources.steamgriddbId && (
              <ArtPicker
                sgdbId={game.sources.steamgriddbId}
                type={changingArt}
                onPick={(url) => {
                  setChangingArt(null);
                  void patch({ art: { [changingArt]: url } });
                }}
                onCancel={() => setChangingArt(null)}
                notify={notify}
              />
            )}
          </div>

          <div className="row row--end">
            {game.status === 'beaten' && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => void patch({ status: 'playing' })}
              >
                Volver a «jugando»
              </button>
            )}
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
              Quitar de la estantería
            </button>
          </div>
        </div>

        {/* --- columna derecha: trofeos --- */}
        <TrophyPanel game={game} providers={providers} onChange={onChange} notify={notify} />
      </div>
    </Sheet>
  );
}

function ArtPicker({
  sgdbId,
  type,
  onPick,
  onCancel,
  notify,
}: {
  sgdbId: number;
  type: ArtType;
  onPick: (url: string) => void;
  onCancel: () => void;
  notify: Notify;
}) {
  const [images, setImages] = useState<ArtImage[] | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .art(sgdbId, type)
      .then((found) => alive && setImages(found))
      .catch((err: ApiError) => {
        if (!alive) return;
        setImages([]);
        notify(err.message, 'bad');
      });
    return () => {
      alive = false;
    };
  }, [sgdbId, type, notify]);

  return (
    <div style={{ marginTop: 12 }}>
      {images === null && <span className="spinner" />}
      {images?.length === 0 && <p className="muted">SteamGridDB no tiene imágenes de ese tipo para este juego.</p>}
      {images && images.length > 0 && (
        <div className="results" style={{ maxHeight: 260 }}>
          {images.slice(0, 24).map((image) => (
            <button key={image.url} type="button" className="result" onClick={() => onPick(image.url)}>
              <div className="result__art" style={type === 'grid' ? undefined : { aspectRatio: '16 / 9' }}>
                <img src={image.thumb} alt="" loading="lazy" />
              </div>
            </button>
          ))}
        </div>
      )}
      <button type="button" className="btn btn--ghost btn--sm" style={{ marginTop: 8 }} onClick={onCancel}>
        Cancelar
      </button>
    </div>
  );
}
