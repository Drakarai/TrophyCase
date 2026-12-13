import { useEffect, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import type { Partida } from '../lib/format';
import type { ArtType, GameDetail, SearchResult } from '../lib/types';
import { ArtPicker } from './ArtPicker';
import type { Notify } from './Toasts';
import { img } from '../lib/imagen';

/**
 * El nombre y las imágenes de UNA de las veces que te pasaste el juego.
 *
 * Pensado para los recopilatorios: en «Sonic X Shadow Generations» la primera
 * vez puede ser «Sonic Generations» y la segunda «Shadow Generations», cada una
 * con su carátula. Las imágenes se buscan en SteamGridDB en cualquier juego,
 * no sólo en el del recopilatorio, que es donde suelen estar las buenas.
 */
export function AspectoPartida({
  game,
  partida,
  onChange,
  notify,
}: {
  game: GameDetail;
  partida: Partida;
  onChange: (game: GameDetail) => void;
  notify: Notify;
}) {
  const aspecto = partida.aspecto;
  const [nombre, setNombre] = useState(aspecto?.titulo ?? '');
  const [busqueda, setBusqueda] = useState('');
  const [resultados, setResultados] = useState<SearchResult[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [aplicando, setAplicando] = useState<number | null>(null);
  const [cambiando, setCambiando] = useState<ArtType | null>(null);

  // Al cambiar de partida, su nombre.
  useEffect(() => {
    setNombre(partida.aspecto?.titulo ?? '');
    setResultados(null);
    setCambiando(null);
  }, [partida.indice, partida.aspecto?.titulo]);

  const fallo = (err: ApiError) => notify(err.message, 'bad');
  const guardar = (cambio: Parameters<typeof api.setAspecto>[2]) =>
    api.setAspecto(game.id, partida.indice, cambio).then(onChange).catch(fallo);

  const guardarNombre = () => {
    const limpio = nombre.trim();
    if (limpio === (aspecto?.titulo ?? '')) return;
    void guardar({ titulo: limpio || null });
  };

  const buscar = () => {
    const texto = busqueda.trim() || nombre.trim();
    if (texto.length < 2) return;
    setBuscando(true);
    api
      .search(texto)
      .then(setResultados)
      .catch(fallo)
      .finally(() => setBuscando(false));
  };

  // Elegir un juego de SteamGridDB se trae de golpe su carátula, su banner y su
  // logo, como al añadir un juego. Luego se puede afinar cada una.
  const elegir = (resultado: SearchResult) => {
    setAplicando(resultado.sgdbId);
    api
      .candidate(resultado.sgdbId)
      .then((detalle) =>
        guardar({
          sgdbId: resultado.sgdbId,
          titulo: nombre.trim() || resultado.name,
          art: {
            grid: detalle.art.grid,
            gridThumb: detalle.art.gridThumb ?? detalle.art.grid,
            hero: detalle.art.hero,
            logo: detalle.art.logo,
          },
        }),
      )
      .then(() => setResultados(null))
      .catch(fallo)
      .finally(() => setAplicando(null));
  };

  const sgdbId = aspecto?.sgdbId ?? game.sources.steamgriddbId;

  return (
    <div className="aspecto">
      <label className="setting" style={{ marginBottom: 14 }}>
        <span className="setting__label">Nombre de esta vez</span>
        <input
          value={nombre}
          placeholder={game.title}
          onChange={(event) => setNombre(event.target.value)}
          onBlur={guardarNombre}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              (event.target as HTMLInputElement).blur();
            }
          }}
        />
        <span className="setting__help">
          Vacío, se llama como el juego. Útil en los recopilatorios: «Shadow Generations» dentro de «Sonic X Shadow
          Generations».
        </span>
      </label>

      <span className="setting__label">Imágenes de otro juego</span>
      <form
        className="row"
        style={{ margin: '6px 0 10px' }}
        onSubmit={(event) => {
          event.preventDefault();
          buscar();
        }}
      >
        <div className="field field--grow">
          <Search aria-hidden />
          <input
            value={busqueda}
            placeholder={nombre.trim() || 'Busca en SteamGridDB…'}
            onChange={(event) => setBusqueda(event.target.value)}
            aria-label="Buscar en SteamGridDB"
          />
        </div>
        <button type="submit" className="btn btn--sm" disabled={buscando}>
          {buscando ? <span className="spinner" /> : 'Buscar'}
        </button>
      </form>

      {resultados?.length === 0 && <p className="muted">Nada con ese nombre. Prueba con el título en inglés.</p>}
      {resultados && resultados.length > 0 && (
        <div className="aspecto__resultados">
          {resultados.slice(0, 8).map((r) => (
            <button
              key={r.sgdbId}
              type="button"
              className="aspecto__resultado"
              disabled={aplicando !== null}
              onClick={() => elegir(r)}
            >
              <span className="aspecto__cara">
                {aplicando === r.sgdbId ? <span className="spinner" /> : r.thumb ? <img src={img(r.thumb)} alt="" loading="lazy" /> : null}
              </span>
              <span className="aspecto__nombre">{r.name}</span>
              {r.releaseYear && <span className="muted">{r.releaseYear}</span>}
            </button>
          ))}
        </div>
      )}

      {sgdbId ? (
        <>
          <div className="row row--wrap" style={{ marginTop: 6 }}>
            {(['grid', 'hero', 'logo'] as ArtType[]).map((type) => (
              <button
                key={type}
                type="button"
                className="chip"
                aria-pressed={cambiando === type}
                onClick={() => setCambiando(cambiando === type ? null : type)}
              >
                {type === 'grid' ? 'Carátula' : type === 'hero' ? 'Banner' : 'Logo'}
              </button>
            ))}
            {aspecto && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => void guardar(null)}>
                <RotateCcw aria-hidden /> Como el juego
              </button>
            )}
          </div>
          {cambiando && (
            <ArtPicker
              sgdbId={sgdbId}
              type={cambiando}
              onPick={(url, thumb) => {
                const tipo = cambiando;
                setCambiando(null);
                void guardar({ art: tipo === 'grid' ? { grid: url, gridThumb: thumb } : { [tipo]: url } });
              }}
              onCancel={() => setCambiando(null)}
              notify={notify}
            />
          )}
        </>
      ) : null}
    </div>
  );
}
