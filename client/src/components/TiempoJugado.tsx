import { useState } from 'react';
import { Check, Clock, Pencil, X } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { formatHoras } from '../lib/format';
import type { GameDetail, Version } from '../lib/types';
import type { Notify } from './Toasts';

const ORIGEN: Record<string, string> = {
  steam: 'de Steam',
  playstation: 'de PlayStation',
  manual: 'apuntado a mano',
};

/**
 * Cuánto has jugado, versión a versión. Steam y PlayStation lo traen solos al
 * sincronizar; para el resto (o si prefieres tu cuenta) se apunta a mano, y lo
 * apuntado a mano no lo pisa la sincronización.
 */
export function TiempoJugado({
  game,
  onChange,
  notify,
}: {
  game: GameDetail;
  onChange: (game: GameDetail) => void;
  notify: Notify;
}) {
  const [editando, setEditando] = useState<string | null>(null);
  const [horas, setHoras] = useState('');
  const [guardando, setGuardando] = useState(false);
  const varias = game.versions.length > 1;

  const abrir = (version: Version) => {
    setEditando(version.platform);
    // Con decimales: «12,5» son doce horas y media.
    setHoras(version.minutos ? String(Math.round((version.minutos / 60) * 10) / 10).replace('.', ',') : '');
  };

  const guardar = (platform: string, valor: number | null) => {
    setGuardando(true);
    api
      .setPlaytime(game.id, platform, valor)
      .then((actualizado) => {
        onChange(actualizado);
        setEditando(null);
      })
      .catch((err: ApiError) => notify(err.message, 'bad'))
      .finally(() => setGuardando(false));
  };

  return (
    <div className="tiempo">
      {game.versions.map((version) =>
        editando === version.platform ? (
          <form
            key={version.platform}
            className="tiempo__fila tiempo__fila--editando"
            onSubmit={(event) => {
              event.preventDefault();
              const texto = horas.trim().replace(',', '.');
              if (texto === '') return guardar(version.platform, null);
              const numero = Number(texto);
              if (!Number.isFinite(numero) || numero < 0) {
                notify('Escribe las horas con un número, por ejemplo 12 o 12,5.', 'bad');
                return;
              }
              guardar(version.platform, Math.round(numero * 60));
            }}
          >
            <label className="tiempo__campo">
              <span className="visually-hidden">Horas jugadas en {version.platformName}</span>
              <input
                autoFocus
                inputMode="decimal"
                value={horas}
                placeholder="0"
                onChange={(event) => setHoras(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.stopPropagation();
                    setEditando(null);
                  }
                }}
              />
              <span className="muted">horas</span>
            </label>
            <button type="submit" className="btn btn--primary btn--sm" disabled={guardando}>
              {guardando ? <span className="spinner" /> : <Check aria-hidden />} Guardar
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditando(null)}>
              Cancelar
            </button>
          </form>
        ) : (
          <div key={version.platform} className="tiempo__fila">
            <Clock aria-hidden className="tiempo__icono" />
            <div className="tiempo__texto">
              <span className="tiempo__valor">{version.minutos ? formatHoras(version.minutos) : 'Sin apuntar'}</span>
              <span className="tiempo__pie">
                {varias && `${version.platformName}${version.minutosOrigen ? ' · ' : ''}`}
                {version.minutosOrigen && ORIGEN[version.minutosOrigen]}
              </span>
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--sm btn--icon"
              aria-label={`Cambiar las horas de ${version.platformName}`}
              title="Apuntarlas a mano"
              onClick={() => abrir(version)}
            >
              <Pencil aria-hidden />
            </button>
            {version.minutosOrigen === 'manual' && (version.steamAppId || version.psnNpCommunicationId) && (
              <button
                type="button"
                className="btn btn--ghost btn--sm btn--icon"
                aria-label="Borrar lo apuntado y volver a las de la sincronización"
                title="Borrar lo apuntado: la próxima sincronización las traerá"
                onClick={() => guardar(version.platform, null)}
              >
                <X aria-hidden />
              </button>
            )}
          </div>
        ),
      )}
    </div>
  );
}
