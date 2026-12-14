import { useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { currentMonth, fromCents, toCents, todayIso, formatMoney, MASKED } from '../lib/money.js';
import Money from '../components/Money.jsx';
import MonthPicker from '../components/MonthPicker.jsx';
import QuickAdd from '../components/QuickAdd.jsx';
import { Empty, ErrorNote, Loading } from '../components/Status.jsx';

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function Calendar() {
  const { store, privacy } = useApp();
  const [month, setMonth] = useState(currentMonth());
  const [day, setDay] = useState(null);
  const [adding, setAdding] = useState(null);
  const cal = useAsync(() => store.calendar(month), [store, month]);
  const detail = useAsync(async () => {
    if (!day) return null;
    const [txns, transfers] = await Promise.all([store.listTransactions({ from: day, to: day, page: 0, size: 100 }), store.listTransfers()]);
    return { txns: txns.content, transfers: transfers.filter((t) => t.txnDate === day) };
  }, [store, day, cal.data]);

  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1).getDay();
  const count = new Date(y, m, 0).getDate();
  const byDate = new Map((cal.data || []).map((d) => [d.date, d]));
  const cells = [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  const totals = (cal.data || []).reduce((a, d) => ({ income: a.income + toCents(d.income), expense: a.expense + toCents(d.expense) }), { income: 0, expense: 0 });
  const short = (n) => (privacy ? '••' : n >= 100000 ? `${(n / 100000).toFixed(n % 100000 ? 1 : 0)}L` : n >= 1000 ? `${(n / 1000).toFixed(n % 1000 ? 1 : 0)}k` : String(Math.round(n * 100) / 100));
  const today = todayIso();
  const maxExpense = Math.max(1, ...(cal.data || []).map((d) => d.expense));

  return (
    <>
      <div className="page-head">
        <h2>Calendar</h2>
        <div className="row"><MonthPicker month={month} onChange={(v) => { setMonth(v); setDay(null); }} /><button className="btn primary" onClick={() => setAdding(day || today)}>Add</button></div>
      </div>
      <ErrorNote error={cal.error} onRetry={cal.reload} />
      <div className="cards">
        <div className="card stat"><span>Income</span><Money value={fromCents(totals.income)} className="pos" /></div>
        <div className="card stat"><span>Expense</span><Money value={fromCents(totals.expense)} className="neg" /></div>
        <div className="card stat"><span>Balance</span><Money value={fromCents(totals.income - totals.expense)} className={totals.income < totals.expense ? 'neg' : ''} /></div>
      </div>
      {cal.loading && !cal.data ? <Loading /> : (
        <section className="card">
          <div className="cal-grid cal-head">{WEEK.map((w) => <div key={w}>{w}</div>)}</div>
          <div className="cal-grid">
            {cells.map((d, i) => {
              if (!d) return <div key={`e${i}`} className="cal-cell empty-cell" />;
              const e = byDate.get(d);
              return (
                <button key={d} type="button" className={`cal-cell ${d === today ? 'today' : ''} ${d === day ? 'sel' : ''}`} style={e && e.expense > 0 ? { background: `rgba(249, 115, 22, ${0.08 + 0.3 * Math.min(1, e.expense / maxExpense)})` } : undefined} onClick={() => setDay(d)}
                  aria-label={`${d}${e ? `, ${e.count} entries` : ''}`}>
                  <span className="dnum">{Number(d.slice(8))}</span>
                  {e && e.income > 0 && <span className="pos small">+{short(e.income)}</span>}
                  {e && e.expense > 0 && <span className="neg small">-{short(e.expense)}</span>}
                  {e && e.transfers > 0 && <span className="muted small">⇄ {e.transfers}</span>}
                </button>
              );
            })}
          </div>
          <p className="hint">Tap a day to see its entries. &quot;⇄&quot; marks transfers between your accounts.</p>
        </section>
      )}

      {day && (
        <section className="card">
          <div className="row between"><h3>{new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h3>
            <button className="btn ghost" onClick={() => setAdding(day)}>Add on this day</button></div>
          {detail.loading && !detail.data ? <Loading /> : !detail.data || (detail.data.txns.length === 0 && detail.data.transfers.length === 0) ? <Empty>Nothing on this day.</Empty> : (
            <ul className="list">
              {detail.data.txns.map((t) => (
                <li key={t.id} className="catrow">
                  <span className="grow">{t.category}{t.note ? ` · ${t.note}` : ''} <span className="muted small">{t.accountName || t.paymentMode}</span></span>
                  <Money value={t.amount} className={t.type === 'INCOME' ? 'pos' : 'neg'} />
                </li>
              ))}
              {detail.data.transfers.map((t) => (
                <li key={`x${t.id}`} className="catrow">
                  <span className="grow">Transfer: {t.fromAccount} &rarr; {t.toAccount}{t.note ? ` · ${t.note}` : ''}</span>
                  <Money value={t.amount} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {adding && <QuickAdd initialDate={adding} onClose={() => setAdding(null)} onSaved={() => { cal.reload(); }} />}
    </>
  );
}
