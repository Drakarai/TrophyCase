import type { Game, Platform } from '../lib/types';
import { Stars } from './StarRating';

interface Props {
  game: Game;
  platform: Platform | undefined;
  onOpen: (game: Game) => void;
  showPlatform?: boolean;
}

/**
 * Un "canal": la baldosa de la estantería. Carátula vertical de SteamGridDB
 * (formato Steam) dentro de un marco acristalado (formato Wii).
 */
export function Channel({ game, platform, onOpen, showPlatform }: Props) {
  const { trophyStats } = game;
  const complete = trophyStats.total > 0 && trophyStats.unlocked === trophyStats.total;

  return (
    <button type="button" className="channel" onClick={() => onOpen(game)} title={game.title}>
      <div className="channel__screen">
        {game.art.grid ? (
          <img src={game.art.grid} alt="" loading="lazy" />
        ) : (
          <span className="channel__fallback">{game.title}</span>
        )}
        <span className="channel__gloss" />
        <span className="channel__crown">
          {game.favorite && <span className="pill pill--gold">★</span>}
          {complete && <span className="pill pill--gold">100%</span>}
          {showPlatform && platform && <span className="pill">{platform.short}</span>}
        </span>
      </div>

      <div className="channel__plate">
        <p className="channel__title">{game.title}</p>
        <div className="channel__meta">
          {game.rating !== null ? <Stars value={game.rating} className="channel__stars" /> : <span>Sin nota</span>}
          {trophyStats.total > 0 && (
            <span className="channel__count">
              {trophyStats.unlocked}/{trophyStats.total}
            </span>
          )}
        </div>
        {trophyStats.total > 0 && (
          <div className="progress" style={{ marginTop: 7 }}>
            <div
              className={`progress__fill${complete ? ' progress__fill--done' : ''}`}
              style={{ width: `${trophyStats.percent}%` }}
            />
          </div>
        )}
      </div>
    </button>
  );
}
