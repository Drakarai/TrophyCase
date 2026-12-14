import { useMemo, useState } from 'react';
import { Crown, Trophy } from 'lucide-react';
import {
  claveAparicion,
  compararAnios,
  etiquetaAnio,
  expandirApariciones,
  formatHoras,
  formatRating,
  logrosDe,
  minutosDe,
} from '../lib/format';
import type { Game, Platform } from '../lib/types';
import { Sheet } from './Sheet';
import { Stars } from './StarRating';
import { img } from '../lib/imagen';

interface Props {
  games: Game[];
  platforms: Map<string, Platform>;
  onClose: () => void;
}

/**
 * Dos vistas sobre los mismos datos:
 *
 *  · «Todo»  — el balance general de la estantería.
 *  · un año  — el resumen de ese año, pensado para mirarlo de un tirón (y para
 *              hacerle una captura, que es lo que uno acaba haciendo).
 */
export function StatsSheet({ games, platforms, onClose }: Props) {
  // `null` = «Todo»; `'desconocido'` = los que no tienen año.
  const [anio, setAnio] = useState<number | 'desconocido' | null>(null);

  // Ni lo pendiente ni lo que estás jugando cuenta como pasado: no tienen año
  // ni nota todavía.
  const pasados = useMemo(() => games.filter((g) => g.status === 'beaten'), [games]);
  const jugando = useMemo(() => games.filter((g) => g.status === 'playing').length, [games]);

  // Un juego rejugado cuenta en cada año en que te lo pasaste, que es lo que
  // uno espera al mirar el resumen de un año concreto.
  const apariciones = useMemo(() => expandirApariciones(pasados), [pasados]);

  const anios = useMemo(
    () => [...new Set(apariciones.map((a) => a.year))].sort(compararAnios),
    [apariciones],
  );

  // Las veces que te los pasaste ese año: un juego rejugado en el mismo año
  // sale dos veces, cada una con su nombre y su carátula.
  const vecesDelAnio = useMemo(() => {
    if (anio === null) return [];
    const buscado = anio === 'desconocido' ? null : anio;
    return apariciones.filter((a) => a.year === buscado);
  }, [apariciones, anio]);

  const seleccion = useMemo(
    () => (anio === null ? pasados : vecesDelAnio.map((a) => a.game)),
    [pasados, vecesDelAnio, anio],
  );


  const resumen = useMemo(() => {
    // Cada juego cuenta una vez para la nota, los trofeos y lo completado; cada
    // vez que te lo pasaste cuenta en su año y en su consola.
    const unicos = [...new Map(seleccion.map((g) => [g.id, g])).values()];
    const partidas =
      anio === null
        ? pasados.flatMap((game) => [
            { year: game.year, platform: game.platform },
            ...game.replays.map((r) => ({ year: r.year, platform: r.platform ?? game.platform })),
          ])
        : vecesDelAnio.map((a) => ({ year: a.year, platform: a.platform }));
    return calcular(unicos, partidas, anio === null ? unicos.length : vecesDelAnio.length);
  }, [seleccion, pasados, vecesDelAnio, anio]);

  // Los platinos cuentan en el año en que cayeron, no en el que te pasaste el
  // juego: un platino de 2026 de algo que te pasaste en 2024 es de 2026.
  const logros = useMemo(() => logrosDe(games), [games]);
  // Las horas cuentan todo lo jugado, también lo que tienes a medias: es lo
  // mismo que enseña el inicio.
  const minutosTotales = useMemo(() => games.reduce((suma, g) => suma + minutosDe(g), 0), [games]);
  const platinos = logros.filter(
    (l) =>
      l.tipo === 'platino' &&
      (anio === null || (anio === 'desconocido' ? !l.fecha : l.fecha?.slice(0, 4) === String(anio))),
  ).length;

  return (
    <Sheet
      title={anio === null ? 'Tus números' : anio === 'desconocido' ? 'Juegos sin año' : `Resumen de ${anio}`}
      onClose={onClose}
      narrow
    >
      <div className="sheet__body">
        {anios.length > 0 && (
          <div className="chips chips--scroll" style={{ marginBottom: 18 }}>
            <button type="button" className="chip" aria-pressed={anio === null} onClick={() => setAnio(null)}>
              Todo
            </button>
            {anios.map((y) => {
              const clave = y === null ? ('desconocido' as const) : y;
              return (
                <button
                  key={clave}
                  type="button"
                  className="chip"
                  aria-pressed={anio === clave}
                  onClick={() => setAnio(clave)}
                >
                  {etiquetaAnio(y)}
                </button>
              );
            })}
          </div>
        )}

        {seleccion.length === 0 && <p className="muted">Todavía no hay nada aquí.</p>}

        {seleccion.length > 0 && (
          <>
            {/* El mosaico es lo que da la sensación de «mira todo lo que jugué». */}
            {anio !== null && (
              <div className="mosaico">
                {/* Una pieza por cada vez, con su identificador propio: con el
                    del juego, uno pasado dos veces el mismo año repetía clave y,
                    al cambiar de año, React dejaba copias sin borrar. */}
                {vecesDelAnio.map((vez) => {
                  const { titulo, grid, gridThumb } = vez.apariencia;
                  return grid ? (
                    <img
                      key={claveAparicion(vez)}
                      src={img(gridThumb ?? grid)}
                      alt={titulo}
                      title={titulo}
                      loading="lazy"
                    />
                  ) : (
                    <span key={claveAparicion(vez)} className="mosaico__hueco" title={titulo}>
                      {titulo}
                    </span>
                  );
                })}
              </div>
            )}

            <div className="stat-grid">
              <div className="stat">
                <div className="stat__value">{resumen.total}</div>
                <div className="stat__label">
                  {anio === null ? 'Juegos pasados' : anio === 'desconocido' ? 'Sin año' : `Pasados en ${anio}`}
                </div>
              </div>
              <div className="stat">
                <div className="stat__value">
                  {/* Con un decimal, no redondeado a media estrella: una media de
                      4,83 enseñada como "5" da a entender lo que no es. */}
                  {resumen.media === null
                    ? '—'
                    : resumen.media.toLocaleString('es-ES', { maximumFractionDigits: 1 })}
                </div>
                <div className="stat__label">Nota media</div>
              </div>
              <div className="stat">
                <div className="stat__value">{resumen.trofeos}</div>
                <div className="stat__label">Trofeos logrados</div>
              </div>
              <div className="stat">
                <div className="stat__value">{platinos}</div>
                <div className="stat__label">{anio === null ? 'Platinos' : `Platinos en ${anio}`}</div>
              </div>
              {anio === null ? (
                <div className="stat">
                  <div className="stat__value">{minutosTotales > 0 ? formatHoras(minutosTotales) : '—'}</div>
                  <div className="stat__label">Jugadas en total</div>
                </div>
              ) : (
                <div className="stat">
                  <div className="stat__value">{resumen.completados}</div>
                  <div className="stat__label">Al 100 %</div>
                </div>
              )}
              <div className="stat">
                <div className="stat__value">{anio === null ? jugando : resumen.completados}</div>
                <div className="stat__label">{anio === null ? 'Jugando ahora' : 'Completados'}</div>
              </div>
            </div>

            {resumen.mejor && (
              <div className="destacado">
                {resumen.mejor.art.grid && <img src={img(resumen.mejor.art.gridThumb ?? resumen.mejor.art.grid)} alt="" />}
                <div>
                  <div className="destacado__etiqueta">
                    <Crown aria-hidden style={{ width: 14, height: 14 }} />
                    {anio === null
                      ? 'Lo mejor que has jugado'
                      : anio === 'desconocido'
                        ? 'Lo mejor de los que no recuerdas'
                        : `Lo mejor de ${anio}`}
                  </div>
                  <div className="destacado__titulo">{resumen.mejor.title}</div>
                  <div className="row" style={{ marginTop: 6 }}>
                    <Stars value={resumen.mejor.rating} size={17} />
                    <span className="muted">{resumen.mejor.platformName}</span>
                  </div>
                  {resumen.mejor.review && <p className="destacado__resena">«{resumen.mejor.review}»</p>}
                </div>
              </div>
            )}

            {anio === null && resumen.tipos.platinum + resumen.tipos.gold + resumen.tipos.silver + resumen.tipos.bronze > 0 && (
              <div className="card" style={{ marginBottom: 14 }}>
                <div className="card__title">Trofeos de PlayStation por tipo</div>
                <div className="tipos">
                  {(
                    [
                      ['platinum', 'Platino'],
                      ['gold', 'Oro'],
                      ['silver', 'Plata'],
                      ['bronze', 'Bronce'],
                    ] as const
                  ).map(([tipo, nombre]) => (
                    <div key={tipo} className={`tipo tipo--${tipo}`}>
                      <Trophy aria-hidden />
                      <span className="tipo__valor">{resumen.tipos[tipo]}</span>
                      <span className="tipo__nombre">{nombre}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {anio === null && resumen.masHoras.length > 0 && (
              <div className="card" style={{ marginBottom: 14 }}>
                <div className="card__title">A lo que más horas has echado</div>
                <Barras
                  filas={resumen.masHoras.map((game) => ({
                    clave: game.id,
                    etiqueta: game.title,
                    valor: Math.round(minutosDe(game) / 60),
                    texto: formatHoras(minutosDe(game)),
                  }))}
                />
              </div>
            )}

            {anio === null && (
              <div className="card" style={{ marginBottom: 14 }}>
                <div className="card__title">Por año</div>
                <Barras
                  filas={resumen.porAnio.map(([y, n]) => ({
                    clave: y === null ? 'desconocido' : String(y),
                    etiqueta: etiquetaAnio(y),
                    valor: n,
                  }))}
                />
              </div>
            )}

            <div className="card" style={{ marginBottom: 14 }}>
              <div className="card__title">Por consola</div>
              <Barras
                filas={resumen.porConsola.map(([slug, n]) => ({
                  clave: slug,
                  etiqueta: platforms.get(slug)?.name ?? slug,
                  valor: n,
                  color: platforms.get(slug)?.accent,
                }))}
              />
            </div>

            {resumen.mejores.length > 1 && (
              <div className="card">
                <div className="card__title">Tus mejores notas</div>
                <div className="bars">
                  {resumen.mejores.map((game) => (
                    <div className="bar" key={game.id} style={{ gridTemplateColumns: '1fr auto' }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {game.title}
                      </span>
                      <span className="bar__count">
                        {formatRating(game.rating)} ★{anio === null ? ` · ${etiquetaAnio(game.year)}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {anio !== null && (
              <p className="muted" style={{ marginTop: 16, textAlign: 'center' }}>
                {anio === 'desconocido'
                  ? 'Si te acuerdas de cuándo te pasaste alguno, entra en su ficha y ponle el año.'
                  : 'Hazle una captura si quieres enseñarlo.'}
              </p>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}

function Barras({
  filas,
}: {
  filas: Array<{ clave: string; etiqueta: string; valor: number; color?: string; texto?: string }>;
}) {
  const maximo = Math.max(1, ...filas.map((f) => f.valor));
  if (filas.length === 0) return <p className="muted">Nada que contar.</p>;
  return (
    <div className="bars">
      {filas.map((fila) => (
        <div className="bar" key={fila.clave}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fila.etiqueta}</span>
          <span className="bar__track">
            <span
              className="bar__fill"
              style={{
                width: `${(fila.valor / maximo) * 100}%`,
                background: fila.color ?? 'linear-gradient(90deg, var(--accent), var(--accent-deep))',
              }}
            />
          </span>
          <span className="bar__count">{fila.texto ?? fila.valor}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * @param juegos cada juego una vez
 * @param partidas cada vez que te los pasaste (las del año, o todas)
 * @param total lo que se cuenta como «pasados»
 */
function calcular(juegos: Game[], partidas: Array<{ year: number | null; platform: string }>, total: number) {
  const puntuados = juegos.filter((g) => g.rating !== null);
  const porAnio = new Map<number | null, number>();
  const porConsola = new Map<string, number>();
  // Un juego pasado en PS4 y rejugado en Steam suma en las dos.
  for (const partida of partidas) {
    porAnio.set(partida.year, (porAnio.get(partida.year) ?? 0) + 1);
    porConsola.set(partida.platform, (porConsola.get(partida.platform) ?? 0) + 1);
  }
  const ordenadosPorNota = [...puntuados].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  return {
    total,
    media: puntuados.length ? puntuados.reduce((s, g) => s + (g.rating ?? 0), 0) / puntuados.length : null,
    trofeos: juegos.reduce((s, g) => s + g.trophyStats.unlocked, 0),
    completados: juegos.filter((g) => g.trophyStats.total > 0 && g.trophyStats.unlocked === g.trophyStats.total).length,
    porAnio: [...porAnio.entries()].sort((a, b) => compararAnios(a[0], b[0])),
    porConsola: [...porConsola.entries()].sort((a, b) => b[1] - a[1]),
    // Los trofeos de PlayStation que tienes, por tipo.
    tipos: juegos.reduce(
      (suma, g) => {
        for (const v of g.versions) {
          const e = v.trophyStats.tiers?.earned;
          if (!e) continue;
          suma.platinum += e.platinum;
          suma.gold += e.gold;
          suma.silver += e.silver;
          suma.bronze += e.bronze;
        }
        return suma;
      },
      { platinum: 0, gold: 0, silver: 0, bronze: 0 },
    ),
    masHoras: [...juegos].filter((g) => minutosDe(g) > 0).sort((a, b) => minutosDe(b) - minutosDe(a)).slice(0, 5),
    mejor: ordenadosPorNota[0] ?? null,
    mejores: ordenadosPorNota.slice(0, 5),
  };
}
