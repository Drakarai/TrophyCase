/**
 * Historial de los paneles superpuestos.
 *
 * En Android, dentro de la app instalada, el gesto de volver cerraría la
 * aplicación entera. Para evitarlo, cada panel mete una entrada de historial de
 * mentira al abrirse y la retira al cerrarse, de modo que ese gesto cierre sólo
 * el panel.
 *
 * Lo delicado es que `history.back()` es asíncrono. Si cada panel se apañara
 * por su cuenta, al encadenar dos —cerrar el asistente y abrir a la vez la
 * ficha del juego recién creado— el `back()` del primero llegaría cuando el
 * segundo ya está montado y lo cerraría de golpe. Por eso todo pasa por aquí:
 * se lleva la cuenta de los retrocesos que provocamos nosotros para poder
 * distinguirlos de los que hace la persona.
 */

interface Panel {
  cerrar: () => void;
}

const pila: Panel[] = [];

/** Retrocesos lanzados por la app y que, por tanto, no hay que interpretar. */
let retrocesosPropios = 0;

let instalado = false;

function instalarEscucha() {
  if (instalado) return;
  instalado = true;
  window.addEventListener('popstate', () => {
    if (retrocesosPropios > 0) {
      retrocesosPropios -= 1;
      return;
    }
    pila.pop()?.cerrar();
  });
}

/**
 * Registra un panel abierto. Devuelve la función que hay que llamar al
 * cerrarlo.
 *
 * @param cerrar qué hacer cuando el gesto de volver cierre este panel
 */
export function abrirPanel(cerrar: () => void): () => void {
  instalarEscucha();
  const panel: Panel = { cerrar };
  pila.push(panel);
  window.history.pushState({ trophycaseSheet: true }, '');

  return () => {
    const posicion = pila.indexOf(panel);
    // Si ya no está en la pila, lo cerró el gesto de volver y el navegador ya
    // ha retirado su entrada: no hay nada que deshacer.
    if (posicion === -1) return;
    pila.splice(posicion, 1);
    retrocesosPropios += 1;
    window.history.back();
  };
}
