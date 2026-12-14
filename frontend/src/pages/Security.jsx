import { useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import PinForm from '../components/PinForm.jsx';
import { ErrorNote, Loading } from '../components/Status.jsx';

const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const shortAgent = (ua) => {
  const s = String(ua || '');
  const browser = /Edg\//.test(s) ? 'Edge' : /Chrome\//.test(s) ? 'Chrome' : /Firefox\//.test(s) ? 'Firefox' : /Safari\//.test(s) ? 'Safari' : 'Browser';
  const os = /Windows/.test(s) ? 'Windows' : /Android/.test(s) ? 'Android' : /iPhone|iPad/.test(s) ? 'iOS' : /Mac OS/.test(s) ? 'macOS' : /Linux/.test(s) ? 'Linux' : '';
  return `${browser}${os ? ` on ${os}` : ''}`;
};

export default function Security() {
  const { mode } = useApp();
  const [done, setDone] = useState('');
  return (
    <>
      <div className="page-head"><h2>Security</h2></div>
      <section className="card narrow">
        <h3>Change PIN</h3>
        {mode === 'cloud' && <p className="hint">Changing your PIN signs you out on all your other devices.</p>}
        <PinForm onDone={() => setDone('PIN changed.')} />
        {done && <div className="alert info" role="status">{done}</div>}
      </section>
      {mode === 'cloud' ? <CloudSecurity /> : (
        <section className="card narrow">
          <h3>Forgotten PIN</h3>
          <p className="hint">A local account has no recovery. The PIN is the encryption key, and nobody holds a copy of it.
            Keep your PIN safe and download an encrypted backup from Settings. Two-step login and device management are available for cloud accounts.</p>
        </section>
      )}
    </>
  );
}

function CloudSecurity() {
  const { store, user } = useApp();
  const sessions = useAsync(() => store.listSessions(), [store]);
  const history = useAsync(() => store.loginHistory(), [store]);
  const [err, setErr] = useState(null);

  async function act(fn, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;
    setErr(null);
    try { await fn(); sessions.reload(); } catch (e) { setErr(e); }
  }

  return (
    <>
      <TwoFactor />
      <section className="card">
        <div className="row between">
          <h3>Where you are signed in</h3>
          <button className="btn ghost" onClick={() => act(() => store.revokeOtherSessions(), 'Sign out every other device?')}>Sign out other devices</button>
        </div>
        <ErrorNote error={sessions.error || err} onRetry={sessions.reload} />
        {sessions.loading && !sessions.data ? <Loading /> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Device</th><th>Address</th><th>Signed in</th><th>Last active</th><th /></tr></thead>
            <tbody>
              {(sessions.data || []).map((s) => (
                <tr key={s.id}>
                  <td>{shortAgent(s.userAgent)} {s.current && <span className="badge ok">This device</span>}</td>
                  <td>{s.ip || ''}</td><td>{when(s.createdAt)}</td><td>{when(s.lastSeenAt)}</td>
                  <td className="actions">{!s.current && <button className="link danger" onClick={() => act(() => store.revokeSession(s.id))}>Sign out</button>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </section>
      <section className="card">
        <h3>Recent sign-in attempts</h3>
        <p className="hint">If you see attempts you do not recognise for {user.email}, change your PIN and turn on two-step login.</p>
        {history.loading && !history.data ? <Loading /> : (
          <div className="table-wrap"><table>
            <thead><tr><th>When</th><th>Result</th><th>Device</th><th>Address</th></tr></thead>
            <tbody>
              {(history.data || []).map((h, i) => (
                <tr key={i}>
                  <td>{when(h.time)}</td>
                  <td><span className={`badge ${h.success ? 'ok' : 'exceeded'}`}>{h.success ? 'Signed in' : 'Failed'}</span> {!h.success && h.reason ? <span className="muted small">{h.reason}</span> : null}</td>
                  <td>{shortAgent(h.userAgent)}</td><td>{h.ip || ''}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </section>
    </>
  );
}

function TwoFactor() {
  const { store, user } = useApp();
  const me = useAsync(() => store.me(), [store]);
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const enabled = me.data ? me.data.totpEnabled : false;
  const digits = (set) => (e) => set(e.target.value.replace(/\D/g, ''));

  async function run(fn) { setError(''); setMsg(''); try { await fn(); me.reload(); } catch (e) { setError(e.message); } }

  return (
    <section className="card narrow">
      <h3>Two-step sign-in {enabled && <span className="badge ok">On</span>}</h3>
      <p className="hint">Asks for a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy) after your PIN.
        Anyone who learns your PIN still cannot sign in without your phone.</p>
      {me.loading && !me.data ? <Loading /> : !enabled && !setup && (
        <button className="btn primary" onClick={() => run(async () => setSetup(await store.twoFactorSetup()))}>Set up two-step sign-in</button>
      )}
      {setup && !enabled && (
        <div className="form">
          <p>1. In your authenticator app choose <em>Add account</em>, then <em>Enter a setup key</em>.</p>
          <p>2. Account: <strong>{user.email}</strong>. Key (spaces do not matter):</p>
          <p><code className="keybox">{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</code></p>
          <p>3. Type the 6-digit code the app shows now:</p>
          <label>Code
            <input inputMode="numeric" maxLength={6} value={code} onChange={digits(setCode)} autoComplete="one-time-code" />
          </label>
          <div className="row">
            <button className="btn primary" onClick={() => run(async () => { await store.twoFactorEnable(code); setSetup(null); setCode(''); setMsg('Two-step sign-in is on.'); })}>Turn on</button>
            <button className="btn ghost" onClick={() => { setSetup(null); setCode(''); }}>Cancel</button>
          </div>
        </div>
      )}
      {enabled && (
        <div className="form">
          <p className="hint">To turn it off, enter your PIN and a current code.</p>
          <div className="grid2">
            <label>PIN<input type="password" inputMode="numeric" maxLength={8} value={pin} onChange={digits(setPin)} /></label>
            <label>Code<input inputMode="numeric" maxLength={6} value={code} onChange={digits(setCode)} /></label>
          </div>
          <button className="btn ghost danger" onClick={() => run(async () => { await store.twoFactorDisable(pin, code); setPin(''); setCode(''); setMsg('Two-step sign-in is off.'); })}>Turn off</button>
        </div>
      )}
      {error && <div className="alert error" role="alert">{error}</div>}
      {msg && <div className="alert info" role="status">{msg}</div>}
    </section>
  );
}
