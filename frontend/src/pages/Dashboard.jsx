import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { MASKED, addMonths, currentMonth, formatMoney, monthLabel } from '../lib/money.js';
import { buildInsights } from '../lib/insights.js';
import { dailyStats } from '../lib/daily.js';
import { todayIso } from '../lib/money.js';
import SavingsIdeas from '../components/SavingsIdeas.jsx';
import Money from '../components/Money.jsx';
import MonthHeader from '../components/MonthHeader.jsx';
import CategoryBreakdown from '../components/CategoryBreakdown.jsx';
import DayList from '../components/DayList.jsx';
import { Empty, ErrorNote, Loading } from '../components/Status.jsx';

export const COLORS = ['#2563eb', '#16a34a', '#d97706', '#9333ea', '#dc2626', '#0891b2', '#db2777', '#65a30d'];

function Highlights({ daily, summary, fmt }) {
  const saved = summary.totalIncome - summary.totalExpense;
  const rate = summary.totalIncome > 0 ? Math.round((saved / summary.totalIncome) * 100) : null;
  const tiles = [
    ['💸', 'Daily average', fmt(daily.average)],
    ['🌿', 'No-spend days', String(daily.noSpend)],
    ['📌', 'Busiest day', daily.biggest ? `${Number(daily.biggest.date.slice(8))}th` : '-'],
    ['🗓️', 'Peak weekday', daily.peakWeekday || '-'],
    ['🏦', 'Saved', rate === null ? fmt(saved) : `${rate}%`],
  ];
  return (
    <div className="hilites">{tiles.map(([i, l, v]) => <div key={l} className="hl"><span aria-hidden="true">{i}</span><small>{l}</small><strong>{v}</strong></div>)}</div>
  );
}

function BudgetRing({ budgets, spent, fmt }) {
  const limit = budgets.reduce((a, b) => a + Number(b.limitAmount || 0), 0);
  if (limit <= 0) {
    return (
      <section className="card budgetcard"><div><h3>Monthly budget</h3><p className="hint">No budget set for this month yet.</p></div><Link className="btn primary" to="/budgets">Set budget</Link></section>
    );
  }
  const left = limit - spent;
  const pctLeft = Math.max(0, Math.min(100, (left / limit) * 100));
  const R = 38; const C = 2 * Math.PI * R;
  return (
    <section className="card budgetcard">
      <svg viewBox="0 0 100 100" width="110" height="110" role="img" aria-label={`${pctLeft.toFixed(0)} percent of budget left`}>
        <circle cx="50" cy="50" r={R} fill="none" stroke="var(--line)" strokeWidth="11" />
        <circle cx="50" cy="50" r={R} fill="none" stroke={left < 0 ? 'var(--neg)' : 'var(--primary)'} strokeWidth="11" strokeLinecap="round" strokeDasharray={`${(pctLeft / 100) * C} ${C}`} transform="rotate(-90 50 50)" />
        <text x="50" y="47" textAnchor="middle" fontSize="11" fill="currentColor">Balance</text>
        <text x="50" y="62" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">{pctLeft.toFixed(1)}%</text>
      </svg>
      <div className="grow">
        <div className="row between"><h3>Monthly budget</h3><Link className="link" to="/budgets">Setting</Link></div>
        <div className="row between"><strong>Balance</strong><strong className={left < 0 ? 'neg' : ''}>{fmt(left)}</strong></div>
        <div className="row between muted"><span>Budget</span><span>{fmt(limit)}</span></div>
        <div className="row between muted"><span>Expenses</span><span>{fmt(spent)}</span></div>
      </div>
    </section>
  );
}

export default function Dashboard({ embedded = false }) {
  const { store, privacy } = useApp();
  const [month, setMonth] = useState(currentMonth());
  const { data, error, loading, reload } = useAsync(async () => {
    const [summary, byCat, trend, budgets, recent, prevSummary, h1, h2, h3, due, accounts, cal] = await Promise.all([
      store.summary(month), store.byCategory(month), store.trend(6), store.listBudgets(month),
      store.listTransactions({ page: 0, size: 5 }),
      store.summary(addMonths(month, -1)),
      store.byCategory(addMonths(month, -1)), store.byCategory(addMonths(month, -2)), store.byCategory(addMonths(month, -3)),
      store.upcomingRecurring(7), store.listAccounts(), store.calendar(month),
    ]);
    return { summary, byCat, trend, budgets, recent, prevSummary, history: [h1, h2, h3], due, accounts, daily: dailyStats(cal, month, todayIso()) };
  }, [store, month]);

  const fmt = (n) => (privacy ? MASKED : formatMoney(n));
  const insights = data
    ? buildInsights({
      month, summary: data.summary, prevSummary: data.prevSummary, byCat: data.byCat,
      prevByCat: data.history[0], history: data.history, budgets: data.budgets,
      fmt,
    })
    : [];

  return (
    <>
      <MonthHeader title={embedded ? 'Monthly Statistics' : 'Money Manager'} month={month} onChange={setMonth} expense={data ? data.summary.totalExpense : 0} income={data ? data.summary.totalIncome : 0} />
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && (
        <>
          <BudgetRing budgets={data.budgets} spent={data.summary.totalExpense} fmt={fmt} />

          <Highlights daily={data.daily} summary={data.summary} fmt={fmt} />

          {(data.due.length > 0 || data.accounts.some((a) => a.type === 'CREDIT_CARD' && a.due > 0)) && (
            <section className="card">
              <h3>Due soon</h3>
              <ul className="list due-list">
                {data.due.map((r) => (
                  <li key={`r${r.id}`}><span>{r.nextDate} · {r.note || r.category}</span><Money value={r.amount} className={r.type === 'INCOME' ? 'pos' : 'neg'} /></li>
                ))}
                {data.accounts.filter((a) => a.type === 'CREDIT_CARD' && a.due > 0).map((a) => (
                  <li key={`a${a.id}`}><span>{a.nextDueDate} · {a.name} card bill</span><Money value={a.due} className="neg" /></li>
                ))}
              </ul>
              <Link to="/recurring" className="link">Manage recurring</Link>
            </section>
          )}

          {data.budgets.filter((b) => b.status !== 'OK').map((b) => (
            <div key={b.id} className={`alert ${b.status === 'EXCEEDED' ? 'error' : 'warn'}`} role="alert">
              {b.status === 'EXCEEDED'
                ? `You have reached or exceeded your ${b.category} budget (${b.percentUsed}% used).`
                : `You have used ${b.percentUsed}% of your ${b.category} budget.`}
            </div>
          ))}

          <section className="card" aria-label="Suggestions">
            <h3>Suggestions</h3>
            {insights.length === 0
              ? <p className="muted">Add a few more transactions and your tips will appear here.</p>
              : insights.map((i, idx) => (
                <div key={idx} className={`alert ${i.kind === 'warn' ? 'warn' : 'info'}`}>
                  <span>{i.kind === 'warn' ? 'Watch out: ' : i.kind === 'tip' ? 'Tip: ' : ''}{i.text}</span>
                </div>
              ))}
          </section>

          <SavingsIdeas trend={data.trend} byCat={data.byCat} fmt={fmt} />

          <div className="grid-charts">
            <section className="card">
              <h3>Spending by category</h3>
              <CategoryBreakdown items={data.byCat} empty={`No expenses in ${monthLabel(month)}.`} />
            </section>
            <section className="card">
              <h3>Daily spending</h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.daily.days}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" fontSize={11} interval={Math.ceil(data.daily.days.length / 10) - 1} />
                  <YAxis fontSize={11} tick={privacy ? false : undefined} width={privacy ? 8 : 50} />
                  <Tooltip formatter={(v) => (privacy ? 'Hidden' : formatMoney(v))} labelFormatter={(d) => `Day ${d}`} />
                  <Bar dataKey="expense" name="Spent" fill="#f97316" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </section>
            <section className="card">
              <h3>By day of the week</h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.daily.weekday}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" fontSize={12} />
                  <YAxis fontSize={11} tick={privacy ? false : undefined} width={privacy ? 8 : 50} />
                  <Tooltip formatter={(v) => (privacy ? 'Hidden' : formatMoney(v))} />
                  <Bar dataKey="expense" name="Spent" fill="#6366f1" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </section>
            <section className="card">
              <h3>Last 6 months</h3>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data.trend.map((t) => ({ ...t, label: monthLabel(t.month, true) }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" fontSize={12} />
                  <YAxis fontSize={12} tick={privacy ? false : undefined} width={privacy ? 8 : 60} />
                  <Tooltip formatter={(v) => (privacy ? 'Hidden' : formatMoney(v))} />
                  <Legend />
                  <Bar dataKey="income" name="Income" fill="#16a34a" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="expense" name="Expense" fill="#dc2626" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </section>
          </div>

          <section className="card">
            <div className="row between"><h3>Recent transactions</h3><Link to="/transactions">View all</Link></div>
            {data.recent.content.length === 0 ? <Empty>No transactions yet. <Link to="/add">Add your first one</Link>.</Empty> : (
              <DayList rows={data.recent.content} />
            )}
          </section>
        </>
      )}
    </>
  );
}
