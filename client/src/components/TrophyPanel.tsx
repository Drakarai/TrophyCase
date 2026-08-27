import { useMemo, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { formatShortDate, SOURCE_LABEL } from '../lib/format';
import type { GameDetail, ProviderStatus, RaMatch, Trophy } from '../lib/types';
import type { Notify } from './Toasts';

interface Props {
  game: GameDetail;
  providers: ProviderStatus;
  onChange: (game: GameDetail) => void;
  notify: Notify;
}

type Filter = 'todos' | 'conseguidos' | 'pendientes';

/** La lista de trofeos: importar, marcar y contar. */
export function TrophyPanel({ game, providers, onChange, notify }: Props) {
  const [filter, setFilter] = useState<Filter>('todos');
  const [busy, setBusy] = useState<string | null>(null);
  const [linking, setLinking] = useState<'steam' | 'retroachievements' | null>(null);
  const [manualName, setManualName] = useState('');

  const trophies = game.trophies ?? [];
  const stats = game.trophyStats;
  const complete = stats.total > 0 && stats.unlocked === stats.total;

  const visible = useMemo(() => {
    const list = [...trophies].sort((a, b) => a.order - b.order);
    if (filter === 'conseguidos') return list.filter((t) => t.unlocked);
    if (filter === 'pendientes') return list.filter((t) => !t.unlocked);
    return list;
  }, [trophies, filter]);

  async function run<T>(key: string, job: () => Promise<T>, done?: (result: T) => void) {
    setBusy(key);
    try {
      done?.(await job());
    } catch (err) {
      notify((err as ApiError).message, 'bad');
    } finally {
      setBusy(null);
    }
  }

  const toggle = (trophy: Trophy) =>
    run(`t-${trophy.id}`, () => api.setTrophy(game.id, trophy.id, { unlocked: !trophy.unlocked }), onChange);

  const importFrom = (source: 'steam' | 'retroachievements', ids: { appId?: number; gameId?: number }) =>
    run(
      `import-${source}`,
      () => api.importTrophies(game.id, { source, ...ids }),
      (result) => {
        onChange(result.game);
        setLinking(null);
        if (result.warning) notify(result.warning, 'bad');
        else notify(`Importados ${result.imported} logros de ${SOURCE_LABEL[source]}.`, 'good');
      },
    );

  return (
    <div className="card">
      <div className="trophy-head">
        <div className="trophy-head__score">
          {stats.unlocked}
          <small>/{stats.total || '—'}</small>
        </div>
        <div style={{ flex: 1 }}>
          <div className="progress">
            <div
              className={`progress__fill${complete ? ' progress__fill--done' : ''}`}
              style={{ width: `${stats.percent}%` }}
            />
          </div>
          <div className="muted" style={{ marginTop: 4 }}>
            {stats.total === 0
              ? 'Sin trofeos todavía'
              : `${stats.percent}% completado${stats.totalPoints ? ` · ${stats.points}/${stats.totalPoints} puntos` : ''}`}
          </div>
        </div>
        {complete && <span className="pill pill--gold">¡Platino!</span>}
      </div>

      {/* --- traer trofeos --- */}
      <div className="row row--wrap" style={{ marginBottom: 12 }}>
        {game.sources.steamAppId ? (
          <button
            type="button"
            className="btn btn--sm"
            disabled={busy !== null || !providers.steam}
            onClick={() => importFrom('steam', { appId: game.sources.steamAppId! })}
            title={providers.steam ? '' : 'Configura la clave de la Steam Web API en Ajustes'}
          >
            {busy === 'import-steam' ? <span className="spinner" /> : '🎯'} Logros de Steam
          </button>
        ) : (
          <button type="button" className="btn btn--sm" onClick={() => setLinking('steam')} disabled={!providers.steam}>
            🎯 Enlazar con Steam
          </button>
        )}

        {game.sources.retroAchievementsId ? (
          <button
            type="button"
            className="btn btn--sm"
            disabled={busy !== null || !providers.retroachievements}
            onClick={() => importFrom('retroachievements', { gameId: game.sources.retroAchievementsId! })}
          >
            {busy === 'import-retroachievements' ? <span className="spinner" /> : '👾'} Logros de RetroAchievements
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => setLinking('retroachievements')}
            disabled={!providers.retroachievements}
          >
            👾 Enlazar con RetroAchievements
          </button>
        )}

        {stats.total > 0 && (providers.steamProgress || providers.retroachievements) && (
          <button
            type="button"
            className="btn btn--sm"
            disabled={busy !== null}
            onClick={() =>
              run(
                'sync',
                () => api.syncTrophies(game.id),
                (result) => {
                  onChange(result.game);
                  notify(
                    result.changed > 0
                      ? `${result.changed} trofeo(s) nuevos marcados.`
                      : 'Ya estabas al día: nada nuevo.',
                    'good',
                  );
                },
              )
            }
          >
            {busy === 'sync' ? <span className="spinner" /> : '🔄'} Sincronizar progreso
          </button>
        )}
      </div>

      {!providers.steam && !providers.retroachievements && (
        <div className="note">
          Para traer logros automáticamente hace falta configurar Steam o RetroAchievements en Ajustes. Mientras tanto,
          puedes añadir trofeos a mano aquí abajo.
        </div>
      )}

      {linking && (
        <LinkPicker
          kind={linking}
          title={game.title}
          platform={game.platform}
          onCancel={() => setLinking(null)}
          onPick={(ids) => importFrom(linking, ids)}
          notify={notify}
        />
      )}

      {/* --- lista --- */}
      {stats.total > 0 && (
        <>
          <div className="row row--wrap" style={{ marginBottom: 10 }}>
            <div className="chips">
              {(['todos', 'conseguidos', 'pendientes'] as Filter[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  className="chip"
                  aria-pressed={filter === option}
                  onClick={() => setFilter(option)}
                >
                  {option[0].toUpperCase() + option.slice(1)}
                </button>
              ))}
            </div>
            <div className="spacer" />
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={busy !== null}
              onClick={() => run('all', () => api.markAllTrophies(game.id, !complete), onChange)}
            >
              {complete ? 'Desmarcar todos' : 'Marcar todos'}
            </button>
          </div>

          <div className="trophies">
            {visible.map((trophy) => (
              <button
                key={trophy.id}
                type="button"
                className={`trophy ${trophy.unlocked ? 'trophy--unlocked' : 'trophy--locked'}`}
                onClick={() => toggle(trophy)}
              >
                <span className="trophy__check">✓</span>
                {(trophy.unlocked ? trophy.icon : trophy.iconLocked ?? trophy.icon) ? (
                  <img
                    className="trophy__icon"
                    src={(trophy.unlocked ? trophy.icon : trophy.iconLocked ?? trophy.icon) as string}
                    alt=""
                    loading="lazy"
                  />
                ) : (
                  <span className="trophy__icon" style={{ display: 'grid', placeItems: 'center' }}>
                    🏅
                  </span>
                )}
                <span className="trophy__text">
                  <span className="trophy__name">{trophy.name}</span>
                  <span className="trophy__desc">
                    {trophy.description || (trophy.hidden ? 'Logro oculto' : '')}
                  </span>
                </span>
                <span className="trophy__side">
                  {trophy.points ? <div>{trophy.points} pts</div> : null}
                  {trophy.rarity !== null ? <div>{trophy.rarity.toFixed(1)}%</div> : null}
                  {trophy.unlockedAt ? <div>{formatShortDate(trophy.unlockedAt)}</div> : null}
                  {trophy.source === 'manual' && (
                    <span
                      role="button"
                      tabIndex={0}
                      className="btn btn--ghost btn--sm"
                      onClick={(event) => {
                        event.stopPropagation();
                        void run('del', () => api.deleteTrophy(game.id, trophy.id), onChange);
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter') return;
                        event.stopPropagation();
                        void run('del', () => api.deleteTrophy(game.id, trophy.id), onChange);
                      }}
                    >
                      ✕
                    </span>
                  )}
                </span>
              </button>
            ))}
            {visible.length === 0 && <p className="muted">Nada que enseñar con ese filtro.</p>}
          </div>
        </>
      )}

      {/* --- trofeo a mano --- */}
      <form
        className="row"
        style={{ marginTop: 12 }}
        onSubmit={(event) => {
          event.preventDefault();
          const name = manualName.trim();
          if (!name) return;
          void run('manual', () => api.addTrophy(game.id, { name }), (updated) => {
            onChange(updated);
            setManualName('');
          });
        }}
      >
        <div className="field field--grow">
          <span>➕</span>
          <input
            value={manualName}
            onChange={(event) => setManualName(event.target.value)}
            placeholder="Trofeo a mano (p. ej. «Todas las estrellas»)"
          />
        </div>
        <button type="submit" className="btn btn--sm" disabled={!manualName.trim() || busy !== null}>
          Añadir
        </button>
      </form>

      {stats.total > 0 && (
        <div className="row row--end" style={{ marginTop: 10 }}>
          <button
            type="button"
            className="btn btn--danger btn--sm"
            onClick={() => {
              if (!confirm('¿Borrar todos los trofeos de este juego?')) return;
              void run('clear', () => api.clearTrophies(game.id), onChange);
            }}
          >
            Vaciar trofeos
          </button>
        </div>
      )}
    </div>
  );
}

/** Buscador para enganchar un juego a Steam o a RetroAchievements a mano. */
function LinkPicker({
  kind,
  title,
  platform,
  onPick,
  onCancel,
  notify,
}: {
  kind: 'steam' | 'retroachievements';
  title: string;
  platform: string;
  onPick: (ids: { appId?: number; gameId?: number }) => void;
  onCancel: () => void;
  notify: Notify;
}) {
  const [term, setTerm] = useState(title);
  const [loading, setLoading] = useState(false);
  const [steamHits, setSteamHits] = useState<Array<{ appId: number; name: string; image: string | null }>>([]);
  const [raHits, setRaHits] = useState<RaMatch[]>([]);
  // Buscar sólo en la consola del juego es lo que hace que esto sea rápido:
  // RetroAchievements no tiene buscador global, va consola por consola.
  const [onlyThisConsole, setOnlyThisConsole] = useState(true);

  async function search() {
    setLoading(true);
    try {
      if (kind === 'steam') setSteamHits(await api.searchSteam(term));
      else setRaHits(await api.searchRetroAchievements(term, onlyThisConsole ? platform : undefined));
    } catch (err) {
      notify((err as ApiError).message, 'bad');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card" style={{ marginBottom: 12, background: 'var(--panel-sunken)' }}>
      <div className="card__title">
        Buscar en {kind === 'steam' ? 'Steam' : 'RetroAchievements'}
      </div>
      {kind === 'retroachievements' && (
        <>
          <p className="muted" style={{ marginBottom: 8 }}>
            La primera búsqueda de cada consola tarda unos segundos: se descarga su catálogo y se guarda en caché.
          </p>
          <button
            type="button"
            className="chip"
            aria-pressed={onlyThisConsole}
            style={{ marginBottom: 10 }}
            onClick={() => setOnlyThisConsole((v) => !v)}
          >
            Buscar sólo en esta consola
          </button>
        </>
      )}
      <div className="row" style={{ marginBottom: 10 }}>
        <div className="field field--grow">
          <input
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && void search()}
            placeholder="Título del juego"
          />
        </div>
        <button type="button" className="btn btn--sm" onClick={() => void search()} disabled={loading}>
          {loading ? <span className="spinner" /> : 'Buscar'}
        </button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>
          Cancelar
        </button>
      </div>

      <div className="trophies" style={{ maxHeight: 240 }}>
        {kind === 'steam' &&
          steamHits.map((hit) => (
            <button key={hit.appId} type="button" className="trophy" onClick={() => onPick({ appId: hit.appId })}>
              {hit.image && <img className="trophy__icon" src={hit.image} alt="" style={{ width: 84, height: 39 }} />}
              <span className="trophy__text">
                <span className="trophy__name">{hit.name}</span>
                <span className="trophy__desc">appid {hit.appId}</span>
              </span>
            </button>
          ))}
        {kind === 'retroachievements' &&
          raHits.map((hit) => (
            <button key={hit.id} type="button" className="trophy" onClick={() => onPick({ gameId: hit.id })}>
              {hit.icon && <img className="trophy__icon" src={hit.icon} alt="" />}
              <span className="trophy__text">
                <span className="trophy__name">{hit.title}</span>
                <span className="trophy__desc">
                  {hit.consoleName} · {hit.achievements} logros
                </span>
              </span>
            </button>
          ))}
      </div>
    </div>
  );
}
