import { useState } from 'react';
import { useApp } from '../context/AppContext.jsx';

/** Current PIN + new PIN (twice). Used on the Security page and for the forced change after an admin reset. */
export default function PinForm({ onDone, submitLabel = 'Change PIN' }) {
  const { changePin, mode } = useApp();
  const [cur, setCur] = useState('');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const digits = (set) => (e) => set(e.target.value.replace(/\D/g, ''));

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!cur) return setError('Enter your current PIN');
    if (!/^\d{4,8}$/.test(a)) return setError('New PIN must be 4 to 8 digits');
    if (a !== b) return setError('The two new PINs do not match');
    if (a === cur) return setError('The new PIN must be different from the current one');
    setBusy(true);
    try {
      await changePin(cur, a);
      setCur(''); setA(''); setB('');
      if (onDone) onDone();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <label>Current PIN
        <input type="password" inputMode="numeric" maxLength={8} value={cur} onChange={digits(setCur)} autoComplete="current-password" />
      </label>
      <label>New PIN (4 to 8 digits)
        <input type="password" inputMode="numeric" maxLength={8} value={a} onChange={digits(setA)} autoComplete="new-password" />
      </label>
      <label>Repeat new PIN
        <input type="password" inputMode="numeric" maxLength={8} value={b} onChange={digits(setB)} autoComplete="new-password" />
      </label>
      {mode === 'local' && <p className="hint">Your data is encrypted again with the new PIN. This can take a few seconds. You will be signed out afterwards.</p>}
      {error && <div className="alert error" role="alert">{error}</div>}
      <button className="btn primary" disabled={busy}>{busy ? 'Please wait...' : submitLabel}</button>
    </form>
  );
}
