import {
  useCallback,
  useEffect,
  useRef,
  type MouseEvent as MouseEventReact,
  type RefObject,
  type TouchEvent as TouchEventReact,
} from 'react';

/** El mismo punto de corte que usa la hoja de estilos para «esto es un móvil». */
export const CONSULTA_MOVIL = '(max-width: 760px)';

export const esMovil = () => window.matchMedia(CONSULTA_MOVIL).matches;

/**
 * Un toque de vibración para acompañar un gesto que no tiene botón que se
 * hunda. No todos los navegadores la tienen y algunos la prohíben sin
 * interacción previa: si falla, no pasa nada.
 */
export function vibrar(ms = 12) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* el móvil no quiere vibrar; el gesto funciona igual */
  }
}

const UMBRAL_CIERRE = 130; // px arrastrados a partir de los cuales se cierra
const HOLGURA = 14; // px antes de decidir si el gesto es de cierre o de leer
const VELOCIDAD_CIERRE = 0.5; // px/ms: un tirón corto pero rápido también cierra
const ELASTICO = 210; // a partir de aquí el panel acompaña sólo a medias

/** El panel acompaña al dedo, pero cada vez menos: cuesta pasarse de largo. */
function conElastico(recorrido: number) {
  return recorrido <= ELASTICO ? recorrido : ELASTICO + (recorrido - ELASTICO) * 0.4;
}

interface OpcionesDeslizar {
  /** La capa que se desplaza (la de fuera). */
  capa: RefObject<HTMLElement | null>;
  /** El panel que se arrastra (el de dentro). */
  panel: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** Por omisión sí. */
  activo?: boolean;
}

/**
 * Cerrar un panel arrastrándolo hacia abajo, como el resto de aplicaciones del
 * móvil. Sólo entra en juego cuando el contenido está arriba del todo: si no,
 * el mismo gesto es el de seguir leyendo hacia arriba.
 */
export function useCierreDeslizando({ capa, panel, onClose, activo = true }: OpcionesDeslizar) {
  const cerrar = useRef(onClose);
  cerrar.current = onClose;

  useEffect(() => {
    const fuera = capa.current;
    const hoja = panel.current;
    if (!fuera || !hoja) return;
    if (!activo || !esMovil()) return;

    let x0 = 0;
    let y0 = 0;
    let t0 = 0;
    let siguiendo = false; // el dedo bajó estando arriba del todo
    let arrastrando = false; // ya se ha decidido que el gesto es de cierre
    let recorrido = 0;
    let salida = 0; // temporizador del cierre animado

    const pintar = (avance: number) => {
      hoja.style.transform = `translateY(${conElastico(avance)}px)`;
      fuera.style.opacity = String(1 - Math.min(avance / 700, 0.35));
    };

    const limpiar = () => {
      hoja.style.transition = '';
      hoja.style.transform = '';
      fuera.style.opacity = '';
    };

    const alEmpezar = (evento: TouchEvent) => {
      if (evento.touches.length !== 1) return;
      if (fuera.scrollTop > 0) return;
      const objetivo = evento.target as HTMLElement | null;
      // Escribir, elegir de una lista o mover un carrusel son gestos suyos.
      if (objetivo?.closest('input, textarea, select, [data-sin-cierre]')) return;
      const dedo = evento.touches[0];
      x0 = dedo.clientX;
      y0 = dedo.clientY;
      t0 = evento.timeStamp;
      siguiendo = true;
      arrastrando = false;
      recorrido = 0;
    };

    const alMover = (evento: TouchEvent) => {
      if (!siguiendo || evento.touches.length !== 1) return;
      const dedo = evento.touches[0];
      const dy = dedo.clientY - y0;
      const dx = dedo.clientX - x0;

      if (!arrastrando) {
        // Hacia arriba o en diagonal no es este gesto, y una vez descartado no
        // se vuelve a mirar hasta que el dedo se levante.
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) {
          siguiendo = false;
          return;
        }
        if (dy < HOLGURA) return;
        arrastrando = true;
        hoja.style.transition = 'none';
      }

      recorrido = Math.max(dy - HOLGURA, 0);
      pintar(recorrido);
      // Sin esto Android intenta recargar la página con el mismo tirón.
      if (evento.cancelable) evento.preventDefault();
    };

    const alSoltar = (evento: TouchEvent) => {
      if (!siguiendo) return;
      siguiendo = false;
      if (!arrastrando) return;
      arrastrando = false;

      const velocidad = recorrido / Math.max(evento.timeStamp - t0, 1);
      hoja.style.transition = 'transform 0.2s ease-out';
      if (recorrido > UMBRAL_CIERRE || velocidad > VELOCIDAD_CIERRE) {
        hoja.style.transform = `translateY(${fuera.clientHeight}px)`;
        fuera.style.opacity = '0';
        vibrar(8);
        salida = window.setTimeout(() => cerrar.current(), 170);
      } else {
        pintar(0);
      }
    };

    const alCancelar = () => {
      siguiendo = false;
      if (!arrastrando) return;
      arrastrando = false;
      hoja.style.transition = 'transform 0.2s ease-out';
      pintar(0);
    };

    fuera.addEventListener('touchstart', alEmpezar, { passive: true });
    fuera.addEventListener('touchmove', alMover, { passive: false });
    fuera.addEventListener('touchend', alSoltar, { passive: true });
    fuera.addEventListener('touchcancel', alCancelar, { passive: true });

    return () => {
      window.clearTimeout(salida);
      fuera.removeEventListener('touchstart', alEmpezar);
      fuera.removeEventListener('touchmove', alMover);
      fuera.removeEventListener('touchend', alSoltar);
      fuera.removeEventListener('touchcancel', alCancelar);
      limpiar();
    };
  }, [capa, panel, activo]);
}

const ESPERA_LARGA = 480; // ms de dedo quieto para que cuente como pulsación larga
const MOVIMIENTO_MAXIMO = 10; // px: si el dedo viaja más, estabas desplazando
const VIDA_DEL_CLIC = 700; // ms que se espera al clic que sigue a la pulsación larga

/**
 * Pulsación larga sobre una baldosa. Devuelve los manejadores que hay que
 * repartir por el botón y un `consumido()` para que el toque que abre el menú
 * no abra además la ficha.
 */
export function usePulsacionLarga(accion: (() => void) | undefined) {
  const temporizador = useRef(0);
  const origen = useRef({ x: 0, y: 0 });
  /** Cuándo se abrió el menú, para descartar el clic que viene detrás. */
  const disparadaEn = useRef(0);

  const cancelar = useCallback(() => {
    window.clearTimeout(temporizador.current);
    temporizador.current = 0;
  }, []);

  useEffect(() => cancelar, [cancelar]);

  const alEmpezar = (evento: TouchEventReact) => {
    if (!accion || evento.touches.length !== 1) return;
    const dedo = evento.touches[0];
    origen.current = { x: dedo.clientX, y: dedo.clientY };
    disparadaEn.current = 0;
    cancelar();
    temporizador.current = window.setTimeout(() => {
      disparadaEn.current = Date.now();
      vibrar(14);
      accion();
    }, ESPERA_LARGA);
  };

  const alMover = (evento: TouchEventReact) => {
    if (!temporizador.current) return;
    const dedo = evento.touches[0];
    const lejos =
      Math.abs(dedo.clientX - origen.current.x) > MOVIMIENTO_MAXIMO ||
      Math.abs(dedo.clientY - origen.current.y) > MOVIMIENTO_MAXIMO;
    if (lejos) cancelar();
  };

  return {
    props: {
      onTouchStart: alEmpezar,
      onTouchMove: alMover,
      onTouchEnd: cancelar,
      onTouchCancel: cancelar,
      // En el escritorio el equivalente es el botón derecho.
      // El botón derecho no genera un clic detrás, así que no hay nada que
      // descartar después.
      onContextMenu: (evento: MouseEventReact) => {
        if (!accion) return;
        evento.preventDefault();
        accion();
      },
    },
    /**
     * `true` si este toque ya abrió el menú: el clic que viene detrás sobra.
     * Caduca sola porque no siempre llega: si el menú tapa la baldosa antes de
     * que el dedo se levante, el navegador no llega a mandar el clic, y sin
     * caducidad se comería el toque siguiente.
     */
    consumido: () => {
      if (Date.now() - disparadaEn.current > VIDA_DEL_CLIC) return false;
      disparadaEn.current = 0;
      return true;
    },
  };
}
