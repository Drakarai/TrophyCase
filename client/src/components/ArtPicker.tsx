import { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import type { ArtImage, ArtType } from '../lib/types';
import type { Notify } from './Toasts';
import { img } from '../lib/imagen';

export function ArtPicker({
  sgdbId,
  type,
  onPick,
  onCancel,
  notify,
}: {
  sgdbId: number;
  type: ArtType;
  onPick: (url: string, thumb: string) => void;
  onCancel: () => void;
  notify: Notify;
}) {
  const [images, setImages] = useState<ArtImage[] | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .art(sgdbId, type)
      .then((found) => alive && setImages(found))
      .catch((err: ApiError) => {
        if (!alive) return;
        setImages([]);
        notify(err.message, 'bad');
      });
    return () => {
      alive = false;
    };
  }, [sgdbId, type, notify]);

  return (
    <div style={{ marginTop: 12 }}>
      {images === null && <span className="spinner" />}
      {images?.length === 0 && <p className="muted">SteamGridDB no tiene imágenes de ese tipo para este juego.</p>}
      {images && images.length > 0 && (
        <div className="results" style={{ maxHeight: 300, overflowY: 'auto', padding: 4 }}>
          {images.slice(0, 24).map((image) => (
            <button key={image.url} type="button" className="result" onClick={() => onPick(image.url, image.thumb)}>
              <div className="result__art" style={type === 'grid' ? undefined : { aspectRatio: '16 / 9' }}>
                <img src={img(image.thumb)} alt="" loading="lazy" />
              </div>
            </button>
          ))}
        </div>
      )}
      <button type="button" className="btn btn--ghost btn--sm" style={{ marginTop: 8 }} onClick={onCancel}>
        Cancelar
      </button>
    </div>
  );
}
