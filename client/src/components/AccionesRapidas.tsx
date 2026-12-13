import { useEffect, useRef, type ReactNode } from 'react';
import { Bookmark, ChevronRight, Gamepad2, Repeat2, Square, Star, StarOff, Trophy } from 'lucide-react';
import { useCierreDeslizando } from '../lib/gestos';
import { abrirPanel } from '../lib/sheetHistory';
import type { Game, Platform } from '../lib/types';
import { img } from '../lib/imagen';

interface Props {
  game: Game;
  platform: Platform | undefined;
  onClose: () => void;
  /** Abrir la ficha completa. */
  onOpen: (game: Game) => void;
  /** Guardar un cambio suelto y avisar de lo que se hizo. */
  onPatch: (game: Game, patch: Record<string, unknown>, mensaje: string) => void;
}

/** Cuánto se ignora el fondo tras abrirse, en ms. */
const GRACIA_TRAS_ABRIR = 400;

interface Accion {
  clave: string;
  icono: ReactNode;
  texto: string;
  hacer: () => void;
}

/**
 * El menú que sale al dejar el dedo sobre una baldosa. Son las tres o cuatro
 * cosas que se hacen a diario —marcar favorito, mover de estado— sin tener que
 * abrir la ficha, esperar a que cargue y volver.
 */
export function AccionesRapidas({ game, platform, onClose, onOpen, onPatch }: Props) {
  const cerrar = useRef(onClose);
  cerrar.current = onClose;

  const capa = useRef<HTMLDivElement>(null);
  const hoja = useRef<HTMLDivElement>(null);
  useCierreDeslizando({ capa, panel: hoja, onClose });

  /**
   * El menú lo abre una pulsación larga, y esa pulsación termina con el dedo
   * levantándose donde estaba la baldosa, que para entonces ya está tapada por
   * este fondo. Ese clic llegaría aquí como «has pinchado fuera» y lo cerraría
   * al instante: el gesto que abre algo no puede cerrarlo, así que durante un
   * momento no se hace caso al fondo.
   */
  const abiertoEn = useRef(Date.now());
  const reciente = () => Date.now() - abiertoEn.current < GRACIA_TRAS_ABRIR;

  useEffect(() => {
    const alPulsarTecla = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') cerrar.current();
    };
    document.addEventListener('keydown', alPulsarTecla);
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const cerrarPanel = abrirPanel(() => cerrar.current());
    return () => {
      document.removeEventListener('keydown', alPulsarTecla);
      document.body.style.overflow = overflowPrevio;
      cerrarPanel();
    };
  }, []);

  const hoy = new Date();

  const acciones: Accion[] = [];

  acciones.push(
    game.favorite
      ? {
          clave: 'quitar-favorito',
          icono: <StarOff />,
          texto: 'Quitar de favoritos',
          hacer: () => onPatch(game, { favorite: false }, `«${game.title}» ya no es favorito.`),
        }
      : {
          clave: 'favorito',
          icono: <Star />,
          texto: 'Marcar como favorito',
          hacer: () => onPatch(game, { favorite: true }, `«${game.title}» a favoritos.`),
        },
  );

  // Un juego pasado no «vuelve a jugarse»: se rejuega, y eso no le quita su
  // sitio en la estantería. Volver al estado de jugando sí, y para eso está su
  // botón en la ficha.
  if (game.status === 'beaten') {
    acciones.push(
      game.replayingOn
        ? {
            clave: 'dejar-rejugar',
            icono: <Square />,
            texto: 'Ya no lo estoy rejugando',
            hacer: () => onPatch(game, { replayingOn: null }, `«${game.title}» ya no consta como rejugada.`),
          }
        : {
            clave: 'rejugar',
            icono: <Repeat2 />,
            texto: `Lo estoy rejugando (${platform?.name ?? game.platform})`,
            hacer: () =>
              onPatch(game, { replayingOn: game.platform }, `«${game.title}» consta como rejugada en curso.`),
          },
    );
  } else if (game.status !== 'playing') {
    acciones.push({
      clave: 'jugando',
      icono: <Gamepad2 />,
      texto: 'Lo estoy jugando',
      hacer: () => onPatch(game, { status: 'playing' }, `«${game.title}» a «ahora jugando».`),
    });
  }

  if (game.status !== 'beaten') {
    acciones.push({
      clave: 'pasado',
      icono: <Trophy />,
      // Un pendiente que se marca aquí no tiene año todavía: se le pone hoy,
      // que es lo que casi siempre acierta, y en la ficha se corrige.
      texto: `Me lo he pasado (${hoy.getFullYear()})`,
      hacer: () =>
        onPatch(
          game,
          { status: 'beaten', year: hoy.getFullYear(), beatenAt: hoy.toISOString().slice(0, 10) },
          `«${game.title}» a la estantería de ${hoy.getFullYear()}.`,
        ),
    });
  }

  if (game.status !== 'pending') {
    acciones.push({
      clave: 'pendiente',
      icono: <Bookmark />,
      texto: 'Moverlo a pendientes',
      hacer: () => onPatch(game, { status: 'pending' }, `«${game.title}» a pendientes.`),
    });
  }

  acciones.push({
    clave: 'ficha',
    icono: <ChevronRight />,
    texto: 'Abrir la ficha',
    hacer: () => onOpen(game),
  });

  return (
    <div
      className="overlay overlay--acciones"
      ref={capa}
      onMouseDown={(evento) => {
        if (reciente()) return;
        if (evento.target === evento.currentTarget) onClose();
      }}
    >
      <div className="acciones" role="dialog" aria-modal="true" aria-label={`Acciones de ${game.title}`} ref={hoja}>
        <span className="sheet__tirador" aria-hidden="true" />

        <div className="acciones__cabecera">
          {game.art.grid && <img className="acciones__cara" src={img(game.art.grid)} alt="" />}
          <div className="acciones__quien">
            <p className="acciones__titulo">{game.title}</p>
            <p className="acciones__pie">
              {platform?.name ?? game.platform}
              {game.status === 'beaten' && game.year !== null && ` · ${game.year}`}
              {game.replayingOn && ' · rejugando'}
              {game.status === 'beaten' && game.year === null && ' · año desconocido'}
              {game.status === 'playing' && ' · ahora jugando'}
              {game.status === 'pending' && ' · pendiente'}
            </p>
          </div>
        </div>

        <div className="acciones__lista">
          {acciones.map((accion) => (
            <button
              key={accion.clave}
              type="button"
              className="acciones__boton"
              onClick={() => {
                accion.hacer();
                onClose();
              }}
            >
              <span className="acciones__icono">{accion.icono}</span>
              {accion.texto}
            </button>
          ))}
        </div>

        <button type="button" className="btn acciones__cancelar" onClick={onClose}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
