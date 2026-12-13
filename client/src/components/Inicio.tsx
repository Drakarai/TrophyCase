import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowRight, ChartColumn, Clock, Gamepad2, Medal, Target, Trophy } from 'lucide-react';
import { api } from '../lib/api';
import { formatHoras, haceCuanto, logrosDe, minutosDe, NOMBRE_LOGRO, versionDe } from '../lib/format';
import type { Game, Objetivo, Platform, TrofeoReciente } from '../lib/types';
import { img } from '../lib/imagen';

const COLOR_TIER: Record<string, string> = { bronze: '#c47c3e', silver: '#9aa6b2', gold: '#d4a017', platinum: '#7fa7c9' };

/**
 * El inicio: lo que estás jugando, cómo vas este año, lo último que has
 * conseguido y lo que tienes más a mano. Todo lo demás está a un toque.
 */
export function Inicio({
  games,
  platforms,
  objetivo,
  onOpen,
  onVer,
}: {
  games: Game[];
  platforms: Map<string, Platform>;
  /** La tarjeta del objetivo del año, que ya pinta la estantería. */
  objetivo: ReactNode;
  onOpen: (game: Game) => void;
  onVer: (destino: 'estanteria' | 'vitrina' | 'caza' | 'stats') => void;
}) {
  const [recientes, setRecientes] = useState<TrofeoReciente[] | null>(null);
  const [cerca, setCerca] = useState<Objetivo[] | null>(null);

  // Se vuelven a pedir cuando cambia la biblioteca (al sincronizar, sobre todo).
  const huella = useMemo(() => games.map((g) => `${g.id}:${g.trophyStats.unlocked}`).join(','), [games]);
  useEffect(() => {
    let vigente = true;
    api
      .recentTrophies(6)
      .then((r) => vigente && setRecientes(r))
      .catch(() => vigente && setRecientes([]));
    api
      .pendingTrophies(5)
      .then((r) => vigente && setCerca(r.slice(0, 3)))
      .catch(() => vigente && setCerca([]));
    return () => {
      vigente = false;
    };
  }, [huella]);

  const anio = new Date().getFullYear();
  const jugando = games.filter((g) => g.status === 'playing' || g.replayingOn);
  const pasados = games.filter((g) => g.status === 'beaten');
  // Cada vez que te lo pasaste cuenta, como en la estantería y en el objetivo:
  // con dos cuentas distintas en la misma pantalla no cuadraba nada.
  const esteAnio = pasados.reduce(
    (cuenta, g) => cuenta + (g.year === anio ? 1 : 0) + g.replays.filter((r) => r.year === anio).length,
    0,
  );
  const logros = useMemo(() => logrosDe(games), [games]);
  const platinos = logros.filter((l) => l.tipo === 'platino').length;
  const minutos = games.reduce((suma, g) => suma + minutosDe(g), 0);
  const trofeos = games.reduce((suma, g) => suma + g.trophyStats.unlocked, 0);

  // Lo último que te has pasado: por fecha exacta si la hay, si no por año.
  const ultimos = [...pasados]
    .filter((g) => g.year !== null)
    .sort(
      (a, b) =>
        (b.year ?? 0) - (a.year ?? 0) ||
        String(b.beatenAt ?? '').localeCompare(String(a.beatenAt ?? '')) ||
        b.createdAt.localeCompare(a.createdAt),
    )
    .slice(0, 6);

  return (
    <div className="inicio">
      <div className="inicio__cifras">
        <Cifra valor={esteAnio} texto={`Pasados en ${anio}`} icono={<Gamepad2 aria-hidden />} onClick={() => onVer('estanteria')} />
        <Cifra valor={platinos} texto="Platinos" icono={<Trophy aria-hidden />} onClick={() => onVer('vitrina')} />
        <Cifra valor={trofeos.toLocaleString('es-ES')} texto="Trofeos" icono={<Medal aria-hidden />} onClick={() => onVer('stats')} />
        <Cifra
          valor={minutos > 0 ? formatHoras(minutos) : '—'}
          texto="Jugadas"
          icono={<Clock aria-hidden />}
          onClick={() => onVer('stats')}
        />
      </div>

      {objetivo}

      {jugando.length > 0 && (
        <section className="inicio__bloque">
          <Cabecera titulo="Ahora jugando" />
          <div className="jugando">
            {jugando.map((game) => {
              const plataforma = game.replayingOn ?? game.platform;
              const version = versionDe(game, plataforma);
              const stats = version?.trophyStats ?? game.trophyStats;
              const info = platforms.get(plataforma);
              return (
                <button key={game.id} type="button" className="jugando__tarjeta" onClick={() => onOpen(game)}>
                  <div className="jugando__fondo">
                    {(game.art.hero || game.art.grid) && <img src={img(game.art.hero ?? game.art.grid ?? '')} alt="" loading="lazy" />}
                  </div>
                  <div className="jugando__cuerpo">
                    {game.art.grid && <img className="jugando__cara" src={img(game.art.gridThumb ?? game.art.grid)} alt="" />}
                    <div className="jugando__texto">
                      <span className="jugando__titulo">{game.title}</span>
                      <span className="jugando__pie">
                        <span className="chip__dot" style={{ background: info?.accent ?? '#888' }} />
                        {info?.name ?? plataforma}
                        {game.replayingOn && ' · rejugando'}
                        {version?.minutos ? ` · ${formatHoras(version.minutos)}` : ''}
                      </span>
                      {stats.total > 0 && (
                        <div className="jugando__progreso">
                          <div className="progress">
                            <div className="progress__fill" style={{ width: `${stats.percent}%` }} />
                          </div>
                          <span>
                            {stats.unlocked}/{stats.total}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="inicio__columnas">
        <section className="inicio__bloque">
          <Cabecera titulo="Últimos trofeos" />
          <div className="card lista-simple">
            {recientes === null && <span className="spinner" />}
            {recientes?.length === 0 && (
              <p className="muted">Cuando enlaces los trofeos de un juego y consigas alguno, aparecerá aquí.</p>
            )}
            {recientes?.map((r) => {
              const juego = games.find((g) => g.id === r.gameId);
              return (
                <button
                  key={r.trophy.id}
                  type="button"
                  className="lista-simple__fila"
                  onClick={() => juego && onOpen(juego)}
                >
                  {r.trophy.icon ? (
                    <img className="lista-simple__icono" src={img(r.trophy.icon)} alt="" loading="lazy" />
                  ) : (
                    <span className="lista-simple__icono lista-simple__icono--vacio">
                      <Trophy aria-hidden />
                    </span>
                  )}
                  <span className="lista-simple__texto">
                    <span className="lista-simple__titulo">
                      {r.trophy.tier && (
                        <Trophy aria-hidden className="lista-simple__tier" style={{ color: COLOR_TIER[r.trophy.tier] }} />
                      )}
                      {r.trophy.name}
                    </span>
                    <span className="lista-simple__pie">
                      {r.title} · {haceCuanto(r.trophy.unlockedAt)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="inicio__bloque">
          <Cabecera titulo="A punto de caer" accion="Cazador" onAccion={() => onVer('caza')} />
          <div className="card lista-simple">
            {cerca === null && <span className="spinner" />}
            {cerca?.length === 0 && (
              <p className="muted">Ningún juego con trofeos enlazados está a punto de completarse.</p>
            )}
            {cerca?.map((o) => {
              const juego = games.find((g) => g.id === o.gameId);
              const faltan = o.total - o.unlocked;
              return (
                <button
                  key={`${o.gameId}-${o.platform}`}
                  type="button"
                  className="lista-simple__fila"
                  onClick={() => juego && onOpen(juego)}
                >
                  {o.art.grid ? (
                    <img className="lista-simple__cara" src={img(o.art.gridThumb ?? o.art.grid)} alt="" loading="lazy" />
                  ) : (
                    <span className="lista-simple__icono lista-simple__icono--vacio">
                      <Target aria-hidden />
                    </span>
                  )}
                  <span className="lista-simple__texto">
                    <span className="lista-simple__titulo">{o.title}</span>
                    <span className="lista-simple__pie">
                      {o.platformName} · {o.unlocked}/{o.total}
                    </span>
                    <span className="progress" style={{ marginTop: 6 }}>
                      <span className="progress__fill" style={{ width: `${o.percent}%` }} />
                    </span>
                  </span>
                  <span className="lista-simple__faltan">
                    <b>{faltan}</b> {faltan === 1 ? 'falta' : 'faltan'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {ultimos.length > 0 && (
        <section className="inicio__bloque">
          <Cabecera titulo="Lo último que te has pasado" accion="Estantería" onAccion={() => onVer('estanteria')} />
          <div className="tira">
            {ultimos.map((game) => {
              const logro = logros.find((l) => l.game.id === game.id);
              return (
                <button key={game.id} type="button" className="tira__item" onClick={() => onOpen(game)} title={game.title}>
                  <div className="tira__cara">
                    {game.art.grid ? (
                      <img src={img(game.art.gridThumb ?? game.art.grid)} alt="" loading="lazy" />
                    ) : (
                      <span className="channel__fallback">{game.title}</span>
                    )}
                    {logro && <span className="tira__sello">{NOMBRE_LOGRO[logro.tipo]}</span>}
                  </div>
                  <span className="tira__titulo">{game.title}</span>
                  <span className="tira__pie">{game.year}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="inicio__pie">
        <button type="button" className="btn btn--sm" onClick={() => onVer('stats')}>
          <ChartColumn aria-hidden /> Ver tus números
        </button>
      </div>
    </div>
  );
}

function Cifra({
  valor,
  texto,
  icono,
  onClick,
}: {
  valor: ReactNode;
  texto: string;
  icono: ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" className="inicio__cifra" onClick={onClick}>
      <span className="inicio__cifra-icono">{icono}</span>
      <span className="inicio__cifra-valor">{valor}</span>
      <span className="inicio__cifra-texto">{texto}</span>
    </button>
  );
}

function Cabecera({ titulo, accion, onAccion }: { titulo: string; accion?: string; onAccion?: () => void }) {
  return (
    <div className="inicio__cabecera">
      <h2>{titulo}</h2>
      {accion && onAccion && (
        <button type="button" className="btn btn--ghost btn--sm" onClick={onAccion}>
          {accion} <ArrowRight aria-hidden />
        </button>
      )}
    </div>
  );
}
