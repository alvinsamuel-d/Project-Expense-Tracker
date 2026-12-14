import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAsync } from '../lib/useAsync.js';
import MoveData from '../components/MoveData.jsx';
import { useApp } from '../context/AppContext.jsx';
import { deleteLocalAccount, exportBackup } from '../lib/localAuth.js';
import { download } from '../lib/download.js';

export default function Settings() {
  const { mode, user, store, privacy, setPrivacy, autoLock, setAutoLock, getDb, logout } = useApp();
  const rules = useAsync(() => store.listRules(), [store]);
  const reminders = useAsync(() => store.reminderStatus(), [store]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function backup() {
    setError(''); setMsg('');
    try {
      const bundle = await exportBackup(await getDb(), user.email);
      download(new Blob([JSON.stringify(bundle)], { type: 'application/json' }), `expense-tracker-backup-${user.email}.json`);
      setMsg('Backup downloaded. It is encrypted: you need your PIN to open it. Keep it somewhere safe.');
    } catch (e) { setError(e.message); }
  }

  async function plainExport() {
    if (!window.confirm('This file is NOT encrypted: anyone who gets it can read all your transactions. Download it anyway?')) return;
    setError(''); setMsg('');
    try {
      download(new Blob([JSON.stringify(await store.exportAll(), null, 2)], { type: 'application/json' }), `expense-tracker-data-${new Date().toISOString().slice(0, 10)}.json`);
    } catch (e) { setError(e.message); }
  }

  async function toggleReminders(value) {
    setError(''); setMsg('');
    try { await store.setReminders(value); reminders.reload(); setMsg(value ? 'Reminder emails are on.' : 'Reminder emails are off.'); } catch (e) { setError(e.message); }
  }

  async function testReminder() {
    setError(''); setMsg('');
    try { await store.testReminder(); setMsg('Test reminder sent. If email is not set up on the server, it is only written to the backend log.'); } catch (e) { setError(e.message); }
  }

  async function removeRule(id) {
    try { await store.deleteRule(id); rules.reload(); } catch (e) { setError(e.message); }
  }

  async function wipe() {
    if (!window.confirm('Permanently delete ALL data of this local account from this device? This cannot be undone.')) return;
    try { await deleteLocalAccount(await getDb(), user.email); logout('Local account deleted.'); } catch (e) { setError(e.message); }
  }

  return (
    <>
      <div className="page-head"><h2>Settings</h2></div>
      <section className="card narrow">
        <h3>Privacy</h3>
        <label className="check"><input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} /> Privacy mode: hide all amounts on screen</label>
        <label className="check"><input type="checkbox" checked={autoLock} onChange={(e) => setAutoLock(e.target.checked)} /> Sign out automatically after 5 minutes of inactivity</label>
      </section>

      <section className="card narrow">
        <h3>Where your data is stored</h3>
        {mode === 'cloud' ? (
          <>
            <p><span className="pill cloud">Cloud</span> Your account <strong>{user.email}</strong> is stored on the server.</p>
            <p className="hint">Amounts and notes are encrypted (AES-256-GCM) before they are written to the database. Your PIN is stored only as a BCrypt hash.
              To keep data only on this device, sign out and choose "Local (this device)" when signing in.</p>
          </>
        ) : (
          <>
            <p><span className="pill local">Local</span> Your data is stored only in this browser, encrypted with a key made from your PIN.</p>
            <p className="hint">Clearing browser data or losing the PIN means losing the data. Download a backup file regularly. Backups are encrypted too.</p>
            <div className="row">
              <button className="btn primary" onClick={backup}>Download encrypted backup</button>
              <button className="btn ghost danger" onClick={wipe}>Delete local account</button>
            </div>
          </>
        )}
        {msg && <div className="alert info" role="status">{msg}</div>}
        {error && <div className="alert error" role="alert">{error}</div>}
      </section>

      <section className="card narrow">
        <h3>Security</h3>
        <p className="hint">Change your PIN{mode === 'cloud' ? ', turn on two-step sign-in, see where you are signed in' : ''} on the <Link to="/security">Security page</Link>.</p>
        {mode === 'cloud' && (
          <p className="hint"><strong>Backups:</strong> the server keeps a daily backup of the database. Ask your administrator how long backups are kept and how to restore one.
            You can also download a copy of your own data below.</p>
        )}
        <button className="btn ghost" onClick={plainExport}>Download my data (readable file)</button>
      </section>

      <section className="card narrow">
        <h3>Monthly reminders</h3>
        <p className="hint">At the start of every month the app reminds you to set your budget and update your account balances (the banner at the top of each page).</p>
        {mode === 'cloud' ? (
          <>
            <label className="check"><input type="checkbox" checked={reminders.data ? reminders.data.enabled : true} onChange={(e) => toggleReminders(e.target.checked)} /> Also email me: on the 1st of each month, and a nudge from the 4th if my budget is still empty or nothing was recorded for a week</label>
            <button className="btn ghost" onClick={testReminder}>Send me a test reminder</button>
            <p className="hint">Emails go to {user.email}. The server needs email set up (see the README); until then reminders only appear in the app.</p>
          </>
        ) : (
          <p className="hint">Email reminders need a cloud account, because a local account never contacts the server. In local mode you get the in-app banner only.</p>
        )}
      </section>

      <MoveData />

      <section className="card narrow">
        <h3>Learned categories</h3>
        <p className="hint">When you change a category while importing messages, the app remembers the merchant. Remove a rule here if it learned something wrong.</p>
        {(rules.data || []).length === 0 ? <p className="muted">Nothing learned yet.</p> : (
          <ul className="list">
            {rules.data.map((r) => (
              <li key={r.id} className="catrow"><span className="grow">{r.keyword} &rarr; {r.category}</span><button className="link danger" onClick={() => removeRule(r.id)}>Remove</button></li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
