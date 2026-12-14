import { useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { todayIso } from '../lib/money.js';
import Money from '../components/Money.jsx';
import { Empty, ErrorNote, Loading } from '../components/Status.jsx';

export default function Groups() {
  const { mode } = useApp();
  if (mode !== 'cloud') {
    return (
      <>
        <div className="page-head"><h2>Shared groups</h2></div>
        <section className="card narrow">
          <p>Shared groups need the server, because several people have to see the same expenses. Sign out and choose <strong>Cloud storage</strong> to use them.</p>
          <p className="hint">Your personal data in Local mode is never sent anywhere.</p>
        </section>
      </>
    );
  }
  return <GroupsCloud />;
}

function GroupsCloud() {
  const { store } = useApp();
  const list = useAsync(() => store.listGroups(), [store]);
  const [openId, setOpenId] = useState(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  async function create(e) {
    e.preventDefault();
    setError('');
    try { const g = await store.createGroup(name.trim()); setName(''); await list.reload(); setOpenId(g.id); } catch (err) { setError(err.message); }
  }

  if (openId) return <GroupDetail id={openId} onBack={() => { setOpenId(null); list.reload(); }} />;

  return (
    <>
      <div className="page-head"><h2>Shared groups</h2></div>
      <p className="hint">For flatmates, family or a trip. Add what each person paid, and the group shows who owes whom. Members must already have an account on this server. Only the amounts you add to a group are visible to its members; your personal transactions stay private.</p>
      <ErrorNote error={list.error} onRetry={list.reload} />
      {error && <div className="alert error" role="alert">{error}</div>}
      <section className="card narrow">
        <form className="row" onSubmit={create}>
          <input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="New group name, e.g. Flat 4B" aria-label="Group name" />
          <button className="btn primary" disabled={!name.trim()}>Create group</button>
        </form>
      </section>
      {list.loading && !list.data ? <Loading /> : (list.data || []).length === 0 ? <Empty>You are not in any group yet.</Empty> : (
        <section className="cards">
          {list.data.map((g) => (
            <button key={g.id} className="card stat" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setOpenId(g.id)}>
              <strong>{g.name}</strong>
              <span className="muted small">{g.members} member{g.members === 1 ? '' : 's'}</span>
              <span>{Number(g.myBalance) === 0 ? 'All settled' : Number(g.myBalance) > 0 ? <>You are owed <Money value={g.myBalance} className="pos" /></> : <>You owe <Money value={Math.abs(g.myBalance)} className="neg" /></>}</span>
            </button>
          ))}
        </section>
      )}
    </>
  );
}

function GroupDetail({ id, onBack }) {
  const { store } = useApp();
  const g = useAsync(() => store.getGroup(id), [store, id]);
  const [detail, setDetail] = useState(null);
  const [email, setEmail] = useState('');
  const [exp, setExp] = useState({ amount: '', description: '', date: todayIso(), paidBy: '', split: null });
  const [error, setError] = useState('');
  const d = detail || g.data;

  async function run(fn) {
    setError('');
    try { const r = await fn(); if (r && r.members) setDetail(r); else { setDetail(null); g.reload(); } } catch (e) { setError(e.message); }
  }

  if (g.loading && !d) return <Loading />;
  if (g.error && !d) return <ErrorNote error={g.error} onRetry={g.reload} />;
  const isOwner = d.ownerId === d.myUserId;
  const split = exp.split || d.members.map((m) => m.userId);
  const toggle = (uid) => setExp((x) => ({ ...x, split: split.includes(uid) ? split.filter((u) => u !== uid) : [...split, uid] }));

  const addExpense = (e) => {
    e.preventDefault();
    if (!split.length) return setError('Choose who shares this expense');
    return run(async () => {
      const r = await store.addGroupExpense(id, { amount: Number(exp.amount), description: exp.description.trim(), expenseDate: exp.date,
        paidById: exp.paidBy ? Number(exp.paidBy) : d.myUserId, splitAmong: split });
      setExp({ amount: '', description: '', date: todayIso(), paidBy: '', split: null });
      return r;
    });
  };

  return (
    <>
      <div className="page-head">
        <h2>{d.name}</h2>
        <div className="row">
          <button className="btn ghost" onClick={onBack}>All groups</button>
          {isOwner && <button className="btn ghost danger" onClick={async () => { if (window.confirm('Delete this group and all its expenses for everyone?')) { await store.deleteGroup(id); onBack(); } }}>Delete group</button>}
        </div>
      </div>
      {error && <div className="alert error" role="alert">{error}</div>}

      <section className="card">
        <h3>Balances</h3>
        <ul className="list">
          {d.members.map((m) => (
            <li key={m.userId} className="catrow">
              <span className="grow">{m.name} <span className="muted small">{m.email}</span></span>
              {Number(m.balance) === 0 ? <span className="muted">settled</span> : Number(m.balance) > 0
                ? <span>is owed <Money value={m.balance} className="pos" /></span> : <span>owes <Money value={Math.abs(m.balance)} className="neg" /></span>}
            </li>
          ))}
        </ul>
        <h4>Simplest way to settle up</h4>
        {d.settleUp.length === 0 ? <p className="muted">Everyone is square.</p> : (
          <ul className="list">
            {d.settleUp.map((p, i) => (
              <li key={i} className="catrow">
                <span className="grow">{p.from} pays {p.to}</span><Money value={p.amount} />
                {p.fromUserId === d.myUserId && (
                  <button className="btn ghost" onClick={() => window.confirm(`Record that you paid ${p.to}?`) && run(() => store.settleGroup(id, { toUserId: p.toUserId, amount: p.amount }))}>Mark as paid</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h3>Add an expense</h3>
        <form className="form" onSubmit={addExpense} noValidate>
          <div className="grid2">
            <label>What for<input maxLength={255} value={exp.description} onChange={(e) => setExp({ ...exp, description: e.target.value })} placeholder="e.g. Groceries" /></label>
            <label>Amount (&#8377;)<input type="number" step="0.01" min="0" value={exp.amount} onChange={(e) => setExp({ ...exp, amount: e.target.value })} /></label>
            <label>Date<input type="date" value={exp.date} onChange={(e) => setExp({ ...exp, date: e.target.value })} /></label>
            <label>Paid by
              <select value={exp.paidBy || d.myUserId} onChange={(e) => setExp({ ...exp, paidBy: e.target.value })}>{d.members.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}</select>
            </label>
          </div>
          <fieldset><legend>Split equally between</legend>
            {d.members.map((m) => <label key={m.userId} className="check"><input type="checkbox" checked={split.includes(m.userId)} onChange={() => toggle(m.userId)} /> {m.name}</label>)}
          </fieldset>
          <button className="btn primary">Add expense</button>
        </form>
      </section>

      <section className="card">
        <h3>Members</h3>
        <form className="row" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await store.addGroupMember(id, email.trim()); setEmail(''); return r; }); }}>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Their account email" aria-label="Member email" maxLength={150} />
          <button className="btn ghost" disabled={!email.trim()}>Add member</button>
        </form>
      </section>

      <section className="card">
        <h3>Expenses</h3>
        {d.expenses.length === 0 ? <Empty>No expenses yet.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Date</th><th>What</th><th>Paid by</th><th className="num">Amount</th><th>Split</th><th /></tr></thead>
            <tbody>
              {d.expenses.map((x) => (
                <tr key={x.id}>
                  <td>{x.expenseDate}</td><td>{x.description}</td><td>{x.paidBy}</td><td className="num"><Money value={x.amount} /></td>
                  <td className="muted small">{x.shares.map((s) => s.name).join(', ')}</td>
                  <td className="actions"><button className="link danger" onClick={() => window.confirm('Delete this expense?') && run(() => store.deleteGroupExpense(id, x.id))}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
        {d.settlements.length > 0 && (
          <>
            <h4>Payments between members</h4>
            <ul className="list">{d.settlements.map((s) => <li key={s.id} className="catrow"><span className="grow">{s.settledOn}: {s.from} paid {s.to}</span><Money value={s.amount} /></li>)}</ul>
          </>
        )}
      </section>
    </>
  );
}
