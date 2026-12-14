import { useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import Money from '../components/Money.jsx';
import { Empty, ErrorNote, Loading } from '../components/Status.jsx';

export default function Goals() {
  const { store, privacy } = useApp();
  const goals = useAsync(() => store.listGoals(), [store]);
  const [form, setForm] = useState(null);
  const [editId, setEditId] = useState(null);
  const [add, setAdd] = useState({});
  const [error, setError] = useState('');

  async function run(fn) { setError(''); try { await fn(); goals.reload(); } catch (e) { setError(e.message); } }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = (e) => {
    e.preventDefault();
    return run(async () => {
      await store.saveGoal({ name: form.name, targetAmount: Number(form.targetAmount), targetDate: form.targetDate || null }, editId);
      setForm(null); setEditId(null);
    });
  };

  return (
    <>
      <div className="page-head">
        <h2>Savings goals</h2>
        <button className="btn primary" onClick={() => { setEditId(null); setForm({ name: '', targetAmount: '', targetDate: '' }); }}>New goal</button>
      </div>
      <p className="hint">Set an amount and a date. The app works out what to put aside each month. Record what you have saved so far with "Add money".</p>
      <ErrorNote error={goals.error} onRetry={goals.reload} />
      {error && <div className="alert error" role="alert">{error}</div>}

      {form && (
        <section className="card">
          <h3>{editId ? 'Edit goal' : 'New goal'}</h3>
          <form className="form" onSubmit={save} noValidate>
            <div className="grid2">
              <label>Goal<input maxLength={100} value={form.name} onChange={set('name')} placeholder="e.g. Laptop" /></label>
              <label>Target amount (&#8377;)<input type="number" min="1" step="0.01" value={form.targetAmount} onChange={set('targetAmount')} /></label>
              <label>By when (optional)<input type="date" value={form.targetDate} onChange={set('targetDate')} /></label>
            </div>
            <div className="row end">
              <button type="button" className="btn ghost" onClick={() => { setForm(null); setEditId(null); }}>Cancel</button>
              <button className="btn primary">Save</button>
            </div>
          </form>
        </section>
      )}

      {goals.loading && !goals.data ? <Loading /> : (goals.data || []).length === 0 ? <Empty>No goals yet.</Empty> : (
        <section className="cards">
          {goals.data.map((g) => (
            <div key={g.id} className="card stat">
              <span><strong>{g.name}</strong> {g.completed && <span className="badge ok">Reached</span>}</span>
              <div className="progress" role="progressbar" aria-valuenow={privacy ? undefined : g.percent} aria-valuemin={0} aria-valuemax={100}>
                <div className="progress-fill" style={{ width: privacy ? '0%' : `${g.percent}%` }} />
              </div>
              <span className="muted small">{privacy ? 'Progress hidden' : `${g.percent}% · `}<Money value={g.savedAmount} /> of <Money value={g.targetAmount} /></span>
              {g.targetDate && <span className="muted small">By {g.targetDate}{g.monthlyNeeded != null && <> · set aside <Money value={g.monthlyNeeded} /> a month</>}</span>}
              <div className="row">
                <input type="number" step="0.01" placeholder="Amount" aria-label={`Amount to add to ${g.name}`} value={add[g.id] || ''}
                  onChange={(e) => setAdd((a) => ({ ...a, [g.id]: e.target.value }))} style={{ width: '7rem' }} />
                <button className="btn ghost" onClick={() => run(async () => { await store.contributeGoal(g.id, Number(add[g.id])); setAdd((a) => ({ ...a, [g.id]: '' })); })}>Add money</button>
              </div>
              <span className="row">
                <button className="link" onClick={() => { setEditId(g.id); setForm({ name: g.name, targetAmount: g.targetAmount, targetDate: g.targetDate || '' }); }}>Edit</button>
                <button className="link danger" onClick={() => window.confirm(`Delete the goal "${g.name}"?`) && run(() => store.deleteGoal(g.id))}>Delete</button>
              </span>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
