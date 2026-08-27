import { createApp, errorHandler } from '../server/app.js';

/**
 * Punto de entrada en Vercel: cualquier petición a /api/... acaba aquí por la
 * reescritura declarada en vercel.json. Los estáticos de la PWA los sirve
 * Vercel directamente desde `dist`, sin pasar por Node.
 *
 * La reescritura no cambia la URL que ve la función: Express sigue enrutando
 * por /api/loquesea, igual que en local.
 *
 * La aplicación se construye una vez por instancia; las que se reutilizan en
 * caliente se saltan la creación del esquema y responden al instante.
 */
let appPromise = null;

export default async function handler(req, res) {
  // Red de seguridad: según cómo llegue la petición, la ruta puede venir sin el
  // prefijo. Express enruta por /api/..., así que se lo devolvemos.
  if (!req.url?.startsWith('/api')) {
    req.url = `/api${!req.url || req.url === '/' ? '' : req.url}`;
  }

  try {
    appPromise ??= createApp().then((app) => {
      app.use(errorHandler);
      return app;
    });
    const app = await appPromise;
    return app(req, res);
  } catch (err) {
    // Si ni siquiera se pudo construir la app (base de datos mal configurada,
    // por ejemplo), hay que decirlo en vez de devolver un 500 mudo.
    appPromise = null;
    console.error('[arranque]', err);
    res.status(500).json({
      error: 'El servidor no pudo arrancar. Revisa TURSO_DATABASE_URL y TURSO_AUTH_TOKEN.',
    });
  }
}
