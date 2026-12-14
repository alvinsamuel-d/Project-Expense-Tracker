import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { Modal } from '../components/ui.jsx';
import { Empty, ErrorNote, Loading } from '../components/Status.jsx';

const TABS = [['overview', 'Overview'], ['users', 'Users'], ['activity', 'Activity']];

export default function Admin() {
  const { store } = useApp();
  const [tab, setTab] = useState('overview');
  const [toast, setToast] = useState(null);
  const [tempPin, setTempPin] = useState(null); // { email, pin, created }
  const stats = useAsync(() => store.adminStats(), [store]);
  const users = useAsync(() => store.listUsers(), [store]);
  const audit = useAsync(() => store.auditLog(0, 100), [store]);

  const refresh = () => { stats.reload(); users.reload(); audit.reload(); };
  const say = (text) => { setToast(text); setTimeout(() => setToast(null), 3500); };

  return (
    <>
      <div className="page-head"><h2>Admin portal</h2>
        <div className="segmented">{TABS.map(([k, l]) => <button key={k} type="button" className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      </div>
      {toast && <div className="alert info" role="status">{toast}</div>}
      {tempPin && (
        <div className="alert warn" role="status">
          {tempPin.created ? 'Account created.' : 'PIN reset.'} Temporary PIN for <strong>{tempPin.email}</strong>: <code className="keybox">{tempPin.pin}</code><br />
          Share it privately. It is shown only once and must be changed at the next sign-in.
          <button className="link" onClick={() => setTempPin(null)}>Hide</button>
        </div>
      )}
      {tab === 'overview' && <Overview stats={stats} audit={audit} go={setTab} onRun={async () => { try { const r = await store.runReminders(); say(`Reminder job ran: ${r.sent} email(s) sent.`); audit.reload(); } catch (e) { say(e.message); } }} />}
      {tab === 'users' && <Users users={users} onChange={refresh} setTempPin={setTempPin} say={say} />}
      {tab === 'activity' && <Activity audit={audit} />}
    </>
  );
}

function Overview({ stats, audit, go, onRun }) {
  const s = stats.data;
  const tiles = s ? [
    ['Users', s.totalUsers, ''], ['Active', s.activeUsers, 'pos'], ['Blocked', s.blockedUsers, s.blockedUsers ? 'neg' : ''],
    ['Admins', s.admins, ''], ['New (30 days)', s.newLast30Days, ''], ['Two-step on', s.twoStepUsers, ''],
    ['Transactions', s.totalTransactions, ''], ['Signed-in sessions', s.openSessions, ''],
  ] : [];
  return (
    <>
      <ErrorNote error={stats.error} onRetry={stats.reload} />
      {stats.loading && !s ? <Loading /> : (
        <div className="cards tiles">{tiles.map(([l, v, c]) => <button key={l} type="button" className="card stat tile" onClick={() => go('users')}><span>{l}</span><strong className={c}>{v}</strong></button>)}</div>
      )}
      <div className="grid-charts">
        <section className="card">
          <h3>Quick actions</h3>
          <div className="actions-col">
            <button className="btn primary" onClick={() => go('users')}>Manage users</button>
            <button className="btn ghost" onClick={onRun}>Send monthly reminders now</button>
          </div>
          <p className="hint">Admins see counts only. Amounts and notes are encrypted and are never shown here.</p>
        </section>
        <section className="card">
          <h3>Latest activity</h3>
          {(audit.data?.content || []).slice(0, 6).map((a) => (
            <div key={a.id} className="feed"><span>{a.action.replace(/_/g, ' ').toLowerCase()}{a.targetEmail ? ` · ${a.targetEmail}` : ''}</span><span className="muted small">{new Date(a.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span></div>
          ))}
          {!audit.data?.content?.length && <Empty>No activity yet.</Empty>}
          <button className="link" onClick={() => go('activity')}>See all</button>
        </section>
      </div>
    </>
  );
}

function Users({ users, onChange, setTempPin, say }) {
  const { store, user: me } = useApp();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(null); // user whose panel is open
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState(null);

  const rows = useMemo(() => (users.data || []).filter((u) => {
    const text = `${u.name} ${u.email}`.toLowerCase();
    if (q && !text.includes(q.toLowerCase())) return false;
    if (filter === 'blocked') return !u.active;
    if (filter === 'admin') return u.role === 'ADMIN';
    if (filter === 'locked') return u.locked;
    return true;
  }), [users.data, q, filter]);

  async function run(fn, doneText, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;
    setErr(null);
    try { await fn(); onChange(); if (doneText) say(doneText); setOpen(null); } catch (e) { setErr(e); }
  }

  return (
    <>
      <div className="toolbar">
        <input className="grow" type="search" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="segmented small">{[['all', 'All'], ['admin', 'Admins'], ['blocked', 'Blocked'], ['locked', 'Locked']].map(([k, l]) => <button key={k} type="button" className={filter === k ? 'active' : ''} onClick={() => setFilter(k)}>{l}</button>)}</div>
        <button className="btn primary" onClick={() => setCreating(true)}>+ Add user</button>
      </div>
      <ErrorNote error={users.error || err} onRetry={users.reload} />
      {users.loading && !users.data ? <Loading /> : rows.length === 0 ? <Empty>No users match.</Empty> : (
        <ul className="userlist">
          {rows.map((u) => (
            <li key={u.id} className="card usercard">
              <button type="button" className="userhead" onClick={() => setOpen(open === u.id ? null : u.id)} aria-expanded={open === u.id}>
                <span className="avatar">{(u.name || '?').slice(0, 1).toUpperCase()}</span>
                <span className="grow"><strong>{u.name}</strong><br /><span className="muted small">{u.email}</span></span>
                {u.role === 'ADMIN' && <span className="badge ok">Admin</span>}
                {!u.active && <span className="badge exceeded">Blocked</span>}
                {u.locked && <span className="badge warn">Locked</span>}
                <span className="chev">{open === u.id ? '▴' : '▾'}</span>
              </button>
              {open === u.id && (
                <div className="userbody">
                  <div className="facts">
                    <span>Joined <strong>{String(u.createdAt).slice(0, 10)}</strong></span>
                    <span>Entries <strong>{u.transactions}</strong></span>
                    <span>Signed in on <strong>{u.openSessions}</strong> device(s)</span>
                    <span>Two-step <strong>{u.totpEnabled ? 'On' : 'Off'}</strong></span>
                    {u.mustChangePin && <span className="warn">Must choose a new PIN</span>}
                  </div>
                  {u.email === me.email ? <p className="hint">This is you. Your own account can only be managed from Settings and Security.</p> : (
                    <div className="actions-row">
                      {u.role !== 'ADMIN' && (u.active
                        ? <button className="btn ghost" onClick={() => run(() => store.blockUser(u.id), 'User blocked and signed out.', `Block ${u.email}? They are signed out and cannot sign in until unblocked.`)}>Block</button>
                        : <button className="btn ghost" onClick={() => run(() => store.unblockUser(u.id), 'User unblocked.')}>Unblock</button>)}
                      {u.locked && u.role !== 'ADMIN' && <button className="btn ghost" onClick={() => run(() => store.unlockUser(u.id), 'Account unlocked.')}>Unlock</button>}
                      {u.role !== 'ADMIN' && <>
                        <button className="btn ghost" onClick={() => run(async () => { const r = await store.resetUserPin(u.id); setTempPin({ email: u.email, pin: r.temporaryPin }); }, null, `Reset the PIN of ${u.email}? They must choose a new one at the next sign-in.`)}>Reset PIN</button>
                        <button className="btn ghost" onClick={() => run(() => store.signOutUser(u.id), 'Signed out everywhere.')}>Sign out everywhere</button>
                      </>}
                      <button className="btn ghost" onClick={() => run(() => store.setUserRole(u.id, u.role !== 'ADMIN'), u.role === 'ADMIN' ? 'Now a normal user.' : 'Now an admin.', u.role === 'ADMIN' ? `Make ${u.email} a normal user?` : `Make ${u.email} an admin? They will see this portal.`)}>{u.role === 'ADMIN' ? 'Remove admin' : 'Make admin'}</button>
                      {u.role !== 'ADMIN' && <button className="btn danger ghost" onClick={() => run(() => store.deleteUser(u.id), 'User deleted.', `Delete ${u.email} and ALL of their data? This cannot be undone.`)}>Delete user</button>}
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {creating && <CreateUser onClose={() => setCreating(false)} onCreated={(r) => { setCreating(false); setTempPin({ email: r.user.email, pin: r.temporaryPin, created: true }); onChange(); }} />}
    </>
  );
}

function CreateUser({ onClose, onCreated }) {
  const { store } = useApp();
  const [f, setF] = useState({ name: '', email: '', role: 'USER' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setErr(null); setBusy(true);
    try { onCreated(await store.createUser(f)); } catch (x) { setErr(x); setBusy(false); }
  }
  return (
    <Modal title="Add user" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <ErrorNote error={err} />
        <label>Name<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></label>
        <label>Email or username<input required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <div className="chips">{[['USER', 'User'], ['ADMIN', 'Admin']].map(([k, l]) => <button key={k} type="button" className={`chip ${f.role === k ? 'on' : ''}`} onClick={() => setF({ ...f, role: k })}>{l}</button>)}</div>
        <p className="hint">A temporary PIN is generated and shown once. The person must set their own PIN at first sign-in.</p>
        <button className="btn primary wide" disabled={busy}>Create account</button>
      </form>
    </Modal>
  );
}

function Activity({ audit }) {
  const [q, setQ] = useState('');
  const rows = (audit.data?.content || []).filter((a) => `${a.action} ${a.actorEmail} ${a.targetEmail || ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <section className="card">
      <div className="toolbar"><input className="grow" type="search" placeholder="Filter activity" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <ErrorNote error={audit.error} onRetry={audit.reload} />
      {audit.loading && !audit.data ? <Loading /> : rows.length === 0 ? <Empty>No entries.</Empty> : rows.map((a) => (
        <div key={a.id} className="feed">
          <span><strong>{a.action.replace(/_/g, ' ').toLowerCase()}</strong> · {a.actorEmail}{a.targetEmail ? ` → ${a.targetEmail}` : ''}{a.detail ? <span className="muted small"> · {a.detail}</span> : null}</span>
          <span className="muted small">{new Date(a.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
        </div>
      ))}
      <p className="hint">Latest 100 entries. They cannot be edited here.</p>
    </section>
  );
}
