import { useMemo, useState, type ReactNode } from 'react';
import { Award, Crown, Medal, Trophy } from 'lucide-react';
import { logrosDe, NOMBRE_LOGRO, type Logro, type TipoLogro } from '../lib/format';
import type { Game, Platform } from '../lib/types';
import { img } from '../lib/imagen';

/**
 * La vitrina: tus platinos y tus juegos completados, del más reciente al más
 * antiguo. Cada sitio lo llama a su manera —PlayStation da platino, Steam se
 * queda en el 100 % y RetroAchievements lo llama «dominado»— y se cuentan por
 * separado en vez de mezclarlos en un número que no sería de ninguno.
 */
export function Vitrina({
  games,
  platforms,
  onOpen,
}: {
  games: Game[];
  platforms: Map<string, Platform>;
  onOpen: (game: Game) => void;
}) {
  const logros = useMemo(() => logrosDe(games), [games]);
  const [filtro, setFiltro] = useState<TipoLogro | null>(null);

  const cuenta = (tipo: TipoLogro) => logros.filter((l) => l.tipo === tipo).length;
  const tipos = (['platino', 'cien', 'dominado'] as TipoLogro[]).filter((t) => cuenta(t) > 0);
  const lista = filtro ? logros.filter((l) => l.tipo === filtro) : logros;

  // El platino más raro: el que más presume.
  const masRaro = logros
    .filter((l) => l.tipo === 'platino' && l.rareza !== null)
    .sort((a, b) => (a.rareza ?? 100) - (b.rareza ?? 100))[0];

  if (logros.length === 0) {
    return (
      <div className="empty">
        <div className="empty__mark">
          <Award aria-hidden />
        </div>
        <h2>La vitrina está vacía</h2>
        <p>
          Aquí aparecen tus platinos de PlayStation y los juegos que completes al 100 % en Steam o
          RetroAchievements. Enlaza los trofeos de un juego desde su ficha y sincroniza: lo completado sale solo.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="vitrina__cifras">
        <Cifra icono={<Trophy aria-hidden />} valor={cuenta('platino')} texto="Platinos" clase="platino" />
        <Cifra icono={<Medal aria-hidden />} valor={cuenta('cien')} texto="Al 100 %" clase="cien" />
        {cuenta('dominado') > 0 && (
          <Cifra icono={<Crown aria-hidden />} valor={cuenta('dominado')} texto="Dominados" clase="dominado" />
        )}
        {masRaro && (
          <button type="button" className="cifra cifra--raro" onClick={() => onOpen(masRaro.game)}>
            <span className="cifra__valor">
              {masRaro.rareza!.toLocaleString('es-ES', { maximumFractionDigits: 1 })}&nbsp;%
            </span>
            <span className="cifra__texto">
              Tu platino más raro: <b>{masRaro.game.title}</b>
            </span>
          </button>
        )}
      </div>

      {tipos.length > 1 && (
        <div className="chips" style={{ marginBottom: 20 }} role="group" aria-label="Mostrar">
          <button type="button" className="chip" aria-pressed={filtro === null} onClick={() => setFiltro(null)}>
            Todo <span className="chip__num">{logros.length}</span>
          </button>
          {tipos.map((tipo) => (
            <button
              key={tipo}
              type="button"
              className="chip"
              aria-pressed={filtro === tipo}
              onClick={() => setFiltro(filtro === tipo ? null : tipo)}
            >
              {NOMBRE_LOGRO[tipo]} <span className="chip__num">{cuenta(tipo)}</span>
            </button>
          ))}
        </div>
      )}

      <div className="vitrina">
        {lista.map((logro) => (
          <Pieza
            key={`${logro.game.id}-${logro.version.platform}`}
            logro={logro}
            platform={platforms.get(logro.version.platform)}
            onOpen={onOpen}
          />
        ))}
      </div>
    </>
  );
}

function Cifra({ icono, valor, texto, clase }: { icono: ReactNode; valor: number; texto: string; clase: string }) {
  return (
    <div className={`cifra cifra--${clase}`}>
      <span className="cifra__icono">{icono}</span>
      <span className="cifra__valor">{valor}</span>
      <span className="cifra__texto">{texto}</span>
    </div>
  );
}

function Pieza({ logro, platform, onOpen }: { logro: Logro; platform: Platform | undefined; onOpen: (g: Game) => void }) {
  const { game, version, tipo, fecha, rareza } = logro;
  return (
    <button type="button" className={`pieza pieza--${tipo}`} onClick={() => onOpen(game)} title={game.title}>
      <div className="pieza__cara">
        {game.art.grid ? (
          <img src={img(game.art.gridThumb ?? game.art.grid)} alt="" loading="lazy" decoding="async" />
        ) : (
          <span className="channel__fallback">{game.title}</span>
        )}
        <span className="pieza__sello">
          {tipo === 'platino' ? <Trophy aria-hidden /> : tipo === 'dominado' ? <Crown aria-hidden /> : <Medal aria-hidden />}
          {NOMBRE_LOGRO[tipo]}
        </span>
      </div>
      <div className="pieza__texto">
        <span className="pieza__titulo">{game.title}</span>
        <span className="pieza__pie">
          <span className="chip__dot" style={{ background: platform?.accent ?? '#888' }} />
          {platform?.short ?? version.platformName}
          {fecha && <> · {fechaCorta(fecha)}</>}
        </span>
        {rareza !== null && (
          <span className="pieza__rareza">
            Lo tiene el {rareza.toLocaleString('es-ES', { maximumFractionDigits: 1 })}&nbsp;% de los jugadores
          </span>
        )}
      </div>
    </button>
  );
}

/** «2 nov 2025»: la fecha larga no cabe bajo una carátula. */
function fechaCorta(iso: string) {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '';
  return fecha.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '');
}
