import { useEffect, useRef, useState } from 'react';
import { Archive, Check, Download, ImageIcon, ImageOff, KeyRound, LogOut, Monitor, Moon, Palette, Sun, Target, Upload, Zap } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import type { SettingsView } from '../lib/types';
import type { Tema } from '../App';
import { Sheet } from './Sheet';
import type { Notify } from './Toasts';

interface Field {
  key: string;
  label: string;
  /** Una línea debajo del campo: dónde se saca o qué hace. */
  help?: string;
  password?: boolean;
  /** Pasos numerados, para lo que no cabe en una línea de ayuda. */
  pasos?: string[];
}

/**
 * Las claves agrupadas por el servicio al que pertenecen. Antes eran siete
 * campos sueltos, cada uno con su párrafo y su botón de probar, y no se veía
 * de un vistazo qué estaba conectado y qué no.
 */
interface Servicio {
  /** El nombre con el que lo prueba el servidor y lo informa en `providers`. */
  id: 'steamgriddb' | 'steam' | 'playstation' | 'retroachievements' | 'igdb';
  nombre: string;
  descripcion: string;
  obligatorio?: boolean;
  campos: Field[];
}

const SERVICIOS: Servicio[] = [
  {
    id: 'steamgriddb',
    nombre: 'SteamGridDB',
    descripcion: 'Busca los juegos y trae sus carátulas, banners y logos.',
    obligatorio: true,
    campos: [
      {
        key: 'steamgriddbApiKey',
        label: 'Clave de API',
        help: 'Gratis en steamgriddb.com → Preferences → API.',
        password: true,
      },
    ],
  },
  {
    id: 'steam',
    nombre: 'Steam',
    descripcion: 'Los logros oficiales de tus juegos de PC, y cuáles tienes ya.',
    campos: [
      {
        key: 'steamApiKey',
        label: 'Clave de la Steam Web API',
        help: 'En steamcommunity.com/dev/apikey.',
        password: true,
      },
      {
        key: 'steamId',
        label: 'Tu SteamID64',
        help: 'Los 17 dígitos de tu perfil (steamid.io). El perfil debe tener «Detalles del juego» en público.',
      },
    ],
  },
  {
    id: 'playstation',
    nombre: 'PlayStation',
    descripcion:
      'Tus trofeos de PS3, PS4, PS5 y Vita. Sony no tiene API pública: en vez de una clave se pega el identificador ' +
      'de tu sesión, que caduca cada dos meses más o menos.',
    campos: [
      {
        key: 'playstationNpsso',
        label: 'NPSSO',
        pasos: [
          'Entra en playstation.com con tu cuenta.',
          'En la misma pestaña, abre https://ca.account.sony.com/api/v1/ssocookie',
          'Copia lo que sale entre comillas después de "npsso" y pégalo aquí.',
        ],
        password: true,
      },
    ],
  },
  {
    id: 'retroachievements',
    nombre: 'RetroAchievements',
    descripcion: 'Logros para las consolas de antes: de la NES a la PS2.',
    campos: [
      { key: 'retroAchievementsUsername', label: 'Usuario', help: 'Tal cual aparece en la web.' },
      {
        key: 'retroAchievementsApiKey',
        label: 'Web API Key',
        help: 'En retroachievements.org → Settings → Keys.',
        password: true,
      },
    ],
  },
  {
    id: 'igdb',
    nombre: 'IGDB (Twitch)',
    descripcion: 'Sabe en qué consolas salió cada juego, que es lo que rellena el menú al añadirlo.',
    campos: [
      { key: 'igdbClientId', label: 'Client ID', help: 'Regístrate en dev.twitch.tv/console/apps.', password: true },
      { key: 'igdbClientSecret', label: 'Client Secret', password: true },
    ],
  },
];

const TEMAS: { valor: Tema; nombre: string; Icono: typeof Sun }[] = [
  { valor: 'claro', nombre: 'Claro', Icono: Sun },
  { valor: 'oscuro', nombre: 'Oscuro', Icono: Moon },
  { valor: 'sistema', nombre: 'Sistema', Icono: Monitor },
];

export function SettingsSheet({
  onClose,
  onSaved,
  onLoggedOut,
  notify,
  tema,
  onTema,
}: {
  onClose: () => void;
  onSaved: () => void;
  onLoggedOut: () => void;
  notify: Notify;
  tema: Tema;
  onTema: (tema: Tema) => void;
}) {
  const [view, setView] = useState<SettingsView | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [miniaturas, setMiniaturas] = useState<'trabajando' | null>(null);
  // Porcentaje revisado de las imágenes, o `null` si no se está revisando.
  const [reparando, setReparando] = useState<number | null>(null);
  // Vacío = sin objetivo. Se guarda con el resto al darle a Guardar.
  const [objetivo, setObjetivo] = useState('');
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [currentPassword, setCurrentPassword] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api
      .settings()
      .then((datos) => {
        setView(datos);
        setObjetivo(datos.preferences.objetivoAnual > 0 ? String(datos.preferences.objetivoAnual) : '');
      })
      .catch((err: ApiError) => notify(err.message, 'bad'));
  }, [notify]);

  // El objetivo vive en su propio estado, así que tocarlo también cuenta como
  // un cambio pendiente de guardar.
  const objetivoGuardado = view ? (view.preferences.objetivoAnual > 0 ? String(view.preferences.objetivoAnual) : '') : '';
  const hayCambios = Object.keys(values).length > 0 || objetivo !== objetivoGuardado;

  async function save() {
    setSaving(true);
    try {
      // Sólo se mandan los campos que has tocado: así una clave enmascarada
      // no puede sobrescribir a la de verdad.
      const guardado = await api.saveSettings({ ...values, objetivoAnual: Number(objetivo) || 0 });
      setView(guardado);
      setObjetivo(guardado.preferences.objetivoAnual > 0 ? String(guardado.preferences.objetivoAnual) : '');
      setValues({});
      onSaved();
      notify('Ajustes guardados.', 'good');
    } catch (err) {
      notify((err as ApiError).message, 'bad');
    } finally {
      setSaving(false);
    }
  }

  async function test(provider: string) {
    setTesting(provider);
    try {
      const result = await api.testProvider(provider);
      setTestResults((current) => ({ ...current, [provider]: result }));
    } catch (err) {
      setTestResults((current) => ({ ...current, [provider]: { ok: false, message: (err as ApiError).message } }));
    } finally {
      setTesting(null);
    }
  }

  async function importBackup(file: File) {
    try {
      const parsed = JSON.parse(await file.text());
      const games = Array.isArray(parsed) ? parsed : parsed?.games;
      if (!Array.isArray(games)) throw new Error('Ese fichero no parece una copia de TrophyCase.');
      if (!confirm(`Se van a sustituir todos tus juegos por los ${games.length} del fichero. ¿Seguro?`)) return;
      const result = await api.importLibrary(games);
      notify(`Importados ${result.imported} juegos.`, 'good');
      onSaved();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo leer el fichero.', 'bad');
    }
  }

  return (
    <Sheet title="Ajustes" onClose={onClose} narrow>
      <div className="sheet__body">
        {/* El tema se aplica al momento y se recuerda en este dispositivo: no
            espera al botón de Guardar, que es para las claves. */}
        <h2 className="ajustes__seccion ajustes__seccion--primera">Apariencia</h2>
        <section className="card" style={{ marginBottom: 8 }}>
          <h3 className="card__title">
            <Palette aria-hidden /> Tema
          </h3>
          <div className="segmented segmented--ancho" role="group" aria-label="Tema">
            {TEMAS.map(({ valor, nombre, Icono }) => (
              <button
                key={valor}
                type="button"
                className="segmented__opcion"
                aria-pressed={tema === valor}
                onClick={() => onTema(valor)}
              >
                <Icono aria-hidden /> {nombre}
              </button>
            ))}
          </div>
        </section>

        {view === null && <span className="spinner" />}

        {view && (
          <>
            <h2 className="ajustes__seccion">Servicios</h2>
            <p className="muted" style={{ marginBottom: 14 }}>
              Las claves se guardan en tu propia base de datos y sólo se usan para hablar con cada servicio. Nunca se
              enseñan enteras.
            </p>

            <div className="servicios">
              {SERVICIOS.map((servicio) => {
                const conectado = view.providers[servicio.id];
                const resultado = testResults[servicio.id];
                return (
                  <section className="card servicio" key={servicio.id}>
                    <div className="servicio__cabeza">
                      <span className="servicio__nombre">{servicio.nombre}</span>
                      {servicio.obligatorio && <span className="pill">Imprescindible</span>}
                      <span className={`pill servicio__estado${conectado ? ' pill--ok' : ''}`}>
                        <span className={`status-dot${conectado ? ' status-dot--on' : ''}`} />
                        {conectado ? 'Configurado' : 'Sin configurar'}
                      </span>
                    </div>
                    <p className="servicio__ayuda">{servicio.descripcion}</p>

                    {servicio.campos.map((field) => {
                      const stored = String(view.credentials[field.key] ?? '');
                      const fromEnv = Boolean(view.credentials[`${field.key}FromEnv`]);
                      return (
                        <label className="setting" key={field.key}>
                          <span className="setting__label">{field.label}</span>
                          {field.pasos && (
                            <ol className="setting__pasos">
                              {field.pasos.map((paso) => (
                                <li key={paso}>{paso}</li>
                              ))}
                            </ol>
                          )}
                          <input
                            type={field.password ? 'password' : 'text'}
                            value={values[field.key] ?? ''}
                            placeholder={stored || 'Sin configurar'}
                            autoComplete="off"
                            spellCheck={false}
                            onChange={(event) =>
                              setValues((current) => ({ ...current, [field.key]: event.target.value }))
                            }
                          />
                          {(field.help || fromEnv) && (
                            <span className="setting__help">
                              {field.help}
                              {fromEnv && ' Ahora mismo se usa el valor del fichero .env.'}
                            </span>
                          )}
                        </label>
                      );
                    })}

                    <div className="servicio__prueba">
                      <button
                        type="button"
                        className="btn btn--sm"
                        disabled={testing !== null || !conectado}
                        title={conectado ? '' : 'Guarda primero la clave'}
                        onClick={() => void test(servicio.id)}
                      >
                        {testing === servicio.id ? <span className="spinner" /> : <Zap aria-hidden />} Probar conexión
                      </button>
                      {resultado && (
                        <span
                          className="servicio__resultado"
                          style={{ color: resultado.ok ? 'var(--good)' : 'var(--bad)' }}
                        >
                          {resultado.message}
                        </span>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>

            <h2 className="ajustes__seccion">Tu estantería</h2>

            <div className="servicios">
              <section className="card">
                <h3 className="card__title">
                  <Target aria-hidden /> Objetivo del año
                </h3>
                <p className="setting__help" style={{ marginBottom: 12 }}>
                  Cuántos juegos quieres pasarte este año. Sale como una barra arriba de la estantería. Vacío o 0, sin
                  objetivo.
                </p>
                <div className="row">
                  <input
                    type="number"
                    min={0}
                    max={999}
                    inputMode="numeric"
                    value={objetivo}
                    placeholder="—"
                    aria-label="Juegos al año"
                    style={{ maxWidth: 110 }}
                    onChange={(event) => setObjetivo(event.target.value)}
                  />
                  <span className="muted">juegos al año</span>
                </div>
              </section>

              <section className="card">
                <h3 className="card__title">
                  <ImageIcon aria-hidden /> Miniaturas de las carátulas
                </h3>
                <p className="setting__help" style={{ marginBottom: 12 }}>
                  La estantería usa versiones pequeñas de las carátulas para ir más rápida. Los juegos que añadiste antes
                  de que existieran siguen usando la grande: esto les busca la suya.
                </p>
                <button
                  type="button"
                  className="btn btn--sm"
                  disabled={miniaturas === 'trabajando'}
                  onClick={() => {
                    setMiniaturas('trabajando');
                    api
                      .fillThumbs()
                      .then((r) => {
                        setMiniaturas(null);
                        for (const aviso of r.avisos) notify(aviso, 'bad');
                        notify(
                          r.hechas === 0 && r.quedan === 0
                            ? 'Todas las carátulas tenían ya su miniatura.'
                            : `${r.hechas} miniaturas traídas${r.quedan > 0 ? `, quedan ${r.quedan}: dale otra vez.` : '.'}`,
                          'good',
                        );
                      })
                      .catch((err: ApiError) => {
                        setMiniaturas(null);
                        notify(err.message, 'bad');
                      });
                  }}
                >
                  {miniaturas === 'trabajando' ? <span className="spinner" /> : <Download aria-hidden />} Traer las que
                  falten
                </button>
              </section>

              <section className="card">
                <h3 className="card__title">
                  <ImageOff aria-hidden /> Imágenes rotas
                </h3>
                <p className="setting__help" style={{ marginBottom: 12 }}>
                  En SteamGridDB los autores pueden borrar o cambiar sus imágenes, y entonces la que tenías deja de
                  cargar. Esto revisa todas y cambia las que ya no existen por otras del mismo juego.
                </p>
                <button
                  type="button"
                  className="btn btn--sm"
                  disabled={reparando !== null}
                  onClick={async () => {
                    setReparando(0);
                    let desde = 0;
                    let arregladas = 0;
                    const juegos: string[] = [];
                    try {
                      // Por tandas: en la nube cada petición tiene su límite de tiempo.
                      for (;;) {
                        const r = await api.repararTodasLasImagenes(desde);
                        arregladas += r.arregladas;
                        juegos.push(...r.juegos);
                        setReparando(r.siguiente + r.quedan > 0 ? Math.round((r.siguiente / (r.siguiente + r.quedan)) * 100) : 100);
                        if (r.quedan === 0 || r.revisados === 0) break;
                        desde = r.siguiente;
                      }
                      notify(
                        arregladas === 0
                          ? 'Todas las imágenes están bien.'
                          : `${arregladas} ${arregladas === 1 ? 'imagen arreglada' : 'imágenes arregladas'}: ${juegos.slice(0, 3).join(', ')}${juegos.length > 3 ? ` y ${juegos.length - 3} más` : ''}.`,
                        'good',
                      );
                      if (arregladas > 0) onSaved();
                    } catch (err) {
                      notify((err as ApiError).message, 'bad');
                    } finally {
                      setReparando(null);
                    }
                  }}
                >
                  {reparando !== null ? (
                    <>
                      <span className="spinner" /> Revisando… {reparando}&nbsp;%
                    </>
                  ) : (
                    <>
                      <ImageOff aria-hidden /> Revisar imágenes
                    </>
                  )}
                </button>
              </section>
            </div>

            <h2 className="ajustes__seccion">Cuenta</h2>

            <div className="servicios">
              <section className="card">
                <h3 className="card__title">
                  <KeyRound aria-hidden /> Contraseña
                </h3>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    api
                      .changePassword(currentPassword, nextPassword)
                      .then(() => {
                        setCurrentPassword('');
                        setNextPassword('');
                        notify('Contraseña cambiada.', 'good');
                      })
                      .catch((err: ApiError) => notify(err.message, 'bad'));
                  }}
                >
                  <label className="setting">
                    <span className="setting__label">Actual</span>
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(event) => setCurrentPassword(event.target.value)}
                    />
                  </label>
                  <label className="setting">
                    <span className="setting__label">Nueva</span>
                    <input
                      type="password"
                      autoComplete="new-password"
                      placeholder="Al menos 8 caracteres"
                      value={nextPassword}
                      onChange={(event) => setNextPassword(event.target.value)}
                    />
                  </label>
                  <div className="row row--wrap">
                    <button
                      type="submit"
                      className="btn btn--sm"
                      disabled={!currentPassword || nextPassword.length < 8}
                    >
                      Cambiar contraseña
                    </button>
                    <div className="spacer" />
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => {
                        api.logout().finally(onLoggedOut);
                      }}
                    >
                      <LogOut aria-hidden /> Cerrar sesión
                    </button>
                  </div>
                </form>
              </section>

              <section className="card">
                <h3 className="card__title">
                  <Archive aria-hidden /> Copia de seguridad
                </h3>
                <p className="setting__help" style={{ marginBottom: 12 }}>
                  Toda la biblioteca en un fichero. Importar uno sustituye lo que hay.
                </p>
                <div className="row row--wrap">
                  <a className="btn btn--sm" href={api.exportUrl} download>
                    <Download aria-hidden /> Exportar
                  </a>
                  <button type="button" className="btn btn--sm" onClick={() => fileInput.current?.click()}>
                    <Upload aria-hidden /> Importar
                  </button>
                  <input
                    ref={fileInput}
                    type="file"
                    accept="application/json"
                    hidden
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (file) void importBackup(file);
                    }}
                  />
                </div>
              </section>
            </div>
          </>
        )}
      </div>

      <footer className="sheet__foot">
        <div className="spacer" />
        <button type="button" className="btn" onClick={onClose}>
          Cerrar
        </button>
        <button type="button" className="btn btn--primary" onClick={() => void save()} disabled={saving || !hayCambios}>
          {saving ? <span className="spinner" /> : <Check aria-hidden />} Guardar
        </button>
      </footer>
    </Sheet>
  );
}
