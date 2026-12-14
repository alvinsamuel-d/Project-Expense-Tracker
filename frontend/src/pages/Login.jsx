import { HeroArt } from '../components/Art.jsx';
import { useRef, useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { importBackup } from '../lib/localAuth.js';
import { cloudForgotPin, cloudResetPin } from '../lib/cloudStore.js';

function readResetToken() {
  try { return new URLSearchParams(window.location.search).get('reset') || ''; } catch { return ''; }
}
function clearResetToken() {
  try { window.history.replaceState(null, '', window.location.pathname); } catch { /* ignore */ }
}

export default function Login() {
  const { signIn, register, startDemo, notice, getDb, verifyTwoFactor } = useApp();
  const [mode, setMode] = useState('cloud');        // where the data lives: cloud (server) or local (this browser)
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const [view, setView] = useState(() => (readResetToken() ? 'reset' : 'signin')); // signin | twofactor | forgot | reset
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newPin2, setNewPin2] = useState('');

  const idLabel = mode === 'cloud' ? 'Email' : 'Username';

  async function run(fn) {
    setError(''); setInfo(''); setBusy(true);
    try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  const submit = (e) => {
    e.preventDefault();
    if (!identifier.trim() || !pin) return setError(`${idLabel} and PIN are required`);
    if (isRegister && !/^\d{4,8}$/.test(pin)) return setError('PIN must be 4 to 8 digits');
    return run(async () => {
      if (isRegister) {
        await register({ mode, name: name.trim() || identifier.trim(), identifier: identifier.trim(), pin });
        return;
      }
      const r = await signIn({ mode, identifier: identifier.trim(), pin });
      if (r && r.twoFactor) { setChallenge(r.twoFactor); setCode(''); setView('twofactor'); }
    });
  };

  const submitCode = (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code from your authenticator app');
    return run(async () => {
      try { await verifyTwoFactor(challenge, code); } catch (err) {
        if (err.status === 401) { setView('signin'); setPin(''); }
        throw err;
      }
    });
  };

  const submitForgot = (e) => {
    e.preventDefault();
    if (!identifier.trim()) return setError('Enter your email');
    return run(async () => {
      await cloudForgotPin(identifier.trim());
      setInfo('If that email has an account, a reset link has been sent. It works for 30 minutes.');
    });
  };

  const submitReset = (e) => {
    e.preventDefault();
    if (!/^\d{4,8}$/.test(newPin)) return setError('PIN must be 4 to 8 digits');
    if (newPin !== newPin2) return setError('The two PINs do not match');
    return run(async () => {
      await cloudResetPin(readResetToken(), newPin);
      clearResetToken();
      setNewPin(''); setNewPin2(''); setMode('cloud'); setView('signin');
      setInfo('PIN changed. Sign in with your new PIN.');
    });
  };

  const restore = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    run(async () => {
      let bundle;
      try { bundle = JSON.parse(await file.text()); } catch { throw new Error('This is not a valid backup file'); }
      const db = await getDb();
      try {
        const r = await importBackup(db, bundle);
        setInfo(`Restored account '${r.username}'. Sign in with its PIN.`);
        setMode('local'); setIsRegister(false); setIdentifier(r.username);
      } catch (err) {
        if (err.code === 'EXISTS' && window.confirm(`${err.message}. Replace it with the backup?`)) {
          const r = await importBackup(db, bundle, { overwrite: true });
          setInfo(`Replaced account '${r.username}'. Sign in with its PIN.`);
          setMode('local'); setIsRegister(false); setIdentifier(r.username);
        } else if (err.code !== 'EXISTS') throw err;
      }
    });
  };

  return (
    <div className="login-wrap">
      <div className="card login">
        <div className="loginhero"><HeroArt /><h1>Expense Tracker</h1><p>Money Manager: expenses, income and budgets in one place</p></div>
        <h1 className="sr-only">Expense Tracker</h1>
        <p className="muted">Track cash, card and UPI spending. Your data stays private.</p>

        <div className="segmented" role="group" aria-label="Where to store your data">
          <button type="button" className={mode === 'cloud' ? 'active' : ''} onClick={() => { setMode('cloud'); setError(''); }}>Cloud storage</button>
          <button type="button" className={mode === 'local' ? 'active' : ''} onClick={() => { setMode('local'); setError(''); }}>Local (this device)</button>
        </div>
        <p className="hint">
          {mode === 'cloud'
            ? 'Saved on the server in an encrypted database. Use it from any device.'
            : 'Saved only in this browser, encrypted with your PIN. Nothing is sent to the server. If you forget the PIN the data cannot be recovered.'}
        </p>

        {notice && <div className="alert info">{notice}</div>}

        {view === 'twofactor' && (
          <form className="form" onSubmit={submitCode} noValidate>
            <h3>Two-step sign-in</h3>
            <label>Code from your authenticator app
              <input inputMode="numeric" pattern="[0-9]*" maxLength={6} value={code} autoFocus autoComplete="one-time-code"
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            </label>
            {error && <div className="alert error" role="alert">{error}</div>}
            <button className="btn primary wide" disabled={busy}>{busy ? 'Please wait...' : 'Verify'}</button>
            <button type="button" className="link" onClick={() => { setView('signin'); setError(''); setPin(''); }}>Back</button>
          </form>
        )}

        {view === 'forgot' && (
          <form className="form" onSubmit={submitForgot} noValidate>
            <h3>Forgot your PIN?</h3>
            {mode === 'local' ? (
              <>
                <div className="alert info">
                  A local account cannot be recovered without its PIN. The PIN is what unlocks the encryption, and nobody, including us,
                  holds a copy. If you have a backup file you can restore it, but it also needs the PIN it was made with.
                  Otherwise the only option is to create a new local account.
                </div>
                <button type="button" className="link" onClick={() => { setView('signin'); setIsRegister(true); setError(''); }}>Create a new local account</button>
              </>
            ) : (
              <>
                <p className="hint">Enter your account email. If it exists we send a link to choose a new PIN. An administrator can also reset it for you.</p>
                <label>Email
                  <input type="email" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" maxLength={150} />
                </label>
                {error && <div className="alert error" role="alert">{error}</div>}
                {info && <div className="alert info" role="status">{info}</div>}
                <button className="btn primary wide" disabled={busy}>{busy ? 'Please wait...' : 'Send reset link'}</button>
              </>
            )}
            <button type="button" className="link" onClick={() => { setView('signin'); setError(''); setInfo(''); }}>Back to sign in</button>
          </form>
        )}

        {view === 'reset' && (
          <form className="form" onSubmit={submitReset} noValidate>
            <h3>Choose a new PIN</h3>
            <label>New PIN (4 to 8 digits)
              <input type="password" inputMode="numeric" maxLength={8} value={newPin} autoComplete="new-password" onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))} />
            </label>
            <label>Repeat the new PIN
              <input type="password" inputMode="numeric" maxLength={8} value={newPin2} autoComplete="new-password" onChange={(e) => setNewPin2(e.target.value.replace(/\D/g, ''))} />
            </label>
            {error && <div className="alert error" role="alert">{error}</div>}
            <button className="btn primary wide" disabled={busy}>{busy ? 'Please wait...' : 'Save new PIN'}</button>
            <button type="button" className="link" onClick={() => { clearResetToken(); setView('signin'); setError(''); }}>Cancel</button>
          </form>
        )}

        {view === 'signin' && (<>
        <form className="form" onSubmit={submit} noValidate>
          {isRegister && (
            <label>Your name
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" />
            </label>
          )}
          <label>{idLabel}
            <input type={mode === 'cloud' ? 'email' : 'text'} value={identifier} onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="username" autoCapitalize="none" maxLength={150} />
          </label>
          <label>PIN {isRegister && <span className="muted">(4 to 8 digits; 6 or more is safer)</span>}
            <input type="password" inputMode="numeric" pattern="[0-9]*" maxLength={8} value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} autoComplete={isRegister ? 'new-password' : 'current-password'} />
          </label>
          {error && <div className="alert error" role="alert">{error}</div>}
          {info && <div className="alert info" role="status">{info}</div>}
          <button className="btn primary wide" disabled={busy}>{busy ? 'Please wait...' : isRegister ? 'Create account' : 'Sign in'}</button>
        </form>
        {isRegister && mode === 'local' && (
          <div className="alert info">Remember this PIN. It is the encryption key for your data, so a forgotten PIN cannot be recovered or reset.</div>
        )}

        <div className="row between">
          <button className="link" onClick={() => { setIsRegister(!isRegister); setError(''); }}>
            {isRegister ? 'I already have an account' : 'Create an account'}
          </button>
          {!isRegister && <button className="link" onClick={() => { setView('forgot'); setError(''); setInfo(''); }}>Forgot PIN?</button>}
          {mode === 'local' && (
            <>
              <button className="link" onClick={() => fileRef.current && fileRef.current.click()}>Restore from backup file</button>
              <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={restore} />
            </>
          )}
        </div>

        <hr />
        <button className="btn ghost wide" disabled={busy} onClick={() => run(() => startDemo(mode))}>
          Try demo user (sample data)
        </button>
        <p className="hint">
          {mode === 'cloud'
            ? 'Cloud demo signs in as demo@expense.app (PIN 1234). It exists when the backend runs with the dev profile.'
            : 'Local demo creates a "demo" account on this device with sample data (PIN 1234).'}
        </p>
        </>)}
      </div>
    </div>
  );
}
