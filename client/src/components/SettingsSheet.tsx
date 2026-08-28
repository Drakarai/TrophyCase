import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../lib/api';
import type { SettingsView } from '../lib/types';
import { Sheet } from './Sheet';
import type { Notify } from './Toasts';

interface Field {
  key: string;
  label: string;
  help: string;
  provider?: string;
  password?: boolean;
  /** Pasos numerados, para lo que no cabe en una línea de ayuda. */
  pasos?: string[];
}

const FIELDS: Field[] = [
  {
    key: 'steamgriddbApiKey',
    label: 'Clave de SteamGridDB',
    help: 'Imprescindible: es la que busca los juegos y trae las carátulas. Gratis en steamgriddb.com → Preferences → API.',
    provider: 'steamgriddb',
    password: true,
  },
  {
    key: 'steamApiKey',
    label: 'Clave de la Steam Web API',
    help: 'Opcional. Trae los logros oficiales de los juegos de Steam. La sacas en steamcommunity.com/dev/apikey.',
    provider: 'steam',
    password: true,
  },
  {
    key: 'steamId',
    label: 'Tu SteamID64',
    help: 'Opcional. Los 17 dígitos de tu perfil (steamid.io). Con esto TrophyCase marca solo los logros que ya tienes. El perfil debe tener «Detalles del juego» en público.',
  },
  {
    key: 'retroAchievementsUsername',
    label: 'Usuario de RetroAchievements',
    help: 'Opcional. Tu nombre de usuario tal cual aparece en la web.',
  },
  {
    key: 'retroAchievementsApiKey',
    label: 'Web API Key de RetroAchievements',
    help: 'Opcional. Está en retroachievements.org → Settings → Keys. Es la que da los logros de consolas retro.',
    provider: 'retroachievements',
    password: true,
  },
  {
    key: 'playstationNpsso',
    label: 'NPSSO de PlayStation',
    help:
      'Opcional. Trae tus trofeos de PS3, PS4, PS5 y Vita con su progreso real. Sony no tiene una API pública, ' +
      'así que en vez de una clave hay que pegar el identificador de tu sesión. Caduca cada dos meses más o menos: ' +
      'cuando deje de funcionar, repite estos pasos y pégalo otra vez.',
    pasos: [
      'Entra en playstation.com y inicia sesión con tu cuenta.',
      'En la misma pestaña, abre https://ca.account.sony.com/api/v1/ssocookie',
      'Verás algo como {"npsso":"abc123..."}. Copia lo de dentro de las comillas y pégalo aquí.',
    ],
    provider: 'playstation',
    password: true,
  },
  {
    key: 'igdbClientId',
    label: 'Client ID de IGDB (Twitch)',
    help: 'Opcional pero recomendable: es lo que sabe en qué consolas salió cada juego. Regístrate en dev.twitch.tv/console/apps.',
    password: true,
  },
  {
    key: 'igdbClientSecret',
    label: 'Client Secret de IGDB (Twitch)',
    help: 'La otra mitad de las credenciales de IGDB.',
    provider: 'igdb',
    password: true,
  },
];

export function SettingsSheet({
  onClose,
  onSaved,
  onLoggedOut,
  notify,
}: {
  onClose: () => void;
  onSaved: () => void;
  onLoggedOut: () => void;
  notify: Notify;
}) {
  const [view, setView] = useState<SettingsView | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [miniaturas, setMiniaturas] = useState<'trabajando' | null>(null);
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
        <p className="muted" style={{ marginBottom: 16 }}>
          Las claves se guardan en <code>data/settings.json</code>, en tu propio ordenador. No salen de ahí salvo para
          hablar con cada servicio.
        </p>

        {view === null && <span className="spinner" />}

        {view &&
          FIELDS.map((field) => {
            const stored = String(view.credentials[field.key] ?? '');
            const fromEnv = Boolean(view.credentials[`${field.key}FromEnv`]);
            const result = field.provider ? testResults[field.provider] : undefined;
            const active = field.provider
              ? view.providers[field.provider as keyof typeof view.providers]
              : Boolean(stored);
            return (
              <div className="setting" key={field.key}>
                <span className="setting__label">
                  <span className={`status-dot${active ? ' status-dot--on' : ''}`} />
                  {field.label}
                </span>
                <p className="setting__help">
                  {field.help}
                  {fromEnv && ' · Ahora mismo se está usando el valor del fichero .env.'}
                </p>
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
                  placeholder={stored || 'sin configurar'}
                  autoComplete="off"
                  onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                />
                {field.provider && (
                  <div className="row" style={{ marginTop: 7 }}>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      disabled={testing !== null}
                      onClick={() => void test(field.provider!)}
                    >
                      {testing === field.provider ? <span className="spinner" /> : '⚡'} Probar conexión
                    </button>
                    {result && (
                      <span className="muted" style={{ color: result.ok ? 'var(--good)' : 'var(--bad)' }}>
                        {result.message}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}

        {view && (
          <div className="card" style={{ marginTop: 18 }}>
            <div className="card__title">Objetivo del año</div>
            <p className="setting__help" style={{ marginBottom: 10 }}>
              Cuántos juegos quieres pasarte este año. Sale como una barra arriba de la estantería, con una marca de
              por dónde tocaría ir a estas alturas. Déjalo en blanco o en 0 para no tener objetivo.
            </p>
            <div className="row">
              <div className="field" style={{ maxWidth: 140 }}>
                <span>🎯</span>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={objetivo}
                  placeholder="sin objetivo"
                  onChange={(event) => setObjetivo(event.target.value)}
                />
              </div>
              <span className="muted">juegos al año</span>
            </div>
          </div>
        )}

        <div className="card" style={{ marginTop: 18 }}>
          <div className="card__title">Miniaturas de las carátulas</div>
          <p className="setting__help" style={{ marginBottom: 10 }}>
            La estantería pinta las carátulas pequeñas, así que se guarda también una miniatura de cada una: en el
            móvil se nota mucho al desplazar. Los juegos que añadiste antes siguen usando la carátula grande; esto
            les busca la suya. Se puede repetir si quedan.
          </p>
          <div className="row">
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
              {miniaturas === 'trabajando' ? <span className="spinner" /> : '🖼️'} Traer las que falten
            </button>
          </div>
        </div>

        <div className="card" style={{ marginTop: 18 }}>
          <div className="card__title">Tu cuenta</div>
          <p className="muted" style={{ marginBottom: 10 }}>
            La contraseña con la que entras desde el PC y el móvil.
          </p>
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
            <div className="setting" style={{ marginBottom: 10 }}>
              <input
                type="password"
                autoComplete="current-password"
                placeholder="Contraseña actual"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
              />
            </div>
            <div className="setting" style={{ marginBottom: 10 }}>
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Contraseña nueva (mínimo 8)"
                value={nextPassword}
                onChange={(event) => setNextPassword(event.target.value)}
              />
            </div>
            <div className="row row--wrap">
              <button type="submit" className="btn btn--sm" disabled={!currentPassword || nextPassword.length < 8}>
                Cambiar contraseña
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  api.logout().finally(onLoggedOut);
                }}
              >
                Cerrar sesión
              </button>
            </div>
          </form>
        </div>

        <div className="card" style={{ marginTop: 18 }}>
          <div className="card__title">Copia de seguridad</div>
          <div className="row row--wrap">
            <a className="btn btn--sm" href={api.exportUrl} download>
              ⬇ Exportar biblioteca
            </a>
            <button type="button" className="btn btn--sm" onClick={() => fileInput.current?.click()}>
              ⬆ Importar biblioteca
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
        </div>
      </div>

      <footer className="sheet__head" style={{ borderTop: '1px solid var(--chrome-border)', borderBottom: 'none' }}>
        <div className="spacer" />
        <button type="button" className="btn" onClick={onClose}>
          Cerrar
        </button>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => void save()}
          disabled={saving || !hayCambios}
        >
          {saving ? <span className="spinner" /> : '💾'} Guardar
        </button>
      </footer>
    </Sheet>
  );
}
