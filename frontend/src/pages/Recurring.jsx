import { useState } from 'react';
import { categoryOptions } from '../lib/categories.js';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { todayIso } from '../lib/money.js';
import Money from '../components/Money.jsx';
import { Empty, ErrorNote, Loading } from '../components/Status.jsx';

const FREQ = { WEEKLY: 'Every week', MONTHLY: 'Every month', YEARLY: 'Every year' };
const MODES = [['CASH', 'Cash'], ['CARD', 'Card'], ['UPI', 'UPI'], ['BANK', 'Bank transfer'], ['OTHER', 'Other']];
const blank = () => ({ type: 'EXPENSE', amount: '', categoryId: '', accountId: '', frequency: 'MONTHLY', startDate: todayIso(), endDate: '', note: '', paymentMode: 'BANK' });

export default function Recurring() {
  const { store } = useApp();
  const list = useAsync(async () => {
    const [rules, cats, accounts] = await Promise.all([store.listRecurring(), store.listCategories(), store.listAccounts()]);
    return { rules, cats, accounts };
  }, [store]);
  const [form, setForm] = useState(null); // null = hidden
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const cats = form ? categoryOptions(list.data?.cats || [], form.type) : [];

  async function save(e) {
    e.preventDefault();
    setError('');
    const categoryId = form.categoryId || (cats[0] && cats[0].id);
    try {
      await store.saveRecurring({
        amount: Number(form.amount), type: form.type, categoryId, accountId: form.accountId || null, frequency: form.frequency,
        startDate: form.startDate, endDate: form.endDate || null, note: form.note.trim(), paymentMode: form.paymentMode,
      }, editId);
      setForm(null); setEditId(null); list.reload();
    } catch (err) { setError(err.message); }
  }

  async function act(fn, ok) {
    setError(''); setMsg('');
    try { const r = await fn(); if (ok) setMsg(ok(r)); list.reload(); } catch (err) { setError(err.message); }
  }

  const edit = (r) => { setEditId(r.id); setForm({ ...blank(), type: r.type, amount: r.amount, categoryId: r.categoryId, accountId: r.accountId || '', frequency: r.frequency, startDate: r.nextDate, endDate: r.endDate || '', note: r.note || '', paymentMode: r.paymentMode }); };

  return (
    <>
      <div className="page-head">
        <h2>Recurring</h2>
        <div className="row">
          <button className="btn ghost" onClick={() => act(() => store.runRecurring(), (n) => (n ? `Added ${n} due transaction${n === 1 ? '' : 's'}.` : 'Nothing was due.'))}>Add due items now</button>
          <button className="btn primary" onClick={() => { setEditId(null); setForm(blank()); }}>New recurring item</button>
        </div>
      </div>
      <p className="hint">Rent, subscriptions, salary: set them once and they are added on their dates. Items that came due while the app was closed are added the next time you sign in.</p>
      <ErrorNote error={list.error} onRetry={list.reload} />
      {error && <div className="alert error" role="alert">{error}</div>}
      {msg && <div className="alert info" role="status">{msg}</div>}

      {form && (
        <section className="card">
          <h3>{editId ? 'Edit recurring item' : 'New recurring item'}</h3>
          <form className="form" onSubmit={save} noValidate>
            <div className="segmented" role="group" aria-label="Type">
              {['EXPENSE', 'INCOME'].map((t) => (
                <button type="button" key={t} className={form.type === t ? 'active' : ''} onClick={() => setForm((f) => ({ ...f, type: t, categoryId: '' }))}>{t === 'EXPENSE' ? 'Expense' : 'Income'}</button>
              ))}
            </div>
            <div className="grid2">
              <label>Amount (&#8377;)<input type="number" step="0.01" min="0" value={form.amount} onChange={set('amount')} /></label>
              <label>Repeats
                <select value={form.frequency} onChange={set('frequency')}>{Object.entries(FREQ).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </label>
              <label>{editId ? 'Next date' : 'First date'}<input type="date" value={form.startDate} onChange={set('startDate')} /></label>
              <label>Ends on (optional)<input type="date" value={form.endDate} onChange={set('endDate')} /></label>
              <label>Category
                <select value={form.categoryId || (cats[0] ? cats[0].id : '')} onChange={set('categoryId')}>{cats.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
              </label>
              <label>Account (optional)
                <select value={form.accountId} onChange={set('accountId')}><option value="">None</option>{(list.data?.accounts || []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
              </label>
              <label>Paid by
                <select value={form.paymentMode} onChange={set('paymentMode')}>{MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </label>
              <label>Note<input maxLength={255} value={form.note} onChange={set('note')} placeholder="e.g. House rent" /></label>
            </div>
            <div className="row end">
              <button type="button" className="btn ghost" onClick={() => { setForm(null); setEditId(null); }}>Cancel</button>
              <button className="btn primary">Save</button>
            </div>
          </form>
        </section>
      )}

      {list.loading && !list.data ? <Loading /> : (
        <section className="card">
          {(list.data?.rules || []).length === 0 ? <Empty>No recurring items yet.</Empty> : (
            <div className="table-wrap"><table>
              <thead><tr><th>Next</th><th>What</th><th>Repeats</th><th className="num">Amount</th><th>Status</th><th /></tr></thead>
              <tbody>
                {list.data.rules.map((r) => (
                  <tr key={r.id}>
                    <td>{r.nextDate}</td>
                    <td>{r.note || r.category} <span className="muted small">{r.category}</span></td>
                    <td>{FREQ[r.frequency]}{r.endDate ? ` until ${r.endDate}` : ''}</td>
                    <td className="num"><Money value={r.amount} className={r.type === 'INCOME' ? 'pos' : 'neg'} /></td>
                    <td><span className={`badge ${r.active ? 'ok' : 'exceeded'}`}>{r.active ? 'Active' : 'Paused'}</span></td>
                    <td className="actions">
                      <button className="link" onClick={() => edit(r)}>Edit</button>
                      <button className="link" onClick={() => act(() => store.setRecurringActive(r.id, !r.active))}>{r.active ? 'Pause' : 'Resume'}</button>
                      <button className="link danger" onClick={() => window.confirm('Delete this recurring item? Transactions already added stay.') && act(() => store.deleteRecurring(r.id))}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </section>
      )}
    </>
  );
}
