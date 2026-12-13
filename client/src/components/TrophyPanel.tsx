import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Gamepad2,
  Joystick,
  Medal,
  Monitor,
  Plus,
  RefreshCw,
  Trash2,
  Trophy as TrophyIcon,
  X,
  type LucideIcon,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { esPlatino, formatShortDate, SOURCE_LABEL } from '../lib/format';
import type { GameDetail, ProviderStatus, PsnMatch, RaMatch, Trophy, TrophyTier, Version } from '../lib/types';
import type { Notify } from './Toasts';
import { img } from '../lib/imagen';

interface Props {
  game: GameDetail;
  /** La versión que se está mirando: sus trofeos y su enlace. */
  version: Version;
  providers: ProviderStatus;
  onChange: (game: GameDetail) => void;
  notify: Notify;
}

type Filter = 'todos' | 'conseguidos' | 'pendientes';
/** Los servicios de los que se pueden traer trofeos enganchando el juego. */
type Origen = 'steam' | 'retroachievements' | 'playstation';

/** El rango de un trofeo de PlayStation, con su medalla. */
/** El color de cada rango, en una medalla pequeña junto a su nombre. */
const COLOR_TIER: Record<TrophyTier, string> = {
  bronze: '#c47c3e',
  silver: '#9aa6b2',
  gold: '#d4a017',
  platinum: '#7fa7c9',
};
const NOMBRE_TIER: Record<TrophyTier, string> = {
  bronze: 'Bronce',
  silver: 'Plata',
  gold: 'Oro',
  platinum: 'Platino',
};

/** La lista de trofeos de UNA versión del juego: importar, marcar y contar. */
export function TrophyPanel({ game, version, providers, onChange, notify }: Props) {
  const [filter, setFilter] = useState<Filter>('todos');
  const [busy, setBusy] = useState<string | null>(null);
  const [linking, setLinking] = useState<Origen | null>(null);
  const [manualName, setManualName] = useState('');
  const [otrosServicios, setOtrosServicios] = useState(false);

  const plataforma = version.platform;
  const trophies = useMemo(
    () => (game.trophies ?? []).filter((t) => t.platform === plataforma),
    [game.trophies, plataforma],
  );
  const stats = version.trophyStats;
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

  /** Con qué está enlazada esta versión en cada servicio, si lo está. */
  const enlazadoCon = (origen: Origen) => {
    if (origen === 'steam') return version.steamAppId === null ? null : { appId: version.steamAppId };
    if (origen === 'retroachievements') {
      return version.retroAchievementsId === null ? null : { gameId: version.retroAchievementsId };
    }
    return version.psnNpCommunicationId === null
      ? null
      : {
          npCommunicationId: version.psnNpCommunicationId,
          npServiceName: version.psnServiceName ?? ('trophy' as const),
        };
  };

  const disponible = (origen: Origen) =>
    origen === 'steam' ? providers.steam : origen === 'playstation' ? providers.playstation : providers.retroachievements;

  // El servicio que le toca a esta plataforma va primero y destacado; los
  // otros dos se piden aparte.
  const recomendado = version.trophySource;
  const otros = (Object.keys(SERVICIOS) as Origen[]).filter((o) => o !== recomendado);

  const importFrom = (
    source: Origen,
    ids: { appId?: number; gameId?: number; npCommunicationId?: string; npServiceName?: 'trophy' | 'trophy2' },
  ) =>
    run(
      `import-${source}`,
      () => api.importTrophies(game.id, { source, platform: plataforma, ...ids }),
      (result) => {
        onChange(result.game);
        setLinking(null);
        if (result.warning) notify(result.warning, 'bad');
        else notify(`Importados ${result.imported} ${COSA[source]} de ${SOURCE_LABEL[source]}.`, 'good');
      },
    );

  return (
    <section className="card">
      <h3 className="card__title">
        <TrophyIcon aria-hidden /> Trofeos
      </h3>

      {/* Sin trofeos no se enseña un «0/—» con su barra vacía: se dice. */}
      {stats.total === 0 ? (
        <div className="trofeos-vacios">
          <span className="trofeos-vacios__icono">
            <TrophyIcon aria-hidden />
          </span>
          <span>
            Todavía no hay trofeos de la versión de {version.platformName}. Tráelos de{' '}
            {SERVICIOS[recomendado].nombre} o apúntalos a mano.
          </span>
        </div>
      ) : (
        <div className="trophy-head">
          <div className="trophy-head__score">
            {stats.unlocked}
            <small>/{stats.total}</small>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="progress">
              <div
                className={`progress__fill${complete ? ' progress__fill--done' : ''}`}
                style={{ width: `${stats.percent}%` }}
              />
            </div>
            <div className="muted" style={{ marginTop: 6 }}>
              {stats.percent} % completado
              {stats.totalPoints ? ` · ${stats.points}/${stats.totalPoints} puntos` : ''}
            </div>
          </div>
          {esPlatino(stats, version.trophySource) ? (
            <span className="pill pill--gold">
              <TrophyIcon aria-hidden /> Platino
            </span>
          ) : (
            complete && (
              <span className="pill pill--gold">
                <Award aria-hidden /> Completado
              </span>
            )
          )}
        </div>
      )}

      {/* --- traer trofeos --- */}
      <div className="row row--wrap" style={{ marginBottom: 12 }}>
        {[recomendado, ...(otrosServicios ? otros : otros.filter((o) => enlazadoCon(o)))].map((origen) => {
          const ficha = SERVICIOS[origen];
          const enlace = enlazadoCon(origen);
          const listo = disponible(origen);
          const destacar = origen === recomendado && stats.total === 0;
          return enlace !== null ? (
            <button
              key={origen}
              type="button"
              className={`btn btn--sm${destacar ? ' btn--primary' : ''}`}
              disabled={busy !== null || !listo}
              onClick={() => importFrom(origen, enlace)}
              title={listo ? '' : ficha.falta}
            >
              {busy === `import-${origen}` ? <span className="spinner" /> : <ficha.Icono aria-hidden />} {ficha.verbo} de{' '}
              {ficha.nombre}
            </button>
          ) : (
            <button
              key={origen}
              type="button"
              className={`btn btn--sm${destacar ? ' btn--primary' : ''}`}
              onClick={() => setLinking(origen)}
              disabled={!listo}
              title={listo ? '' : ficha.falta}
            >
              <ficha.Icono aria-hidden /> Enlazar con {ficha.nombre}
            </button>
          );
        })}

        {/* Cada plataforma tiene su servicio: PSN para PlayStation, Steam para
            el ordenador y RetroAchievements para lo demás. Los otros dos
            siguen a un toque por si el juego está donde no toca. */}
        {!otrosServicios && otros.some((o) => !enlazadoCon(o)) && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setOtrosServicios(true)}>
            Otros servicios…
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
            {busy === 'sync' ? <span className="spinner" /> : <RefreshCw aria-hidden />} Sincronizar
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
          platform={plataforma}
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
              onClick={() => run('all', () => api.markAllTrophies(game.id, !complete, plataforma), onChange)}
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
                <span className="trophy__check">
                  <Check aria-hidden style={{ width: 13, height: 13, strokeWidth: 3 }} />
                </span>
                {(trophy.unlocked ? trophy.icon : trophy.iconLocked ?? trophy.icon) ? (
                  <img
                    className="trophy__icon"
                    src={img((trophy.unlocked ? trophy.icon : trophy.iconLocked ?? trophy.icon) as string)}
                    alt=""
                    loading="lazy"
                  />
                ) : (
                  <span className="trophy__icon" style={{ display: 'grid', placeItems: 'center', color: 'var(--text-faint)' }}>
                    <Award aria-hidden style={{ width: 20, height: 20 }} />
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
                    <div title={NOMBRE_TIER[trophy.tier]} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Medal aria-hidden style={{ width: 13, height: 13, color: COLOR_TIER[trophy.tier] }} />
                      {NOMBRE_TIER[trophy.tier]}
                    </div>
                  ) : null}
                  {trophy.points ? <div>{trophy.points} pts</div> : null}
                  {trophy.rarity !== null ? <div>{trophy.rarity.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %</div> : null}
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
                      aria-label="Borrar este trofeo"
                    >
                      <X aria-hidden />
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
          void run('manual', () => api.addTrophy(game.id, { name, platform: plataforma }), (updated) => {
            onChange(updated);
            setManualName('');
          });
        }}
      >
        <div className="field field--grow">
          <Plus aria-hidden />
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
              if (!confirm(`¿Borrar los trofeos de la versión de ${version.platformName}?`)) return;
              void run('clear', () => api.clearTrophies(game.id, plataforma), onChange);
            }}
          >
            <Trash2 aria-hidden /> Vaciar trofeos
          </button>
        </div>
      )}
    </section>
  );
}

/** Sony los llama trofeos; Steam y RetroAchievements, logros. */
const COSA: Record<Origen, string> = {
  steam: 'logros',
  retroachievements: 'logros',
  playstation: 'trofeos',
};

const SERVICIOS: Record<Origen, { Icono: LucideIcon; nombre: string; verbo: string; falta: string }> = {
  playstation: {
    Icono: Gamepad2,
    nombre: 'PlayStation',
    verbo: 'Trofeos',
    falta: 'Pega tu NPSSO de PlayStation en Ajustes',
  },
  steam: {
    Icono: Monitor,
    nombre: 'Steam',
    verbo: 'Logros',
    falta: 'Configura la clave de la Steam Web API en Ajustes',
  },
  retroachievements: {
    Icono: Joystick,
    nombre: 'RetroAchievements',
    verbo: 'Logros',
    falta: 'Configura tu usuario y tu Web API Key de RetroAchievements en Ajustes',
  },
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
              {hit.image && <img className="trophy__icon" src={img(hit.image)} alt="" style={{ width: 84, height: 39 }} />}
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
              {hit.icon && <img className="trophy__icon" src={img(hit.icon)} alt="" />}
              <span className="trophy__text">
                <span className="trophy__name">{hit.title}</span>
                <span className="trophy__desc">
                  {hit.platform} · {hit.earned.total}/{hit.defined.total} trofeos ({hit.progress} %)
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
              {hit.icon && <img className="trophy__icon" src={img(hit.icon)} alt="" />}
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
