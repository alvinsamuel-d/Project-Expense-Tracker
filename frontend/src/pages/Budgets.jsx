import { useState } from 'react';
import { categoryOptions } from '../lib/categories.js';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { currentMonth, monthLabel } from '../lib/money.js';
import Money from '../components/Money.jsx';
import MonthHeader from '../components/MonthHeader.jsx';
import CatIcon from '../components/CatIcon.jsx';
import { Empty, ErrorNote, Loading } from '../components/Status.jsx';

export default function Budgets() {
  const { store, privacy } = useApp();
  const [month, setMonth] = useState(currentMonth());
  const cats = useAsync(() => store.listCategories(), [store]);
  const budgets = useAsync(() => store.listBudgets(month), [store, month]);
  const [categoryId, setCategoryId] = useState('');
  const [limit, setLimit] = useState('');
  const [error, setError] = useState('');

  const expenseCats = (cats.data || []).filter((c) => c.type === 'EXPENSE');
  const chosen = categoryId || (expenseCats[0] ? expenseCats[0].id : '');

  async function save(e) {
    e.preventDefault();
    setError('');
    if (!(Number(limit) > 0)) return setError('Limit must be greater than 0');
    try {
      await store.saveBudget({ categoryId: chosen, month, limitAmount: Number(limit) });
      setLimit('');
      budgets.reload();
    } catch (err) { setError(err.message); }
  }

  async function remove(b) {
    if (!window.confirm(`Remove the ${b.category} budget for ${monthLabel(month)}?`)) return;
    try { await store.deleteBudget(b.id); budgets.reload(); } catch (err) { setError(err.message); }
  }

  return (
    <>
      <MonthHeader title="Budget" month={month} onChange={setMonth} expense={(budgets.data || []).reduce((a, b) => a + b.spent, 0)} income={(budgets.data || []).reduce((a, b) => a + Number(b.limitAmount), 0)} incomeLabel="Budget" expenseLabel="Spent" />
      <form className="card filters" onSubmit={save}>
        <select value={chosen} onChange={(e) => setCategoryId(e.target.value)} aria-label="Category">
          {categoryOptions(expenseCats, 'EXPENSE').map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <input type="number" min="0" step="0.01" inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)}
          placeholder={`Monthly limit for ${monthLabel(month, true)}`} aria-label="Monthly limit" />
        <button className="btn primary">Set budget</button>
      </form>
      <p className="hint">Setting a budget for a category that already has one changes its limit. You are warned at 80% and again at 100%.</p>
      {error && <div className="alert error" role="alert">{error}</div>}
      <ErrorNote error={budgets.error || cats.error} onRetry={budgets.reload} />
      {budgets.loading && !budgets.data ? <Loading /> : (budgets.data || []).length === 0 ? <Empty>No budgets for {monthLabel(month)}.</Empty> : (
        <div className="stack">
          {budgets.data.map((b) => (
            <section className="card" key={b.id}>
              <div className="row between">
                <strong className="catname"><CatIcon name={b.category} size={36} />{b.category}</strong>
                <span className={`badge ${b.status.toLowerCase()}`}>{b.status === 'OK' ? 'On track' : b.status === 'WARNING' ? 'Nearly used' : 'Over budget'}</span>
              </div>
              <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(b.percentUsed, 100)}>
                <div className={`fill ${b.status.toLowerCase()}`} style={{ width: `${Math.min(b.percentUsed, 100)}%` }} />
              </div>
              <div className="row between">
                <span><Money value={b.spent} /> of <Money value={b.limitAmount} /> ({privacy ? '--' : `${b.percentUsed}%`})</span>
                <button className="link danger" onClick={() => remove(b)}>Remove</button>
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
