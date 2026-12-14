import { useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { cloudLogin, cloudRegister, cloudVerifyTwoFactor, createCloudStore } from '../lib/cloudStore.js';
import { loginLocal, registerLocal } from '../lib/localAuth.js';

const LABELS = { categories: 'categories', accounts: 'accounts', budgets: 'budgets', transactions: 'transactions', transfers: 'transfers', recurring: 'recurring items', goals: 'goals', rules: 'rules' };

function summarize(r) {
  const parts = Object.entries(LABELS).filter(([k]) => r[k]).map(([k, l]) => `${r[k]} ${l}`);
  return `${parts.length ? `Added ${parts.join(', ')}.` : 'Nothing new to add.'}${r.skipped ? ` Skipped ${r.skipped} that were already there.` : ''}`;
}

/**
 * Copies this account's data to the other storage (local to cloud, or cloud to local). The original stays where it is.
 * Safe to repeat: items already present on the other side are skipped.
 */
export default function MoveData() {
  const { mode, store, getDb } = useApp();
  const toCloud = mode === 'local';
  const [open, setOpen] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [name, setName] = useState('');
  const [isNew, setIsNew] = useState(false);
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');

  async function finish(target) {
    setResult(summarize(await target.importAll(await store.exportAll())));
    setOpen(false); setPin(''); setCode(''); setChallenge('');
  }

  async function go(e) {
    e.preventDefault();
    setError(''); setResult(''); setBusy(true);
    try {
      if (toCloud) {
        if (challenge) {
          const data = await cloudVerifyTwoFactor(challenge, code);
          await finish(createCloudStore(data.token));
        } else {
          const data = isNew ? await cloudRegister(name.trim() || identifier.trim(), identifier.trim(), pin) : await cloudLogin(identifier.trim(), pin);
          if (data.twoFactorRequired) { setChallenge(data.challengeToken); return; }
          if (data.mustChangePin) throw new Error('That account must change its PIN first. Sign in to it once, then try again.');
          await finish(createCloudStore(data.token));
        }
      } else {
        const db = await getDb();
        const { store: target } = isNew
          ? await registerLocal(db, { username: identifier, name, pin })
          : await loginLocal(db, { username: identifier, pin });
        await finish(target);
      }
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <section className="card narrow">
      <h3>{toCloud ? 'Copy my data to the cloud' : 'Copy my data to this device'}</h3>
      <p className="hint">
        {toCloud
          ? 'Copies your categories, transactions, budgets, accounts, recurring items, goals and rules into a cloud account. Your local data stays as it is. Receipt photos are not copied.'
          : 'Copies everything into a local account on this device, encrypted with that account\'s PIN. Your cloud data stays as it is. Receipt photos and shared groups are not copied.'}
        {' '}Running it again only adds what is new.
      </p>
      {!open ? <button className="btn primary" onClick={() => { setOpen(true); setResult(''); setError(''); }}>Start</button> : (
        <form className="form" onSubmit={go} noValidate>
          {challenge ? (
            <label>Two-step code for that cloud account
              <input inputMode="numeric" maxLength={6} value={code} autoFocus onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            </label>
          ) : (
            <>
              <label className="check"><input type="checkbox" checked={isNew} onChange={(e) => setIsNew(e.target.checked)} /> Create a new {toCloud ? 'cloud' : 'local'} account for it</label>
              {isNew && <label>Name<input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} /></label>}
              <label>{toCloud ? 'Cloud account email' : 'Local username'}
                <input type={toCloud ? 'email' : 'text'} value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoCapitalize="none" maxLength={150} />
              </label>
              <label>PIN {isNew && '(4 to 8 digits)'}
                <input type="password" inputMode="numeric" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
              </label>
            </>
          )}
          {error && <div className="alert error" role="alert">{error}</div>}
          <div className="row end">
            <button type="button" className="btn ghost" onClick={() => { setOpen(false); setChallenge(''); }}>Cancel</button>
            <button className="btn primary" disabled={busy}>{busy ? 'Copying...' : 'Copy data'}</button>
          </div>
        </form>
      )}
      {result && <div className="alert info" role="status">{result}</div>}
    </section>
  );
}
