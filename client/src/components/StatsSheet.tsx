import { useMemo } from 'react';
import { formatRating } from '../lib/format';
import type { Game, Platform } from '../lib/types';
import { Sheet } from './Sheet';

/** Cuatro números y dos gráficas de barras: lo justo para ver de un vistazo el año. */
export function StatsSheet({
  games,
  platforms,
  onClose,
}: {
  games: Game[];
  platforms: Map<string, Platform>;
  onClose: () => void;
}) {
  const stats = useMemo(() => {
    const rated = games.filter((g) => g.rating !== null);
    const average = rated.length ? rated.reduce((sum, g) => sum + (g.rating ?? 0), 0) / rated.length : null;

    const perYear = new Map<number, number>();
    const perPlatform = new Map<string, number>();
    for (const game of games) {
      perYear.set(game.year, (perYear.get(game.year) ?? 0) + 1);
      perPlatform.set(game.platform, (perPlatform.get(game.platform) ?? 0) + 1);
    }

    return {
      total: games.length,
      average,
      trophies: games.reduce((sum, g) => sum + g.trophyStats.unlocked, 0),
      completed: games.filter((g) => g.trophyStats.total > 0 && g.trophyStats.unlocked === g.trophyStats.total).length,
      years: [...perYear.entries()].sort((a, b) => b[0] - a[0]),
      platforms: [...perPlatform.entries()].sort((a, b) => b[1] - a[1]),
      best: [...games].filter((g) => g.rating !== null).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 5),
    };
  }, [games]);

  const maxYear = Math.max(1, ...stats.years.map(([, count]) => count));
  const maxPlatform = Math.max(1, ...stats.platforms.map(([, count]) => count));

  return (
    <Sheet title="Tus números" onClose={onClose} narrow>
      <div className="sheet__body">
        <div className="stat-grid">
          <div className="stat">
            <div className="stat__value">{stats.total}</div>
            <div className="stat__label">Juegos pasados</div>
          </div>
          <div className="stat">
            <div className="stat__value">{stats.average === null ? '—' : formatRating(Math.round(stats.average * 2) / 2)}</div>
            <div className="stat__label">Nota media</div>
          </div>
          <div className="stat">
            <div className="stat__value">{stats.trophies}</div>
            <div className="stat__label">Trofeos logrados</div>
          </div>
          <div className="stat">
            <div className="stat__value">{stats.completed}</div>
            <div className="stat__label">Al 100%</div>
          </div>
        </div>

        <div className="card" style={{ marginBottom: 14 }}>
          <div className="card__title">Por año</div>
          <div className="bars">
            {stats.years.map(([year, count]) => (
              <div className="bar" key={year}>
                <span>{year}</span>
                <span className="bar__track">
                  <span
                    className="bar__fill"
                    style={{ width: `${(count / maxYear) * 100}%`, background: 'linear-gradient(90deg, var(--accent), var(--accent-deep))' }}
                  />
                </span>
                <span className="bar__count">{count}</span>
              </div>
            ))}
            {stats.years.length === 0 && <p className="muted">Todavía no hay nada.</p>}
          </div>
        </div>

        <div className="card" style={{ marginBottom: 14 }}>
          <div className="card__title">Por consola</div>
          <div className="bars">
            {stats.platforms.map(([slug, count]) => {
              const info = platforms.get(slug);
              return (
                <div className="bar" key={slug}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {info?.name ?? slug}
                  </span>
                  <span className="bar__track">
                    <span
                      className="bar__fill"
                      style={{ width: `${(count / maxPlatform) * 100}%`, background: info?.accent ?? 'var(--accent)' }}
                    />
                  </span>
                  <span className="bar__count">{count}</span>
                </div>
              );
            })}
            {stats.platforms.length === 0 && <p className="muted">Todavía no hay nada.</p>}
          </div>
        </div>

        {stats.best.length > 0 && (
          <div className="card">
            <div className="card__title">Tus mejores notas</div>
            <div className="bars">
              {stats.best.map((game) => (
                <div className="bar" key={game.id} style={{ gridTemplateColumns: '1fr auto' }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {game.title}
                  </span>
                  <span className="bar__count">
                    {formatRating(game.rating)} ★ · {game.year}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
