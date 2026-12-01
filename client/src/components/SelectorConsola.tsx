import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { describeSources } from '../lib/format';
import type { Platform, PlatformCandidate } from '../lib/types';

interface Props {
  platforms: Platform[];
  families: string[];
  valor: string | null;
  onChange: (slug: string) => void;
  /** Consolas en las que consta que salió el juego, si se ha podido averiguar. */
  sugeridas?: PlatformCandidate[];
  /** Las que más usas en tu biblioteca, para no buscarlas cada vez. */
  frecuentes?: string[];
}

/** Quita acentos y mayúsculas para poder buscar «megadrive» o «mega drive». */
const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/**
 * Elige una consola.
 *
 * Las consolas siempre están todas a la vista. Averiguar en cuáles salió un
 * juego depende de IGDB, que es opcional, así que si la detección se queda
 * corta —o falla— no puede dejarte sin poder elegir: lo detectado se destaca
 * arriba, pero es una ayuda, no la única vía.
 */
export function SelectorConsola({ platforms, families, valor, onChange, sugeridas = [], frecuentes = [] }: Props) {
  const [filtro, setFiltro] = useState('');

  const porSlug = useMemo(() => new Map(platforms.map((p) => [p.slug, p])), [platforms]);
  const sugeridasSlugs = useMemo(() => new Set(sugeridas.map((c) => c.slug)), [sugeridas]);

  const frecuentesVisibles = useMemo(
    () => frecuentes.filter((slug) => porSlug.has(slug) && !sugeridasSlugs.has(slug)).slice(0, 6),
    [frecuentes, porSlug, sugeridasSlugs],
  );

  const aguja = normalizar(filtro.trim());
  const coincide = (p: Platform) =>
    !aguja || normalizar(p.name).includes(aguja) || normalizar(p.short).includes(aguja) || normalizar(p.family).includes(aguja);

  const familiasConResultados = families
    .map((family) => ({ family, lista: platforms.filter((p) => p.family === family && coincide(p)) }))
    .filter((entrada) => entrada.lista.length > 0);

  const Chip = ({ p }: { p: Platform }) => (
    <button type="button" className="chip" aria-pressed={valor === p.slug} onClick={() => onChange(p.slug)}>
      <span className="chip__dot" style={{ background: p.accent }} />
      {p.name}
    </button>
  );

  return (
    <div>
      {sugeridas.length > 0 && (
        <div className="selector__bloque">
          <div className="card__title">Donde consta que salió</div>
          <div className="platform-grid">
            {sugeridas.map((entrada) => {
              const info = porSlug.get(entrada.slug);
              if (!info) return null;
              return (
                <button
                  key={entrada.slug}
                  type="button"
                  className="platform-card"
                  aria-pressed={valor === entrada.slug}
                  onClick={() => onChange(entrada.slug)}
                >
                  <span className="platform-card__dot" style={{ background: info.accent }} />
                  <span>
                    {info.name}
                    <br />
                    <span className="platform-card__sub">{describeSources(entrada.sources)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {frecuentesVisibles.length > 0 && (
        <div className="selector__bloque">
          <div className="card__title">Las que más usas</div>
          <div className="chips">
            {frecuentesVisibles.map((slug) => {
              const p = porSlug.get(slug);
              return p ? <Chip key={slug} p={p} /> : null;
            })}
          </div>
        </div>
      )}

      <div className="field field--grow" style={{ marginBottom: 12 }}>
        <Search aria-hidden />
        <input
          value={filtro}
          onChange={(event) => setFiltro(event.target.value)}
          placeholder="Buscar consola…"
          aria-label="Buscar consola"
        />
      </div>

      {familiasConResultados.map(({ family, lista }) => (
        <div key={family} className="selector__familia">
          <div className="card__title">{family}</div>
          <div className="chips">
            {lista.map((p) => (
              <Chip key={p.slug} p={p} />
            ))}
          </div>
        </div>
      ))}

      {familiasConResultados.length === 0 && <p className="muted">Ninguna consola se llama así.</p>}
    </div>
  );
}
