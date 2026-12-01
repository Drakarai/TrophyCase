import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useCierreDeslizando } from '../lib/gestos';
import { abrirPanel } from '../lib/sheetHistory';

interface Props {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  narrow?: boolean;
  headExtra?: ReactNode;
  bare?: boolean;
  /** Desactiva el cierre arrastrando: para paneles donde hay algo a medias
   *  que se perdería con un tirón sin querer. */
  sinArrastre?: boolean;
}

/** Panel superpuesto. Se cierra con Escape, pinchando fuera, o con el gesto de
 *  volver del móvil. */
export function Sheet({ title, onClose, children, narrow, headExtra, bare, sinArrastre }: Props) {
  // `onClose` suele ser una función nueva en cada render. Guardarla en una
  // referencia deja que el efecto de abajo se ejecute una sola vez: si se
  // repitiera, apilaría una entrada de historial por render.
  const cerrar = useRef(onClose);
  cerrar.current = onClose;

  const capa = useRef<HTMLDivElement>(null);
  const hoja = useRef<HTMLDivElement>(null);
  useCierreDeslizando({ capa, panel: hoja, onClose, activo: !sinArrastre });

  useEffect(() => {
    const alPulsarTecla = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cerrar.current();
    };
    document.addEventListener('keydown', alPulsarTecla);

    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Que el gesto de volver de Android cierre este panel en vez de salirse de
    // la aplicación. La coordinación entre paneles vive en sheetHistory.
    const cerrarPanel = abrirPanel(() => cerrar.current());

    return () => {
      document.removeEventListener('keydown', alPulsarTecla);
      document.body.style.overflow = overflowPrevio;
      cerrarPanel();
    };
  }, []);

  return (
    <div
      className="overlay"
      ref={capa}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={`sheet${narrow ? ' sheet--narrow' : ''}`} role="dialog" aria-modal="true" ref={hoja}>
        {/* Sólo se ve en el móvil: avisa de que el panel se puede tirar hacia
            abajo para cerrarlo. */}
        {!sinArrastre && <span className="sheet__tirador" aria-hidden="true" />}
        {!bare && (
          <header className="sheet__head">
            <h2 className="sheet__title">{title}</h2>
            {headExtra}
            <button type="button" className="btn btn--icon sheet__close" onClick={onClose} aria-label="Cerrar">
              <X />
            </button>
          </header>
        )}
        {children}
      </div>
    </div>
  );
}
