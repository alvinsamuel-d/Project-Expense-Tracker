import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { resolveCategoryId } from '../lib/calc.js';
import { categoryOptions } from '../lib/categories.js';
import { extractMessages } from '../lib/smsFile.js';
import { applyRuleNames, parseStatementCsv } from '../lib/statementCsv.js';
import { keywordFromMerchant } from '../lib/features.js';
import { todayIso } from '../lib/money.js';
import Money from '../components/Money.jsx';
import { ErrorNote } from '../components/Status.jsx';

const MAX_FILE_BYTES = 25 * 1024 * 1024;

export default function ImportSms() {
  const { store } = useApp();
  const cats = useAsync(() => store.listCategories(), [store]);
  const [tab, setTab] = useState('sms');          // sms | statement
  const [remember, setRemember] = useState(true);
  const [text, setText] = useState('');
  const [rows, setRows] = useState(null);       // preview rows
  const [unparseable, setUnparseable] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  async function preview(messages) {
    setError(''); setResult(null); setBusy(true);
    try {
      if (!messages.length) throw new Error('No messages found');
      const { items, unparseable: bad } = await store.parseBatch(messages);
      const all = cats.data || [];
      setRows(items.map((p, i) => ({
        key: i, p, selected: !p.duplicate,
        categoryId: resolveCategoryId(all, p.suggestedCategory, p.type),
      })));
      setUnparseable(bad);
    } catch (e) { setError(e.message); setRows(null); } finally { setBusy(false); }
  }

  async function onStatement(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setError(''); setResult(null);
    if (file.size > MAX_FILE_BYTES) return setError('That file is too large (limit 25 MB).');
    if (/\.pdf$/i.test(file.name)) return setError('PDF statements cannot be read reliably. In your bank\'s net banking, download the statement as CSV (or Excel, then save as CSV) and upload that.');
    setBusy(true);
    try {
      const { items, skipped } = parseStatementCsv(await file.text(), file.name);
      const ruled = applyRuleNames(items, await store.listRules());
      const all = cats.data || [];
      setRows(ruled.map((p, i) => ({ key: i, p, selected: true, categoryId: resolveCategoryId(all, p.suggestedCategory, p.type) })));
      setUnparseable(skipped);
    } catch (err) { setError(err.message); setRows(null); } finally { setBusy(false); }
  }

  async function onFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return setError('That file is too large (limit 25 MB).');
    const content = await file.text();
    await preview(extractMessages(file.name, content).map((m) => ({ body: m.body, date: m.date || todayIso() })));
  }

  const pasted = () => preview(extractMessages('pasted.txt', text).map((m) => ({ body: m.body, date: todayIso() })));

  const selected = useMemo(() => (rows || []).filter((r) => r.selected), [rows]);

  async function save() {
    setError('');
    if (selected.some((r) => !r.categoryId)) return setError('Choose a category for every selected row.');
    setBusy(true);
    try {
      const res = await store.createBatch(selected.map(({ p, categoryId }) => ({
        amount: p.amount, type: p.type, categoryId, txnDate: p.date, note: p.note,
        paymentMode: p.paymentMode, sourceRef: p.sourceRef, source: 'SMS',
      })));
      if (remember) {
        // teach the app: where the user picked a different category than suggested, remember the merchant
        const learned = new Set();
        for (const { p, categoryId } of selected) {
          const guess = resolveCategoryId(cats.data || [], p.suggestedCategory, p.type);
          const kw = keywordFromMerchant(p.merchant);
          if (kw && String(categoryId) !== String(guess) && !learned.has(kw)) {
            learned.add(kw);
            try { await store.saveRule({ keyword: kw, categoryId }); } catch { /* a rule that cannot be saved is not important */ }
          }
        }
        if (learned.size) res.learned = learned.size;
      }
      setResult(res); setRows(null); setText('');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  const update = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const catsFor = (type) => (cats.data || []).filter((c) => c.type === type);

  return (
    <>
      <div className="page-head"><h2>Import from messages</h2></div>
      <ErrorNote error={cats.error} onRetry={cats.reload} />
      {cats.data && cats.data.length === 0 && (
        <div className="alert warn" role="alert">You have no categories yet, so messages cannot be saved. Create some on the Categories page first.</div>
      )}
      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={tab === 'sms'} className={tab === 'sms' ? 'active' : ''} onClick={() => { setTab('sms'); setRows(null); setError(''); }}>Messages</button>
        <button role="tab" aria-selected={tab === 'statement'} className={tab === 'statement' ? 'active' : ''} onClick={() => { setTab('statement'); setRows(null); setError(''); }}>Bank statement (CSV)</button>
      </div>
      {tab === 'statement' && (
        <section className="card narrow">
          <p className="hint">
            In your bank's net banking, download the account statement as <strong>CSV</strong> and upload it here. The file needs a date column and either
            debit and credit columns or one amount column. Everything is shown for review first, and rows you already imported are skipped.
            PDF statements are not supported because every bank lays them out differently.
          </p>
          <label className="form">Upload a statement (.csv)
            <input type="file" accept=".csv,text/csv,text/plain" onChange={onStatement} disabled={busy || !cats.data} />
          </label>
        </section>
      )}
      {tab === 'sms' && (<>
      <section className="card narrow">
        <p className="hint">
          A web page cannot read your phone's inbox. Export your messages from your phone (for example with the
          "SMS Backup &amp; Restore" app, which makes an XML file), then upload the file here. You can also paste several messages.
          Everything is shown for review first and nothing is saved until you confirm.
        </p>
        <label className="form">Upload a file (.xml, .csv or .txt)
          <input type="file" accept=".xml,.csv,.txt,text/xml,text/csv,text/plain" onChange={onFile} disabled={busy || !cats.data} />
        </label>
        <label className="form">...or paste messages (separate them with a blank line)
          <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="row end"><button className="btn primary" disabled={busy || !cats.data || !text.trim()} onClick={pasted}>{busy ? 'Reading...' : 'Read messages'}</button></div>
      </section>
      </>)}

      {error && <div className="alert error" role="alert">{error}</div>}
      {result && (
        <div className="alert info" role="status">
          Saved {result.saved} transaction(s){result.skippedDuplicates ? `, skipped ${result.skippedDuplicates} already imported` : ''}.
          {result.learned ? ` Learned ${result.learned} merchant${result.learned === 1 ? '' : 's'} from your category choices.` : ''}
        </div>
      )}

      {rows && (
        <section className="card">
          <div className="row between">
            <h3>{rows.length} transaction(s) found</h3>
            <span className="muted">{unparseable} {tab === 'statement' ? 'row(s) skipped (totals, opening balance)' : 'message(s) ignored (OTPs, offers, balance alerts)'}</span>
          </div>
          {rows.length === 0 ? <p className="empty">No bank, card or UPI transactions were found.</p> : (
            <>
              <div className="table-wrap">
                <table>
                  <thead><tr>
                    <th><input type="checkbox" aria-label="Select all" checked={selected.length === rows.length}
                      onChange={(e) => setRows(rows.map((r) => ({ ...r, selected: e.target.checked })))} /></th>
                    <th>Date</th><th>Details</th><th>Category</th><th className="num">Amount</th>
                  </tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.key} className={r.p.duplicate ? 'dim' : ''}>
                        <td><input type="checkbox" aria-label="Include" checked={r.selected} onChange={(e) => update(r.key, { selected: e.target.checked })} /></td>
                        <td>{r.p.date}</td>
                        <td>{r.p.note}<div className="muted">{r.p.paymentMode}{r.p.duplicate && ' · already imported'}</div></td>
                        <td>
                          <select value={r.categoryId ?? ''} onChange={(e) => update(r.key, { categoryId: e.target.value })} aria-label="Category">
                            {categoryOptions(cats.data || [], r.p.type).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                          </select>
                        </td>
                        <td className="num"><Money value={r.p.amount} className={r.p.type === 'INCOME' ? 'pos' : 'neg'} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember my category choices for next time</label>
              <div className="row end">
                <button className="btn ghost" onClick={() => setRows(null)}>Cancel</button>
                <button className="btn primary" disabled={busy || selected.length === 0} onClick={save}>Save {selected.length} selected</button>
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}
