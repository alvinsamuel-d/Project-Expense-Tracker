import CatIcon from './CatIcon.jsx';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { categoryOptions } from '../lib/categories.js';
import { addDays } from '../lib/recurrence.js';
import { todayIso } from '../lib/money.js';

const MODES = [['CASH', 'Cash'], ['CARD', 'Card'], ['UPI', 'UPI'], ['BANK', 'Bank'], ['OTHER', 'Other']];

/**
 * Fast entry with three tabs: Expense, Income, Transfer. Every entry has two sides:
 * an account and a category (or, for a transfer, the account it leaves and the account it reaches).
 * "Save and add another" keeps the form open so a batch of entries takes a few taps each.
 */
export default function QuickAdd({ onClose, onSaved, initialDate }) {
  const { store } = useApp();
  const data = useAsync(async () => {
    const [cats, accounts, recent] = await Promise.all([store.listCategories(), store.listAccounts(), store.listTransactions({ page: 0, size: 30 })]);
    return { cats, accounts, recent: recent.content };
  }, [store]);
  const [tab, setTab] = useState('EXPENSE');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(initialDate || todayIso());
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [mode, setMode] = useState('CASH');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState('');

  const cats = data.data?.cats || [];
  const accounts = data.data?.accounts || [];
  const options = useMemo(() => (tab === 'TRANSFER' ? [] : categoryOptions(cats, tab)), [cats, tab]);
  const tops = options.filter((o) => o.depth === 0);
  const selected = options.find((o) => String(o.id) === String(categoryId));
  const activeParent = selected ? (selected.category.parentId || selected.id) : null;
  const children = activeParent ? options.filter((o) => o.depth === 1 && o.category.parentId === activeParent) : [];

  useEffect(() => { setCategoryId(''); setError(''); }, [tab]);
  useEffect(() => {
    if (accounts.length && !accountId) setAccountId(accounts[0].id);
    if (accounts.length > 1 && !toAccountId) setToAccountId(accounts[1].id);
  }, [accounts, accountId, toAccountId]);

  // the last few different entries, to repeat with one tap
  const repeats = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const t of data.data?.recent || []) {
      const k = `${t.type}|${t.categoryId}|${t.amount}|${t.note || ''}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(t);
      if (out.length === 4) break;
    }
    return out;
  }, [data.data]);

  function repeat(t) {
    setTab(t.type);
    setTimeout(() => {
      setAmount(String(t.originalAmount ?? t.amount)); setCategoryId(t.categoryId); setNote(t.note || '');
      if (t.accountId) setAccountId(t.accountId);
      if (t.paymentMode) setMode(t.paymentMode);
    }, 0);
  }

  async function save(another) {
    setError(''); setFlash('');
    const amt = Number(amount);
    if (!(amt > 0)) return setError('Enter an amount greater than 0');
    setBusy(true);
    try {
      if (tab === 'TRANSFER') {
        if (!accountId || !toAccountId) throw new Error('Create at least two accounts on the Accounts page first');
        await store.createTransfer({ fromAccountId: accountId, toAccountId, amount: amt, txnDate: date, note });
      } else {
        const cid = categoryId || (tops[0] && tops[0].id);
        if (!cid) throw new Error('Create a category first (Categories page)');
        await store.createTransaction({ amount: amt, type: tab, categoryId: cid, txnDate: date, note: note.trim(), paymentMode: mode, accountId: accountId || null });
      }
      if (onSaved) onSaved();
      if (another) { setAmount(''); setNote(''); setFlash('Saved. Add the next one.'); } else onClose();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  const yesterday = addDays(todayIso(), -1);
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label="Quick add" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card modal quick">
        <div className="row between sheethead"><button type="button" className="link" onClick={onClose}>Cancel</button><h3>Add</h3><button type="button" className="link strong" disabled={busy} onClick={() => save(false)}>✓ Save</button></div>
        <div className="segmented tri" role="tablist">
          {[['EXPENSE', 'Expense'], ['INCOME', 'Income'], ['TRANSFER', 'Transfer']].map(([v, l]) => (
            <button key={v} role="tab" aria-selected={tab === v} className={`${tab === v ? 'active' : ''} ${v.toLowerCase()}`} onClick={() => setTab(v)}>{l}</button>
          ))}
        </div>

        {repeats.length > 0 && (
          <div className="chips" aria-label="Repeat a recent entry">
            {repeats.map((t) => <button key={t.id} type="button" className="chip" onClick={() => repeat(t)}>{t.note || t.category} · {t.amount}</button>)}
          </div>
        )}

        <div className="form">
          <label>Amount (&#8377;)
            <input className="bigamount" type="number" inputMode="decimal" step="0.01" min="0" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
          </label>
          <div className="row">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
            <button type="button" className="link" onClick={() => setDate(todayIso())}>Today</button>
            <button type="button" className="link" onClick={() => setDate(yesterday)}>Yesterday</button>
          </div>

          {tab !== 'TRANSFER' && (
            <>
              <div>
                <span className="lbl">Category</span>
                <div className="chips catgrid">
                  {tops.map((o) => <button key={o.id} type="button" className={`chip catchip ${activeParent === o.id ? 'on' : ''}`} onClick={() => setCategoryId(o.id)}><CatIcon name={o.label} size={34} /><span>{o.label}</span></button>)}
                </div>
                {children.length > 0 && (
                  <div className="chips sub">
                    {children.map((o) => <button key={o.id} type="button" className={`chip ${String(categoryId) === String(o.id) ? 'on' : ''}`} onClick={() => setCategoryId(o.id)}>{o.category.name}</button>)}
                  </div>
                )}
              </div>
              <div className="grid2">
                <label>{tab === 'EXPENSE' ? 'Paid from' : 'Received in'}
                  <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                    <option value="">No account</option>
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </label>
                <label>Paid by
                  <select value={mode} onChange={(e) => setMode(e.target.value)}>{MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                </label>
              </div>
            </>
          )}

          {tab === 'TRANSFER' && (
            <div className="xfer">
              {[['From', accountId, setAccountId], ['To', toAccountId, setToAccountId]].map(([label, val, setVal], i) => (
                <div key={label} className="xferside">
                  <button type="button" className={`xfertile ${picking === label ? 'on' : ''}`} onClick={() => setPicking(picking === label ? '' : label)}>
                    <span className="plus">{val ? '🏦' : '+'}</span><small>{label}</small><strong>{(accounts.find((a) => String(a.id) === String(val)) || {}).name || 'Select'}</strong>
                  </button>
                  {i === 0 && <span className="xferarrow" aria-hidden="true">→</span>}
                  {picking === label && (
                    <div className="chips xferpick">{accounts.map((a) => <button key={a.id} type="button" className={`chip ${String(val) === String(a.id) ? 'on' : ''}`} onClick={() => { setVal(a.id); setPicking(''); }}>{a.name}</button>)}</div>
                  )}
                </div>
              ))}
            </div>
          )}
          {tab === 'TRANSFER' && accounts.length < 2 && <div className="alert warn">A transfer needs two accounts. Add them on the Accounts page.</div>}

          <label>Note
            <input maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} placeholder={tab === 'TRANSFER' ? 'e.g. Card bill' : 'e.g. Lunch #office'} />
          </label>
          {error && <div className="alert error" role="alert">{error}</div>}
          {flash && <div className="alert info" role="status">{flash}</div>}
          <div className="row end">
            <button type="button" className="btn ghost" disabled={busy} onClick={() => save(true)}>Save and add another</button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => save(false)}>{busy ? 'Saving...' : 'Save'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
