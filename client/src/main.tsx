import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
// La tipografía va dentro de la app en vez de pedirla a Google: así se ve
// igual sin cobertura (la app funciona sin conexión) y no hay un parpadeo de
// letra al cargar.
import '@fontsource-variable/inter';
import './styles/theme.css';
import './styles/app.css';

const container = document.getElementById('root');
if (!container) throw new Error('Falta el contenedor #root');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// El service worker es lo que hace que la app se pueda instalar y que puedas
// mirar tu estantería sin cobertura. En desarrollo estorba (cachearía código
// viejo), así que sólo se registra en la versión compilada.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // Cuando entra una versión nueva del service worker, la página se recarga
  // una vez para que ya vaya con ella. Si no, la primera visita tras una
  // actualización seguía con el viejo y había que recargar a mano.
  const yaTeniaUno = Boolean(navigator.serviceWorker.controller);
  let recargada = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!yaTeniaUno || recargada) return;
    recargada = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('No se pudo registrar el service worker:', err);
    });
  });
}
