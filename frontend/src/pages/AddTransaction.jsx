import { useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { resolveCategoryId } from '../lib/calc.js';
import { todayIso } from '../lib/money.js';
import { applyReceiptChoice } from '../lib/receipt.js';
import TransactionForm from '../components/TransactionForm.jsx';
import { ErrorNote, Loading } from '../components/Status.jsx';

export default function AddTransaction() {
  const { store } = useApp();
  const cats = useAsync(() => store.listCategories(), [store]);
  const [tab, setTab] = useState('manual');
  const [sms, setSms] = useState('');
  const [parsed, setParsed] = useState(null);
  const [parseError, setParseError] = useState('');
  const [message, setMessage] = useState(null); // { text, warn }
  const [formKey, setFormKey] = useState(0);

  async function read() {
    setParseError(''); setParsed(null); setMessage(null);
    try {
      const p = await store.parseMessage({ body: sms.trim(), date: todayIso() });
      setParsed({
        amount: p.amount, type: p.type, txnDate: p.date, paymentMode: p.paymentMode,
        note: p.note, sourceRef: p.sourceRef, duplicate: p.duplicate, merchant: p.merchant,
        categoryId: resolveCategoryId(cats.data || [], p.suggestedCategory, p.type),
      });
    } catch (e) { setParseError(e.message); }
  }

  async function save(req, choice) {
    const res = await store.createTransaction(req);
    let receiptNote = '';
    try { await applyReceiptChoice(store, res.id, choice); } catch (e) { receiptNote = ` The receipt was not saved: ${e.message}`; }
    if (receiptNote) res.budgetWarning = (res.budgetWarning || 'Transaction saved.') + receiptNote;
    setMessage({ text: res.budgetWarning || 'Transaction saved.', warn: !!res.budgetWarning });
    setParsed(null); setSms(''); setFormKey((k) => k + 1);
  }

  if (cats.loading && !cats.data) return <Loading />;
  return (
    <>
      <div className="page-head"><h2>Add transaction</h2></div>
      <ErrorNote error={cats.error} onRetry={cats.reload} />
      {cats.data && cats.data.length === 0 && (
        <div className="alert warn" role="alert">You have no categories yet. Create some on the Categories page first.</div>
      )}
      {message && <div className={`alert ${message.warn ? 'warn' : 'info'}`} role="status">{message.text}</div>}

      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={tab === 'manual'} className={tab === 'manual' ? 'active' : ''} onClick={() => setTab('manual')}>Manual entry</button>
        <button role="tab" aria-selected={tab === 'sms'} className={tab === 'sms' ? 'active' : ''} onClick={() => setTab('sms')}>Paste a message</button>
      </div>

      {tab === 'manual' && (
        <section className="card narrow">
          <TransactionForm key={formKey} categories={cats.data || []} onSubmit={save} />
        </section>
      )}

      {tab === 'sms' && (
        <section className="card narrow">
          <label className="form">Bank, card or UPI message
            <textarea rows={4} maxLength={1000} value={sms} onChange={(e) => setSms(e.target.value)}
              placeholder="Rs.450.50 debited from A/c XX1234 on 05-11-26 to VPA swiggy@icici ..." />
          </label>
          <div className="row end"><button className="btn primary" disabled={!sms.trim()} onClick={read}>Read message</button></div>
          {parseError && <div className="alert error" role="alert">{parseError}</div>}
          {parsed && (
            <>
              <hr />
              {parsed.duplicate
                ? <div className="alert warn">This message was already imported. Saving it again is blocked.</div>
                : <p className="hint">We found this in the message. Check it, change anything that is wrong, then save.</p>}
              <TransactionForm categories={cats.data || []} initial={parsed} submitLabel="Save transaction" onSubmit={save} onCancel={() => setParsed(null)} />
            </>
          )}
        </section>
      )}
    </>
  );
}
