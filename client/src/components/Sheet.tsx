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

const ENFOCABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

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
    // El foco entra en el panel al abrirse y vuelve a donde estaba al cerrarse.
    // Antes se quedaba detrás: con el tabulador acababas recorriendo la
    // estantería tapada sin ver por dónde ibas.
    const previo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const marco = requestAnimationFrame(() => {
      if (hoja.current && !hoja.current.contains(document.activeElement)) hoja.current.focus({ preventScroll: true });
    });

    const alPulsarTecla = (event: KeyboardEvent) => {
      // Con varios paneles abiertos, sólo manda el de encima.
      const capas = document.querySelectorAll('.overlay');
      if (capas[capas.length - 1] !== capa.current) return;
      if (event.key === 'Escape') {
        cerrar.current();
        return;
      }
      if (event.key !== 'Tab' || !hoja.current) return;
      // El tabulador da la vuelta dentro del panel en vez de escaparse.
      const enfocables = [...hoja.current.querySelectorAll<HTMLElement>(ENFOCABLES)].filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      if (enfocables.length === 0) return;
      const primero = enfocables[0];
      const ultimo = enfocables[enfocables.length - 1];
      const dentro = hoja.current.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === primero || !dentro)) {
        event.preventDefault();
        ultimo.focus();
      } else if (!event.shiftKey && (document.activeElement === ultimo || !dentro)) {
        event.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener('keydown', alPulsarTecla);

    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Que el gesto de volver de Android cierre este panel en vez de salirse de
    // la aplicación. La coordinación entre paneles vive en sheetHistory.
    const cerrarPanel = abrirPanel(() => cerrar.current());

    return () => {
      cancelAnimationFrame(marco);
      if (previo && previo.isConnected) previo.focus({ preventScroll: true });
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
      <div
        className={`sheet${narrow ? ' sheet--narrow' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        tabIndex={-1}
        ref={hoja}
      >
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
