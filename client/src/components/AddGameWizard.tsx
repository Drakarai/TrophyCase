import { useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { describeSources } from '../lib/format';
import type { ArtImage, CandidateDetail, GameDetail, Platform, SearchResult } from '../lib/types';
import { Sheet } from './Sheet';
import { StarInput } from './StarRating';
import type { Notify } from './Toasts';

interface Props {
  platforms: Platform[];
  families: string[];
  onClose: () => void;
  onCreated: (game: GameDetail) => void;
  notify: Notify;
}

type Step = 'buscar' | 'consola' | 'ficha' | 'caratula';

const STEP_LABELS: Record<Step, string> = {
  buscar: '1 · Buscar',
  consola: '2 · Consola',
  ficha: '3 · Tu ficha',
  caratula: '4 · Carátula',
};

const STEP_ORDER: Step[] = ['buscar', 'consola', 'ficha', 'caratula'];

export function AddGameWizard({ platforms, families, onClose, onCreated, notify }: Props) {
  const [step, setStep] = useState<Step>('buscar');

  // --- paso 1: búsqueda ---
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // --- paso 2: candidato elegido ---
  const [candidate, setCandidate] = useState<CandidateDetail | null>(null);
  const [loadingCandidate, setLoadingCandidate] = useState(false);
  const [platform, setPlatform] = useState<string | null>(null);
  const [showAllPlatforms, setShowAllPlatforms] = useState(false);

  // --- paso 3: tu ficha ---
  const [status, setStatus] = useState<'beaten' | 'playing' | 'pending'>('beaten');
  // `null` = no te acuerdas de cuándo te lo pasaste.
  const [year, setYear] = useState<number | null>(new Date().getFullYear());
  const [rating, setRating] = useState<number | null>(null);
  const [review, setReview] = useState('');
  const [beatenAt, setBeatenAt] = useState('');
  const [favorite, setFavorite] = useState(false);

  // --- paso 4: carátula ---
  const [grids, setGrids] = useState<ArtImage[] | null>(null);
  const [chosenGrid, setChosenGrid] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const platformMap = useMemo(() => new Map(platforms.map((p) => [p.slug, p])), [platforms]);

  // Búsqueda con freno: no se dispara en cada tecla.
  useEffect(() => {
    const query = term.trim();
    if (query.length < 2) {
      setResults(null);
      setSearchError(null);
      return;
    }
    setSearching(true);
    const timer = setTimeout(() => {
      api
        .search(query)
        .then((found) => {
          setResults(found);
          setSearchError(null);
        })
        .catch((err: ApiError) => {
          setResults([]);
          setSearchError(err.message);
        })
        .finally(() => setSearching(false));
    }, 350);
    return () => {
      clearTimeout(timer);
      setSearching(false);
    };
  }, [term]);

  async function chooseGame(result: SearchResult) {
    setLoadingCandidate(true);
    setStep('consola');
    try {
      const detail = await api.candidate(result.sgdbId);
      setCandidate(detail);
      setChosenGrid(detail.art.grid);
      // Si sólo salió en una consola, no tiene sentido preguntar.
      const only = detail.platforms.candidates;
      if (only.length === 1) setPlatform(only[0].slug);
    } catch (err) {
      notify((err as ApiError).message, 'bad');
      setStep('buscar');
    } finally {
      setLoadingCandidate(false);
    }
  }

  async function loadGrids() {
    if (!candidate || grids) return;
    try {
      setGrids(await api.art(candidate.game.sgdbId, 'grid'));
    } catch {
      setGrids([]);
    }
  }

  async function save() {
    if (!candidate || !platform) return;
    setSaving(true);
    try {
      const game = await api.createGame({
        title: candidate.game.name,
        // Un juego a medias no tiene todavía año en que lo pasaste; se guarda el
        // actual como marcador y se pregunta de verdad al darlo por terminado.
        year,
        status,
        platform,
        availablePlatforms: candidate.platforms.candidates.map((c) => c.slug),
        rating,
        review,
        beatenAt: beatenAt || null,
        favorite,
        art: { ...candidate.art, grid: chosenGrid },
        sources: {
          steamgriddbId: candidate.game.sgdbId,
          steamAppId: candidate.game.steamAppId,
        },
      });
      onCreated(game);
    } catch (err) {
      notify((err as ApiError).message, 'bad');
      setSaving(false);
    }
  }

  const candidateSlugs = new Set(candidate?.platforms.candidates.map((c) => c.slug) ?? []);
  const canContinue = step === 'consola' ? Boolean(platform) : true;

  return (
    <Sheet title="Añadir un juego pasado" onClose={onClose}>
      <div className="sheet__body">
        <div className="steps">
          {STEP_ORDER.map((key) => {
            const position = STEP_ORDER.indexOf(key);
            const current = STEP_ORDER.indexOf(step);
            return (
              <div
                key={key}
                className={`step${key === step ? ' step--active' : position < current ? ' step--done' : ''}`}
              >
                {STEP_LABELS[key]}
              </div>
            );
          })}
        </div>

        {step === 'buscar' && (
          <>
            <div className="field field--grow" style={{ marginBottom: 14 }}>
              <span>🔍</span>
              <input
                autoFocus
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder="Nombre del juego… (busca en SteamGridDB)"
              />
              {searching && <span className="spinner" />}
            </div>

            {searchError && <div className="note note--bad">{searchError}</div>}

            {results && results.length === 0 && !searching && !searchError && (
              <p className="muted">Sin resultados. Prueba con el título en inglés, que es como suele estar catalogado.</p>
            )}

            {results && results.length > 0 && (
              <div className="results">
                {results.map((result) => (
                  <SearchCard key={result.sgdbId} result={result} onPick={() => chooseGame(result)} />
                ))}
              </div>
            )}

            {!results && !searching && (
              <p className="muted">
                Escribe al menos dos letras. TrophyCase busca el juego en SteamGridDB y se trae sus carátulas
                automáticamente.
              </p>
            )}
          </>
        )}

        {step === 'consola' && (
          <>
            {loadingCandidate && (
              <div className="row" style={{ padding: 30, justifyContent: 'center' }}>
                <span className="spinner" /> <span className="muted">Buscando en qué consolas salió…</span>
              </div>
            )}

            {candidate && !loadingCandidate && (
              <>
                <div className="row" style={{ marginBottom: 14 }}>
                  {candidate.art.grid && (
                    <img
                      src={candidate.art.grid}
                      alt=""
                      style={{ width: 62, borderRadius: 10, boxShadow: 'var(--shadow-sm)' }}
                    />
                  )}
                  <div>
                    <strong style={{ fontSize: 18 }}>{candidate.game.name}</strong>
                    <div className="muted">
                      {candidate.game.releaseYear ? `Salió en ${candidate.game.releaseYear}` : 'Año de salida desconocido'}
                    </div>
                  </div>
                </div>

                <p className="muted" style={{ marginBottom: 10 }}>
                  <strong>¿En qué consola te lo has pasado?</strong> Es la que decide el subapartado dentro del año.
                </p>

                {candidate.platforms.candidates.length > 0 && (
                  <div className="platform-grid" style={{ marginBottom: 14 }}>
                    {candidate.platforms.candidates.map((entry) => {
                      const info = platformMap.get(entry.slug);
                      return (
                        <button
                          key={entry.slug}
                          type="button"
                          className="platform-card"
                          aria-pressed={platform === entry.slug}
                          onClick={() => setPlatform(entry.slug)}
                        >
                          <span className="platform-card__dot" style={{ background: info?.accent ?? '#888' }} />
                          <span>
                            {info?.name ?? entry.slug}
                            <br />
                            <span className="platform-card__sub">{describeSources(entry.sources)}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {candidate.platforms.notes.map((note) => (
                  <div className="note" key={note}>
                    {note}
                  </div>
                ))}

                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setShowAllPlatforms((v) => !v)}
                >
                  {showAllPlatforms ? 'Ocultar el resto' : 'No está en la lista — ver todas las consolas'}
                </button>

                {showAllPlatforms && (
                  <div style={{ marginTop: 12 }}>
                    {families.map((family) => {
                      const list = platforms.filter((p) => p.family === family && !candidateSlugs.has(p.slug));
                      if (list.length === 0) return null;
                      return (
                        <div key={family} style={{ marginBottom: 12 }}>
                          <div className="card__title">{family}</div>
                          <div className="chips">
                            {list.map((p) => (
                              <button
                                key={p.slug}
                                type="button"
                                className="chip"
                                aria-pressed={platform === p.slug}
                                onClick={() => setPlatform(p.slug)}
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
              </>
            )}
          </>
        )}

        {step === 'ficha' && candidate && (
          <>
            <div className="setting">
              <span className="setting__label">¿En qué punto estás?</span>
              <div className="chips" style={{ marginTop: 4 }}>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={status === 'beaten'}
                  onClick={() => setStatus('beaten')}
                >
                  🏆 Ya me lo pasé
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={status === 'playing'}
                  onClick={() => setStatus('playing')}
                >
                  🎮 Lo estoy jugando
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={status === 'pending'}
                  onClick={() => setStatus('pending')}
                >
                  📌 Lo tengo pendiente
                </button>
              </div>
            </div>

            {status === 'playing' ? (
              <p className="muted">
                Irá al apartado «Ahora jugando», arriba de la estantería. Cuando lo termines, un toque y te pregunto el
                año y la nota. Mientras tanto puedes engancharle los trofeos y ver cómo avanzan.
              </p>
            ) : status === 'pending' ? (
              <p className="muted">
                Irá a «Pendientes», que es un apartado aparte de la estantería. Cuando lo empieces, un toque y pasa a
                «Ahora jugando».
              </p>
            ) : (
              <>
                <div className="setting">
                  <label className="setting__label" htmlFor="wizard-year">
                    ¿En qué año te lo pasaste?
                  </label>
                  <input
                    id="wizard-year"
                    type="number"
                    min={1970}
                    max={2100}
                    value={year ?? ''}
                    disabled={year === null}
                    placeholder="Desconocido"
                    onChange={(event) => setYear(Number(event.target.value))}
                  />
                  <button
                    type="button"
                    className="chip"
                    style={{ marginTop: 8 }}
                    aria-pressed={year === null}
                    onClick={() => {
                      setYear(year === null ? new Date().getFullYear() : null);
                      if (year !== null) setBeatenAt('');
                    }}
                  >
                    No me acuerdo del año
                  </button>
                </div>

                <div className="setting">
                  <span className="setting__label">Nota</span>
                  <p className="setting__help">De 0 a 5 estrellas. Media estrella pulsando en la mitad izquierda.</p>
                  <StarInput value={rating} onChange={setRating} />
                </div>

                <div className="setting">
                  <label className="setting__label" htmlFor="wizard-review">
                    Tu opinión <span style={{ fontWeight: 400, color: 'var(--text-faint)' }}>(opcional)</span>
                  </label>
                  <textarea
                    id="wizard-review"
                    className="review"
                    value={review}
                    onChange={(event) => setReview(event.target.value)}
                    placeholder="Qué te pareció, lo que más te gustó, lo que menos…"
                  />
                </div>

                <div className="row row--wrap">
                  <div
                    className="setting"
                    style={{ flex: 1, minWidth: 180, marginBottom: 0, opacity: year === null ? 0.45 : 1 }}
                  >
                    <label className="setting__label" htmlFor="wizard-date">
                      Fecha exacta <span style={{ fontWeight: 400, color: 'var(--text-faint)' }}>(opcional)</span>
                    </label>
                    <input
                      id="wizard-date"
                      type="date"
                      value={beatenAt}
                      disabled={year === null}
                      onChange={(event) => {
                        setBeatenAt(event.target.value);
                        const parsed = Number(event.target.value.slice(0, 4));
                        if (parsed >= 1970 && parsed <= 2100) setYear(parsed);
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={favorite}
                    style={{ alignSelf: 'flex-end', padding: '9px 16px' }}
                    onClick={() => setFavorite((v) => !v)}
                  >
                    ★ Favorito
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {step === 'caratula' && candidate && (
          <>
            <p className="muted" style={{ marginBottom: 12 }}>
              Elige la carátula que se verá en la estantería. Todas vienen de SteamGridDB.
            </p>
            {grids === null && (
              <div className="row" style={{ padding: 24, justifyContent: 'center' }}>
                <span className="spinner" />
              </div>
            )}
            {grids && grids.length === 0 && (
              <div className="note note--warn">
                SteamGridDB no tiene carátulas verticales de este juego. Se guardará con el resto de imágenes que sí
                tenga.
              </div>
            )}
            {grids && grids.length > 0 && (
              <div className="results">
                {grids.slice(0, 30).map((image) => (
                  <button
                    key={image.url}
                    type="button"
                    className="result"
                    onClick={() => setChosenGrid(image.url)}
                    style={chosenGrid === image.url ? { boxShadow: 'var(--halo)', borderColor: 'var(--accent)' } : undefined}
                  >
                    <div className="result__art">
                      <img src={image.thumb} alt="" loading="lazy" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <footer className="sheet__head" style={{ borderTop: '1px solid var(--chrome-border)', borderBottom: 'none' }}>
        {step !== 'buscar' && (
          <button
            type="button"
            className="btn"
            onClick={() => setStep(STEP_ORDER[Math.max(0, STEP_ORDER.indexOf(step) - 1)])}
          >
            ← Atrás
          </button>
        )}
        <div className="spacer" />
        {step === 'caratula' ? (
          <button type="button" className="btn btn--primary" onClick={save} disabled={saving || !platform}>
            {saving ? <span className="spinner" /> : '🏆'} Guardar en la estantería
          </button>
        ) : (
          step !== 'buscar' && (
            <button
              type="button"
              className="btn btn--primary"
              disabled={!canContinue || loadingCandidate}
              onClick={() => {
                const next = STEP_ORDER[STEP_ORDER.indexOf(step) + 1];
                if (next === 'caratula') void loadGrids();
                setStep(next);
              }}
            >
              Siguiente →
            </button>
          )
        )}
      </footer>
    </Sheet>
  );
}

function SearchCard({ result, onPick }: { result: SearchResult; onPick: () => void }) {
  return (
    <button type="button" className="result" onClick={onPick} title={result.name}>
      <div className="result__art">
        {result.thumb ? (
          <img src={result.thumb} alt="" loading="lazy" />
        ) : (
          <span style={{ fontSize: 26, opacity: 0.35 }}>🎮</span>
        )}
      </div>
      <div className="result__name">
        {result.name}
        {result.releaseYear && <div className="result__year">{result.releaseYear}</div>}
      </div>
    </button>
  );
}
