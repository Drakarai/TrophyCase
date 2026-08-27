import { useState } from 'react';
import { api, ApiError } from '../lib/api';

interface Props {
  hasAccount: boolean;
  onDone: () => void;
}

/**
 * Puerta de entrada. Si es la primera vez, pide crear una contraseña; si no,
 * la pide para entrar. En cuanto la app deja de vivir sólo en tu ordenador
 * esto deja de ser opcional.
 */
export function AuthGate({ hasAccount, onDone }: Props) {
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setup = !hasAccount;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (setup && password !== repeat) {
      setError('Las dos contraseñas no coinciden.');
      return;
    }
    setBusy(true);
    try {
      if (setup) await api.setup(password);
      else await api.login(password);
      onDone();
    } catch (err) {
      setError((err as ApiError).message);
      setBusy(false);
    }
  }

  return (
    <div className="gate">
      <form className="gate__card" onSubmit={submit}>
        <div className="gate__mark">🏆</div>
        <h1 className="gate__title">TrophyCase</h1>
        <p className="gate__sub">
          {setup
            ? 'Primer arranque. Elige una contraseña: es lo único que protege tu biblioteca y tus claves de API.'
            : 'Introduce tu contraseña para entrar.'}
        </p>

        <label className="setting" style={{ marginBottom: setup ? 14 : 18 }}>
          <span className="setting__label">Contraseña</span>
          <input
            type="password"
            autoFocus
            autoComplete={setup ? 'new-password' : 'current-password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={setup ? 'Al menos 8 caracteres' : ''}
          />
        </label>

        {setup && (
          <label className="setting" style={{ marginBottom: 18 }}>
            <span className="setting__label">Repítela</span>
            <input
              type="password"
              autoComplete="new-password"
              value={repeat}
              onChange={(event) => setRepeat(event.target.value)}
            />
          </label>
        )}

        {error && <div className="note note--bad" style={{ marginBottom: 14 }}>{error}</div>}

        <button type="submit" className="btn btn--primary gate__submit" disabled={busy || password.length === 0}>
          {busy ? <span className="spinner" /> : setup ? '🔒' : '🎮'} {setup ? 'Crear contraseña' : 'Entrar'}
        </button>

        {setup && (
          <p className="muted" style={{ marginTop: 14, textAlign: 'center' }}>
            No hay forma de recuperarla: apúntala en tu gestor de contraseñas.
          </p>
        )}
      </form>
    </div>
  );
}
