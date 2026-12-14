import { useEffect, useState } from 'react';
import { categoryOptions } from '../lib/categories.js';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { MAX_BYTES, receiptUrl } from '../lib/receipt.js';
import { todayIso } from '../lib/money.js';

const MODES = [['CASH', 'Cash'], ['CARD', 'Card'], ['UPI', 'UPI'], ['BANK', 'Bank transfer'], ['OTHER', 'Other']];

/** Add / edit form. `initial` may hold values from a parsed SMS (including sourceRef). */
export default function TransactionForm({ categories, initial, submitLabel = 'Save', onSubmit, onCancel }) {
  const { store } = useApp();
  const accounts = useAsync(() => store.listAccounts(), [store]);
  const [receiptFile, setReceiptFile] = useState(null);
  const [removeReceipt, setRemoveReceipt] = useState(false);
  const [viewUrl, setViewUrl] = useState('');
  const [form, setForm] = useState(() => build(initial));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { setForm(build(initial)); setError(''); setReceiptFile(null); setRemoveReceipt(false); }, [initial]);
  useEffect(() => () => { if (viewUrl) URL.revokeObjectURL(viewUrl); }, [viewUrl]);

  const options = categoryOptions(categories, form.type);
  useEffect(() => {
    if (!options.some((c) => String(c.id) === String(form.categoryId))) {
      setForm((f) => ({ ...f, categoryId: options[0] ? options[0].id : '' }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.type, categories]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    const amount = Number(form.amount);
    if (!form.amount || !(amount > 0)) return setError('Amount must be greater than 0');
    if (!form.categoryId) return setError('Choose a category');
    if (!form.txnDate) return setError('Choose a date');
    const foreign = form.currency.trim() && form.currency.trim().toUpperCase() !== 'INR';
    if (foreign && !(Number(form.fxRate) > 0)) return setError(`Enter the exchange rate to INR for ${form.currency.trim().toUpperCase()}`);
    if (receiptFile && receiptFile.size > MAX_BYTES) return setError('The photo is larger than 3 MB');
    setBusy(true);
    try {
      await onSubmit({
        amount, type: form.type, categoryId: form.categoryId, txnDate: form.txnDate,
        note: form.note.trim(), paymentMode: form.paymentMode, accountId: form.accountId || null,
        ...(foreign ? { currency: form.currency.trim().toUpperCase(), fxRate: Number(form.fxRate) } : {}),
        ...(form.sourceRef ? { sourceRef: form.sourceRef, source: 'SMS' } : {}),
      }, { receiptFile, removeReceipt });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="segmented" role="group" aria-label="Type">
        {['EXPENSE', 'INCOME'].map((t) => (
          <button type="button" key={t} className={form.type === t ? 'active' : ''} onClick={() => setForm((f) => ({ ...f, type: t }))}>
            {t === 'EXPENSE' ? 'Expense' : 'Income'}
          </button>
        ))}
      </div>
      <div className="grid2">
        <label>Amount (&#8377;)
          <input type="number" inputMode="decimal" step="0.01" min="0" value={form.amount} onChange={set('amount')} placeholder="0.00" autoFocus />
        </label>
        <label>Date
          <input type="date" value={form.txnDate} onChange={set('txnDate')} />
        </label>
        <label>Category
          <select value={form.categoryId} onChange={set('categoryId')}>
            {options.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <label>Paid by
          <select value={form.paymentMode} onChange={set('paymentMode')}>
            {MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>
      <label>Note (optional)
        <input type="text" maxLength={255} value={form.note} onChange={set('note')} placeholder="e.g. Cab to airport #trip" />
        <span className="hint">Add #tags such as #trip or #office to total them across categories later.</span>
      </label>
      <details>
        <summary>More: account, other currency, receipt photo</summary>
        <div className="grid2">
          <label>Account
            <select value={form.accountId} onChange={set('accountId')}>
              <option value="">None</option>
              {(accounts.data || []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label>Currency
            <input value={form.currency} maxLength={3} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase().replace(/[^A-Z]/g, '') }))} placeholder="INR" />
          </label>
          {form.currency && form.currency !== 'INR' && (
            <label>Rate: 1 {form.currency} = how many INR
              <input type="number" step="0.000001" min="0" value={form.fxRate} onChange={set('fxRate')} />
              <span className="hint">The amount above is in {form.currency}. It is saved in rupees using this rate, and the original is kept.</span>
            </label>
          )}
          <label>Receipt photo (JPEG, PNG or WebP, up to 3 MB)
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { setReceiptFile((e.target.files && e.target.files[0]) || null); setRemoveReceipt(false); }} />
          </label>
        </div>
        {initial && initial.hasReceipt && !removeReceipt && !receiptFile && (
          <div className="row">
            <span className="muted">A receipt is attached.</span>
            <button type="button" className="link" onClick={async () => { try { setViewUrl(await receiptUrl(store, initial.id)); } catch (e) { setError(e.message); } }}>View</button>
            <button type="button" className="link danger" onClick={() => setRemoveReceipt(true)}>Remove</button>
          </div>
        )}
        {removeReceipt && <p className="muted">The receipt will be removed when you save.</p>}
        {viewUrl && <img className="receipt-img" src={viewUrl} alt="Receipt" />}
      </details>
      {options.length === 0 && categories.length > 0 && (
        <div className="alert warn">No {form.type === 'EXPENSE' ? 'expense' : 'income'} categories yet. Create one on the Categories page.</div>
      )}
      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="row end">
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>}
        <button className="btn primary" disabled={busy}>{busy ? 'Saving...' : submitLabel}</button>
      </div>
    </form>
  );
}

function build(initial) {
  const i = initial || {};
  return {
    type: i.type || 'EXPENSE',
    amount: i.originalAmount != null ? String(i.originalAmount) : i.amount !== undefined && i.amount !== null ? String(i.amount) : '',
    txnDate: i.txnDate || todayIso(),
    categoryId: i.categoryId ?? '',
    paymentMode: i.paymentMode || 'CASH',
    note: i.note || '',
    sourceRef: i.sourceRef || '',
    accountId: i.accountId ?? '',
    currency: i.currency || '',
    fxRate: i.fxRate ?? '',
  };
}
