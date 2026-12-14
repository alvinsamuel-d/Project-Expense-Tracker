import { useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { MASKED, formatMoney, monthLabel, todayIso, toCents } from '../lib/money.js';
import Money from '../components/Money.jsx';
import { Empty, ErrorNote, Loading } from '../components/Status.jsx';

const TYPE = { CASH: 'Cash', BANK: 'Bank account', CARD: 'Debit card', WALLET: 'Wallet', CREDIT_CARD: 'Credit card' };

export default function Assets() {
  const { store, privacy } = useApp();
  const [months, setMonths] = useState(12);
  const data = useAsync(async () => {
    const [history, accounts, cats] = await Promise.all([store.assetHistory(months), store.listAccounts(), store.listCategories()]);
    return { history, accounts, cats };
  }, [store, months]);
  const [editing, setEditing] = useState(null); // { account, value }
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const accounts = data.data?.accounts || [];
  const assets = accounts.filter((a) => a.balance >= 0);
  const debts = accounts.filter((a) => a.balance < 0);
  const last = (data.data?.history || []).at(-1);
  const fmt = (v) => (privacy ? MASKED : formatMoney(v));

  /** Sets an account to the balance the user sees in their bank by adding one adjustment entry for the difference. */
  async function adjust(e) {
    e.preventDefault();
    setError(''); setMsg('');
    const target = Number(editing.value);
    if (!Number.isFinite(target) || editing.value === '') return setError('Enter the balance as it is today');
    const diff = (toCents(target) - toCents(editing.account.balance)) / 100;
    if (diff === 0) { setEditing(null); return setMsg('Already correct.'); }
    const type = diff > 0 ? 'INCOME' : 'EXPENSE';
    const cats = data.data.cats.filter((c) => c.type === type);
    const cat = cats.find((c) => /^other/i.test(c.name)) || cats[0];
    if (!cat) return setError(`Create an ${type.toLowerCase()} category first (Categories page).`);
    try {
      await store.createTransaction({ amount: Math.abs(diff), type, categoryId: cat.id, txnDate: todayIso(), note: 'Balance adjustment', paymentMode: 'OTHER', accountId: editing.account.id });
      setMsg(`${editing.account.name} now shows ${fmt(target)}.`);
      setEditing(null);
      data.reload();
    } catch (err) { setError(err.message); }
  }

  return (
    <>
      <div className="page-head">
        <h2>Assets</h2>
        <div className="segmented small" role="group" aria-label="Period">
          {[6, 12, 24].map((n) => <button key={n} className={months === n ? 'active' : ''} onClick={() => setMonths(n)}>{n} months</button>)}
        </div>
      </div>
      <p className="hint">Everything you own minus everything you owe, from your accounts. Keep it right by adding your transactions with an account, or tap <em>Update balance</em> to match what your bank shows today.</p>
      <ErrorNote error={data.error} onRetry={data.reload} />
      {error && <div className="alert error" role="alert">{error}</div>}
      {msg && <div className="alert info" role="status">{msg}</div>}
      {data.loading && !data.data ? <Loading /> : accounts.length === 0 ? (
        <Empty>No accounts yet. <Link to="/accounts">Add your cash, bank accounts and cards</Link> to see your assets.</Empty>
      ) : (
        <>
          <div className="cards">
            <div className="card stat"><span>Assets</span><Money value={last ? last.assets : 0} className="pos" /></div>
            <div className="card stat"><span>Liabilities</span><Money value={last ? last.liabilities : 0} className="neg" /></div>
            <div className="card stat"><span>Net worth</span><Money value={last ? last.net : 0} className={last && last.net < 0 ? 'neg' : ''} /></div>
          </div>
          <section className="card">
            <h3>Net worth over time</h3>
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={data.data.history.map((h) => ({ ...h, label: monthLabel(h.month, true) }))}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" fontSize={11} interval={months > 12 ? 1 : 0} angle={-30} textAnchor="end" height={55} />
                <YAxis fontSize={12} tick={privacy ? false : undefined} width={privacy ? 8 : 70} />
                <Tooltip formatter={(v) => (privacy ? 'Hidden' : formatMoney(v))} />
                <Legend verticalAlign="top" />
                <Line type="monotone" dataKey="assets" name="Assets" stroke="#16a34a" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="liabilities" name="Liabilities" stroke="#dc2626" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="net" name="Net worth" stroke="#2563eb" strokeWidth={3} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
            <p className="hint">Past months are worked out from your dated entries. Opening balances count as present from the start.</p>
          </section>

          {editing && (
            <section className="card narrow">
              <h3>Update balance: {editing.account.name}</h3>
              <form className="form" onSubmit={adjust} noValidate>
                <label>Balance today (&#8377;){editing.account.type === 'CREDIT_CARD' ? ' (use a minus for what you owe, e.g. -2500)' : ''}
                  <input type="number" step="0.01" autoFocus value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} />
                </label>
                <p className="hint">The app adds one entry called &quot;Balance adjustment&quot; for the difference.</p>
                <div className="row end"><button type="button" className="btn ghost" onClick={() => setEditing(null)}>Cancel</button><button className="btn primary">Update</button></div>
              </form>
            </section>
          )}

          <div className="grid-charts">
            {[['Assets', assets], ['Liabilities', debts]].map(([title, list]) => (
              <section className="card" key={title}>
                <h3>{title}</h3>
                {list.length === 0 ? <Empty>None.</Empty> : (
                  <ul className="list">
                    {list.map((a) => (
                      <li key={a.id} className="catrow">
                        <span className="grow">{a.name} <span className="muted small">{TYPE[a.type]}</span></span>
                        <Money value={a.balance} className={a.balance < 0 ? 'neg' : ''} />
                        <button className="link" onClick={() => { setEditing({ account: a, value: String(a.balance) }); setMsg(''); setError(''); }}>Update balance</button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
