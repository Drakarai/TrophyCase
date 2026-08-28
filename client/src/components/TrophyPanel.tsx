import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { formatShortDate, SOURCE_LABEL } from '../lib/format';
import type { GameDetail, ProviderStatus, PsnMatch, RaMatch, Trophy, TrophyTier } from '../lib/types';
import type { Notify } from './Toasts';

interface Props {
  game: GameDetail;
  providers: ProviderStatus;
  onChange: (game: GameDetail) => void;
  notify: Notify;
}

type Filter = 'todos' | 'conseguidos' | 'pendientes';
/** Los servicios de los que se pueden traer trofeos enganchando el juego. */
type Origen = 'steam' | 'retroachievements' | 'playstation';

/** El rango de un trofeo de PlayStation, con su medalla. */
const MEDALLA: Record<TrophyTier, string> = {
  bronze: '🥉',
  silver: '🥈',
  gold: '🥇',
  platinum: '🏆',
};
const NOMBRE_TIER: Record<TrophyTier, string> = {
  bronze: 'Bronce',
  silver: 'Plata',
  gold: 'Oro',
  platinum: 'Platino',
};

/** La lista de trofeos: importar, marcar y contar. */
export function TrophyPanel({ game, providers, onChange, notify }: Props) {
  const [filter, setFilter] = useState<Filter>('todos');
  const [busy, setBusy] = useState<string | null>(null);
  const [linking, setLinking] = useState<Origen | null>(null);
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

  const importFrom = (
    source: Origen,
    ids: { appId?: number; gameId?: number; npCommunicationId?: string; npServiceName?: 'trophy' | 'trophy2' },
  ) =>
    run(
      `import-${source}`,
      () => api.importTrophies(game.id, { source, ...ids }),
      (result) => {
        onChange(result.game);
        setLinking(null);
        if (result.warning) notify(result.warning, 'bad');
        else notify(`Importados ${result.imported} ${COSA[source]} de ${SOURCE_LABEL[source]}.`, 'good');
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

        {game.sources.psnNpCommunicationId ? (
          <button
            type="button"
            className="btn btn--sm"
            disabled={busy !== null || !providers.playstation}
            onClick={() =>
              importFrom('playstation', {
                npCommunicationId: game.sources.psnNpCommunicationId!,
                npServiceName: game.sources.psnServiceName ?? 'trophy',
              })
            }
          >
            {busy === 'import-playstation' ? <span className="spinner" /> : '🎮'} Trofeos de PlayStation
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => setLinking('playstation')}
            disabled={!providers.playstation}
            title={providers.playstation ? '' : 'Pega tu NPSSO de PlayStation en Ajustes'}
          >
            🎮 Enlazar con PlayStation
          </button>
        )}

        {stats.total > 0 && (providers.steamProgress || providers.retroachievements || providers.playstation) && (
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

      {!providers.steam && !providers.retroachievements && !providers.playstation && (
        <div className="note">
          Para traer logros automáticamente hace falta configurar Steam, RetroAchievements o PlayStation en Ajustes.
          Mientras tanto, puedes añadir trofeos a mano aquí abajo.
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
                    {trophy.description ||
                      (trophy.hidden ? (trophy.source === 'playstation' ? 'Trofeo oculto' : 'Logro oculto') : '')}
                  </span>
                </span>
                <span className="trophy__side">
                  {trophy.tier ? (
                    <div title={NOMBRE_TIER[trophy.tier]}>
                      {MEDALLA[trophy.tier]} {NOMBRE_TIER[trophy.tier]}
                    </div>
                  ) : null}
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

/** Sony los llama trofeos; Steam y RetroAchievements, logros. */
const COSA: Record<Origen, string> = {
  steam: 'logros',
  retroachievements: 'logros',
  playstation: 'trofeos',
};

const TITULO_ORIGEN: Record<Origen, string> = {
  steam: 'Buscar en Steam',
  retroachievements: 'Buscar en RetroAchievements',
  playstation: 'Elegir de tus juegos de PlayStation',
};

/** Buscador para enganchar un juego a Steam, RetroAchievements o PlayStation. */
function LinkPicker({
  kind,
  title,
  platform,
  onPick,
  onCancel,
  notify,
}: {
  kind: Origen;
  title: string;
  platform: string;
  onPick: (ids: {
    appId?: number;
    gameId?: number;
    npCommunicationId?: string;
    npServiceName?: 'trophy' | 'trophy2';
  }) => void;
  onCancel: () => void;
  notify: Notify;
}) {
  const [term, setTerm] = useState(title);
  const [loading, setLoading] = useState(false);
  const [steamHits, setSteamHits] = useState<Array<{ appId: number; name: string; image: string | null }>>([]);
  const [raHits, setRaHits] = useState<RaMatch[]>([]);
  const [psnHits, setPsnHits] = useState<PsnMatch[]>([]);
  // Buscar sólo en la consola del juego es lo que hace que esto sea rápido:
  // RetroAchievements no tiene buscador global, va consola por consola.
  const [onlyThisConsole, setOnlyThisConsole] = useState(true);

  const search = useCallback(
    async (texto: string) => {
      setLoading(true);
      try {
        if (kind === 'steam') setSteamHits(await api.searchSteam(texto));
        else if (kind === 'playstation') setPsnHits(await api.searchPlaystation(texto));
        else setRaHits(await api.searchRetroAchievements(texto, onlyThisConsole ? platform : undefined));
      } catch (err) {
        notify((err as ApiError).message, 'bad');
      } finally {
        setLoading(false);
      }
    },
    [kind, onlyThisConsole, platform, notify],
  );

  // En PlayStation la lista es la tuya, no un catálogo: se puede enseñar entera
  // nada más abrir, y casi siempre el juego ya está ahí sin escribir nada.
  useEffect(() => {
    if (kind === 'playstation') void search(title);
    // Sólo al abrir: después manda lo que escribas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  return (
    <div className="card" style={{ marginBottom: 12, background: 'var(--panel-sunken)' }}>
      <div className="card__title">{TITULO_ORIGEN[kind]}</div>
      {kind === 'playstation' && (
        <p className="muted" style={{ marginBottom: 8 }}>
          Salen tus juegos de PSN ordenados por lo último que jugaste. Si no aparece uno, es que no tienes ningún
          trofeo suyo todavía.
        </p>
      )}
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
            onKeyDown={(event) => event.key === 'Enter' && void search(term)}
            placeholder={kind === 'playstation' ? 'Filtrar tus juegos' : 'Título del juego'}
          />
        </div>
        <button type="button" className="btn btn--sm" onClick={() => void search(term)} disabled={loading}>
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
        {kind === 'playstation' &&
          psnHits.map((hit) => (
            <button
              key={`${hit.npCommunicationId}-${hit.npServiceName}`}
              type="button"
              className="trophy"
              onClick={() =>
                onPick({ npCommunicationId: hit.npCommunicationId, npServiceName: hit.npServiceName })
              }
            >
              {hit.icon && <img className="trophy__icon" src={hit.icon} alt="" />}
              <span className="trophy__text">
                <span className="trophy__name">{hit.title}</span>
                <span className="trophy__desc">
                  {hit.platform} · {hit.earned.total}/{hit.defined.total} trofeos ({hit.progress}%)
                  {hit.defined.platinum > 0 && (hit.earned.platinum > 0 ? ' · platino ✓' : ' · con platino')}
                </span>
              </span>
            </button>
          ))}
        {kind === 'playstation' && !loading && psnHits.length === 0 && (
          <p className="muted">Nada por aquí. Prueba a borrar el filtro para ver todos tus juegos.</p>
        )}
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
