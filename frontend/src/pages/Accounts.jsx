import { useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { todayIso } from '../lib/money.js';
import Money from '../components/Money.jsx';
import { Empty, ErrorNote, Loading } from '../components/Status.jsx';

const TYPES = [['CASH', 'Cash'], ['BANK', 'Bank account'], ['CARD', 'Debit card'], ['WALLET', 'Wallet'], ['CREDIT_CARD', 'Credit card']];
const typeLabel = (t) => (TYPES.find(([v]) => v === t) || [t, t])[1];
const blank = () => ({ name: '', type: 'BANK', openingBalance: '0', creditLimit: '', dueDay: '' });

export default function Accounts() {
  const { store } = useApp();
  const data = useAsync(async () => {
    const [accounts, transfers] = await Promise.all([store.listAccounts(), store.listTransfers()]);
    return { accounts, transfers };
  }, [store]);
  const [form, setForm] = useState(null);
  const [editId, setEditId] = useState(null);
  const [xfer, setXfer] = useState(null);
  const [error, setError] = useState('');

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setX = (k) => (e) => setXfer((f) => ({ ...f, [k]: e.target.value }));
  const accounts = data.data?.accounts || [];

  async function run(fn) { setError(''); try { await fn(); data.reload(); } catch (e) { setError(e.message); } }

  const saveAccount = (e) => {
    e.preventDefault();
    return run(async () => {
      await store.saveAccount({ name: form.name, type: form.type, openingBalance: Number(form.openingBalance || 0),
        creditLimit: form.type === 'CREDIT_CARD' && form.creditLimit !== '' ? Number(form.creditLimit) : null,
        dueDay: form.type === 'CREDIT_CARD' && form.dueDay !== '' ? Number(form.dueDay) : null }, editId);
      setForm(null); setEditId(null);
    });
  };
  const saveTransfer = (e) => {
    e.preventDefault();
    return run(async () => {
      await store.createTransfer({ fromAccountId: xfer.from, toAccountId: xfer.to, amount: Number(xfer.amount), txnDate: xfer.date, note: xfer.note });
      setXfer(null);
    });
  };
  const edit = (a) => { setEditId(a.id); setForm({ name: a.name, type: a.type, openingBalance: String(a.openingBalance), creditLimit: a.creditLimit ?? '', dueDay: a.dueDay ?? '' }); };
  const payCard = (a) => setXfer({ from: accounts.find((x) => x.id !== a.id && x.type !== 'CREDIT_CARD')?.id || '', to: a.id, amount: a.due || '', date: todayIso(), note: `${a.name} bill payment` });

  return (
    <>
      <div className="page-head">
        <h2>Accounts</h2>
        <div className="row">
          <button className="btn ghost" disabled={accounts.length < 2} onClick={() => setXfer({ from: accounts[0]?.id || '', to: accounts[1]?.id || '', amount: '', date: todayIso(), note: '' })}>Transfer money</button>
          <button className="btn primary" onClick={() => { setEditId(null); setForm(blank()); }}>New account</button>
        </div>
      </div>
      <p className="hint">Add cash, each bank account, wallets and credit cards. Pick an account when you add a transaction and balances update by themselves. Paying a card bill is a transfer, not an expense.</p>
      <ErrorNote error={data.error} onRetry={data.reload} />
      {error && <div className="alert error" role="alert">{error}</div>}

      {form && (
        <section className="card">
          <h3>{editId ? 'Edit account' : 'New account'}</h3>
          <form className="form" onSubmit={saveAccount} noValidate>
            <div className="grid2">
              <label>Name<input maxLength={80} value={form.name} onChange={set('name')} placeholder="e.g. HDFC Savings" /></label>
              <label>Type<select value={form.type} onChange={set('type')}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
              <label>{form.type === 'CREDIT_CARD' ? 'Amount already owed (enter as a minus, e.g. -2500)' : 'Balance today'}
                <input type="number" step="0.01" value={form.openingBalance} onChange={set('openingBalance')} /></label>
              {form.type === 'CREDIT_CARD' && (
                <>
                  <label>Credit limit<input type="number" step="0.01" min="0" value={form.creditLimit} onChange={set('creditLimit')} /></label>
                  <label>Bill due day (1 to 28)<input type="number" min="1" max="28" value={form.dueDay} onChange={set('dueDay')} /></label>
                </>
              )}
            </div>
            <div className="row end">
              <button type="button" className="btn ghost" onClick={() => { setForm(null); setEditId(null); }}>Cancel</button>
              <button className="btn primary">Save</button>
            </div>
          </form>
        </section>
      )}

      {xfer && (
        <section className="card">
          <h3>Transfer between accounts</h3>
          <form className="form" onSubmit={saveTransfer} noValidate>
            <div className="grid2">
              <label>From<select value={xfer.from} onChange={setX('from')}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
              <label>To<select value={xfer.to} onChange={setX('to')}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
              <label>Amount (&#8377;)<input type="number" step="0.01" min="0" value={xfer.amount} onChange={setX('amount')} /></label>
              <label>Date<input type="date" value={xfer.date} onChange={setX('date')} /></label>
            </div>
            <label>Note<input maxLength={255} value={xfer.note} onChange={setX('note')} /></label>
            <div className="row end">
              <button type="button" className="btn ghost" onClick={() => setXfer(null)}>Cancel</button>
              <button className="btn primary">Transfer</button>
            </div>
          </form>
        </section>
      )}

      {data.loading && !data.data ? <Loading /> : (
        <>
          <section className="cards">
            {accounts.length === 0 && <Empty>No accounts yet. Create one to start tracking balances.</Empty>}
            {accounts.map((a) => (
              <div key={a.id} className="card stat">
                <span>{a.name} <span className="pill">{typeLabel(a.type)}</span></span>
                <Money value={a.balance} className={a.balance < 0 ? 'neg' : ''} />
                {a.type === 'CREDIT_CARD' && (
                  <span className="muted small">
                    {a.due > 0 ? <>Due: <Money value={a.due} /></> : 'Nothing due'}
                    {a.nextDueDate && a.due > 0 ? ` by ${a.nextDueDate}` : ''}
                    {a.availableCredit != null && <> · Available: <Money value={a.availableCredit} /></>}
                  </span>
                )}
                <span className="row">
                  <button className="link" onClick={() => edit(a)}>Edit</button>
                  {a.type === 'CREDIT_CARD' && a.due > 0 && accounts.length > 1 && <button className="link" onClick={() => payCard(a)}>Pay bill</button>}
                  <button className="link danger" onClick={() => window.confirm(`Delete ${a.name}?`) && run(() => store.deleteAccount(a.id))}>Delete</button>
                </span>
              </div>
            ))}
          </section>
          {(data.data?.transfers || []).length > 0 && (
            <section className="card">
              <h3>Transfers</h3>
              <div className="table-wrap"><table>
                <thead><tr><th>Date</th><th>From</th><th>To</th><th className="num">Amount</th><th /></tr></thead>
                <tbody>
                  {data.data.transfers.map((t) => (
                    <tr key={t.id}><td>{t.txnDate}</td><td>{t.fromAccount}</td><td>{t.toAccount}</td><td className="num"><Money value={t.amount} /></td>
                      <td className="actions"><button className="link danger" onClick={() => run(() => store.deleteTransfer(t.id))}>Delete</button></td></tr>
                  ))}
                </tbody>
              </table></div>
            </section>
          )}
        </>
      )}
    </>
  );
}
