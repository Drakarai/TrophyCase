import { formatRating } from '../lib/format';

const STAR_PATH =
  'M12 2.2l2.95 5.98 6.6.96-4.78 4.66 1.13 6.57L12 17.27 6.1 20.37l1.13-6.57L2.45 9.14l6.6-.96L12 2.2z';

function Star({ fill }: { fill: number }) {
  return (
    <span className="stars__star">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
        <path d={STAR_PATH} />
      </svg>
      <span className="stars__fill" style={{ width: `${fill * 100}%` }}>
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d={STAR_PATH} />
        </svg>
      </span>
    </span>
  );
}

/**
 * Estrellas de sólo lectura. El tamaño se puede fijar en píxeles o dejarlo a
 * una clase, que es lo que permite encogerlas en móvil.
 */
export function Stars({
  value,
  size,
  className,
}: {
  value: number | null;
  size?: number;
  className?: string;
}) {
  const rating = value ?? 0;
  return (
    <span
      className={`stars${className ? ` ${className}` : ''}`}
      style={size ? { fontSize: size } : undefined}
      aria-label={`Nota: ${formatRating(value)} de 5`}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} fill={Math.min(1, Math.max(0, rating - i))} />
      ))}
    </span>
  );
}

interface InputProps {
  value: number | null;
  onChange: (value: number | null) => void;
}

/**
 * Estrellas editables. Cada estrella tiene dos zonas de clic —izquierda media,
 * derecha entera— que es la forma más directa de dar medias estrellas sin
 * depender de la posición exacta del ratón.
 */
export function StarInput({ value, onChange }: InputProps) {
  const rating = value ?? 0;

  const pick = (next: number) => {
    // Volver a pulsar la misma nota la quita: así se puede dejar sin puntuar.
    onChange(Math.abs(next - rating) < 1e-9 ? null : next);
  };

  return (
    <div className="row">
      <span className="stars stars--input">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="stars__star">
            <button
              type="button"
              className="stars__hit stars__hit--left"
              onClick={() => pick(i + 0.5)}
              aria-label={`Poner ${i + 0.5} estrellas`}
            />
            <button
              type="button"
              className="stars__hit stars__hit--right"
              onClick={() => pick(i + 1)}
              aria-label={`Poner ${i + 1} estrellas`}
            />
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
              <path d={STAR_PATH} />
            </svg>
            <span className="stars__fill" style={{ width: `${Math.min(1, Math.max(0, rating - i)) * 100}%` }}>
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d={STAR_PATH} />
              </svg>
            </span>
          </span>
        ))}
      </span>
      <span className="stars__value">{formatRating(value)}</span>
      {value !== null && (
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => onChange(null)}>
          Quitar nota
        </button>
      )}
    </div>
  );
}
