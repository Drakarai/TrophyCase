import { useEffect, type ReactNode } from 'react';

interface Props {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  narrow?: boolean;
  headExtra?: ReactNode;
  bare?: boolean;
}

/** Panel superpuesto. Se cierra con Escape o pinchando fuera. */
export function Sheet({ title, onClose, children, narrow, headExtra, bare }: Props) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return (
    <div
      className="overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={`sheet${narrow ? ' sheet--narrow' : ''}`} role="dialog" aria-modal="true">
        {!bare && (
          <header className="sheet__head">
            <h2 className="sheet__title">{title}</h2>
            {headExtra}
            <button type="button" className="btn btn--icon sheet__close" onClick={onClose} aria-label="Cerrar">
              ✕
            </button>
          </header>
        )}
        {children}
      </div>
    </div>
  );
}
