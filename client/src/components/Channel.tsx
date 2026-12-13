import { useState } from 'react';
import { Repeat2, Star, Trophy } from 'lucide-react';
import { usePulsacionLarga } from '../lib/gestos';
import type { Game, Platform, TrophyStats } from '../lib/types';
import { esPlatino, type Apariencia } from '../lib/format';
import { Stars } from './StarRating';
import { img } from '../lib/imagen';

interface Props {
  game: Game;
  platform: Platform | undefined;
  /** Al abrirla se dice cuál de las veces es, para abrir su página. */
  onOpen: (game: Game, vez?: number) => void;
  showPlatform?: boolean;
  /** Cuál de las veces que te lo pasaste representa esta baldosa (1 = la primera). */
  vez?: number;
  /** Cuántas veces te lo has pasado en total. */
  veces?: number;
  /** Menú de la pulsación larga (o del botón derecho). */
  onQuickActions?: (game: Game) => void;
  /**
   * Los trofeos que enseña la baldosa. Un juego pasado en PS4 y rejugado en
   * Steam sale dos veces, y cada una lleva la cuenta de su versión; sin esto
   * las dos enseñarían el total del juego, que no es de ninguna de ellas.
   */
  stats?: TrophyStats;
  /** Lo estás rejugando ahora mismo: se dice, porque además sale en su año. */
  rejugando?: boolean;
  /** El nombre e imágenes de esta vez, si son propios (los recopilatorios). */
  apariencia?: Apariencia;
  /** Avisa de que la carátula no ha cargado, para intentar repararla. */
  onImagenRota?: (game: Game) => void;
}

/**
 * Una carátula de la estantería: la portada vertical de SteamGridDB con sus
 * sellos encima y el título, la nota y los trofeos debajo.
 */
export function Channel({
  game,
  platform,
  onOpen,
  showPlatform,
  vez = 1,
  veces = 1,
  onQuickActions,
  stats,
  rejugando,
  apariencia,
  onImagenRota,
}: Props) {
  // La dirección que falló: si cambia (porque se ha reparado), se vuelve a probar.
  const [rota, setRota] = useState<string | null>(null);
  const titulo = apariencia?.titulo ?? game.title;
  const grid = apariencia ? apariencia.grid : game.art.grid;
  const miniatura = apariencia ? apariencia.gridThumb : (game.art.gridThumb ?? game.art.grid);
  const trophyStats = stats ?? game.trophyStats;
  const complete = trophyStats.total > 0 && trophyStats.unlocked === trophyStats.total;
  const version = game.versions.find((v) => v.platform === platform?.slug);
  const larga = usePulsacionLarga(onQuickActions ? () => onQuickActions(game) : undefined);

  return (
    <button
      type="button"
      className="channel"
      title={titulo}
      {...larga.props}
      onClick={() => {
        // El dedo que acaba de abrir el menú no tiene que abrir además la ficha.
        if (larga.consumido()) return;
        onOpen(game, vez);
      }}
    >
      <div className="channel__screen">
        {grid && rota !== (miniatura ?? grid) ? (
          // La miniatura, no la carátula entera: aquí mide 140 px de ancho y la
          // grande son 600×900. Los juegos de antes de que se guardaran las
          // miniaturas siguen tirando de la grande.
          <img
            src={img(miniatura ?? grid)}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => {
              // En vez del icono de imagen rota, el nombre; y se pide arreglarla.
              setRota(miniatura ?? grid);
              onImagenRota?.(game);
            }}
          />
        ) : (
          <span className="channel__fallback">{titulo}</span>
        )}
        <span className="channel__crown">
          {/* Un juego rejugado sale en varios años: conviene decir cuál es cuál. */}
          {showPlatform && platform && <span className="pill">{platform.short}</span>}
          {rejugando && (
            <span className="pill" title="Lo estás rejugando">
              <Repeat2 aria-hidden /> Rejugando
            </span>
          )}
          {veces > 1 && <span className="pill">{vez}.ª vez</span>}
          {esPlatino(trophyStats, version?.trophySource) ? (
            <span className="pill pill--gold">Platino</span>
          ) : (
            complete && <span className="pill pill--gold">100%</span>
          )}
          {game.favorite && (
            <span className="pill pill--gold" title="Favorito" aria-label="Favorito">
              <Star aria-hidden fill="currentColor" />
            </span>
          )}
        </span>
      </div>

      <div className="channel__plate">
        <p className="channel__title">{titulo}</p>
        <div className="channel__meta">
          {/* Sin nota no se dice nada: «Sin nota» repetido en cada baldosa era
              ruido que no aportaba. */}
          {game.rating !== null && <Stars value={game.rating} className="channel__stars" />}
          {trophyStats.total > 0 && (
            <span className="channel__count" title="Trofeos de esta versión">
              <Trophy aria-hidden />
              {trophyStats.unlocked}/{trophyStats.total}
            </span>
          )}
        </div>
        {trophyStats.total > 0 && (
          <div className="progress">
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
