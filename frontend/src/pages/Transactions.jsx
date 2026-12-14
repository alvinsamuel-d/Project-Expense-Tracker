import DayList from '../components/DayList.jsx';
import { useState } from 'react';
import { categoryOptions } from '../lib/categories.js';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { download } from '../lib/download.js';
import { currentMonth } from '../lib/money.js';
import Money from '../components/Money.jsx';
import Pagination from '../components/Pagination.jsx';
import { applyReceiptChoice } from '../lib/receipt.js';
import TransactionForm from '../components/TransactionForm.jsx';
import { Empty, ErrorNote, Loading } from '../components/Status.jsx';

const EMPTY = { type: '', categoryId: '', from: '', to: '', q: '', tag: '' };

export default function Transactions() {
  const { store } = useApp();
  const [filters, setFilters] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState('');
  const [actionError, setActionError] = useState(null);

  const cats = useAsync(() => store.listCategories(), [store]);
  const view = applied.type === 'TRANSFER' ? 'TRANSFER' : applied.type;
  const transfers = useAsync(() => (view === 'TRANSFER' ? store.listTransfers() : Promise.resolve([])), [store, view]);
  const setView = (v) => { setPage(0); setFilters((f) => ({ ...f, type: v })); setApplied((a) => ({ ...a, type: v })); };
  const list = useAsync(() => (applied.type === 'TRANSFER' ? Promise.resolve({ content: [], totalPages: 0 }) : store.listTransactions({ ...applied, page, size: 10 })), [store, applied, page]);

  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  const apply = (e) => { e.preventDefault(); setPage(0); setApplied(filters); };
  const clear = () => { setFilters(EMPTY); setApplied(EMPTY); setPage(0); };

  async function remove(t) {
    if (!window.confirm(`Delete this ${t.category} transaction?`)) return;
    setActionError(null);
    try { await store.deleteTransaction(t.id); setMessage('Transaction deleted.'); list.reload(); } catch (e) { setActionError(e); }
  }

  async function save(req, choice) {
    const res = await store.updateTransaction(editing.id, req);
    let extra = '';
    try { await applyReceiptChoice(store, editing.id, choice); } catch (e) { extra = ` The receipt was not saved: ${e.message}`; }
    setEditing(null);
    setMessage((res.budgetWarning || 'Transaction updated.') + extra);
    list.reload();
  }

  async function exportCsv() {
    setActionError(null);
    try {
      const month = (applied.from || applied.to || currentMonth()).slice(0, 7);
      download(await store.exportCsv(month), `transactions-${month}.csv`);
    } catch (e) { setActionError(e); }
  }

  const rows = list.data?.content || [];
  return (
    <>
      <div className="page-head"><h2>Transactions</h2><button className="btn ghost" onClick={exportCsv}>Export CSV</button></div>

      <div className="segmented tri" role="tablist" aria-label="Show">
        {[['', 'All'], ['EXPENSE', 'Expense'], ['INCOME', 'Income'], ['TRANSFER', 'Transfers']].map(([v, l]) => (
          <button key={v || 'all'} role="tab" aria-selected={view === v} className={`${view === v ? 'active' : ''} ${v.toLowerCase()}`} onClick={() => setView(v)}>{l}</button>
        ))}
      </div>

      {view === 'TRANSFER' ? (
        <section className="card">
          <p className="hint">Money moved between your own accounts, such as paying a card bill. Transfers are not income or expense. Add one with the + button.</p>
          {transfers.loading && !transfers.data ? <Loading /> : (transfers.data || []).length === 0 ? <Empty>No transfers yet.</Empty> : (
            <div className="table-wrap"><table>
              <thead><tr><th>Date</th><th>From</th><th>To</th><th>Note</th><th className="num">Amount</th><th /></tr></thead>
              <tbody>
                {transfers.data.map((t) => (
                  <tr key={t.id}><td>{t.txnDate}</td><td>{t.fromAccount}</td><td>{t.toAccount}</td><td>{t.note || <span className="muted">-</span>}</td>
                    <td className="num"><Money value={t.amount} /></td>
                    <td className="actions"><button className="link danger" onClick={async () => { if (window.confirm('Delete this transfer?')) { try { await store.deleteTransfer(t.id); transfers.reload(); } catch (e) { setActionError(e); } } }}>Delete</button></td></tr>
                ))}
              </tbody>
            </table></div>
          )}
        </section>
      ) : (<>
      <form className="card filters" onSubmit={apply}>
        <input type="search" placeholder="Search note or category" value={filters.q} onChange={set('q')} aria-label="Search" />
        <select value={filters.categoryId} onChange={set('categoryId')} aria-label="Category">
          <option value="">All categories</option>
          {categoryOptions(cats.data || []).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <input type="text" placeholder="#tag" value={filters.tag} onChange={set('tag')} aria-label="Tag" style={{ width: '6rem' }} />
        <input type="date" value={filters.from} onChange={set('from')} aria-label="From date" />
        <input type="date" value={filters.to} onChange={set('to')} aria-label="To date" />
        <button className="btn primary">Apply</button>
        <button type="button" className="btn ghost" onClick={clear}>Clear</button>
      </form>

      {message && <div className={`alert ${/%|exceeded/.test(message) ? 'warn' : 'info'}`} role="status">{message}</div>}
      <ErrorNote error={actionError || list.error} onRetry={list.reload} />

      <section className="card">
        {list.loading && !list.data ? <Loading /> : rows.length === 0 ? <Empty>No transactions match.</Empty> : (
          <>
          <DayList rows={rows} onOpen={(t) => { setEditing(t); setMessage(''); }} />
          <details className="tablemode"><summary>Show as table (edit / delete)</summary>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Category</th><th>Note</th><th>Paid by</th><th className="num">Amount</th><th /></tr></thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id}>
                    <td>{t.txnDate}</td>
                    <td>{t.category}</td>
                    <td className="note">{t.note || <span className="muted">-</span>}{t.source === 'SMS' && <span className="tag">SMS</span>}{t.source === 'RECURRING' && <span className="tag">Auto</span>}{t.hasReceipt && <span className="tag" title="Receipt attached">Receipt</span>}
                      {(t.tags || []).map((g) => <button key={g} type="button" className="tag-chip link" onClick={() => { setFilters((f) => ({ ...f, tag: g })); setApplied((a) => ({ ...a, tag: g })); setPage(0); }}>#{g}</button>)}
                      {t.currency && <div className="muted small">{t.originalAmount} {t.currency} @ {t.fxRate}</div>}
                      {t.accountName && <div className="muted small">{t.accountName}</div>}</td>
                    <td>{t.paymentMode}</td>
                    <td className="num"><Money value={t.amount} className={t.type === 'INCOME' ? 'pos' : 'neg'} /></td>
                    <td className="actions">
                      <button className="link" onClick={() => { setEditing(t); setMessage(''); }}>Edit</button>
                      <button className="link danger" onClick={() => remove(t)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </details>
          </>
        )}
        <Pagination page={page} totalPages={list.data?.totalPages || 0} onPage={setPage} />
      </section>
      </>)}

      {editing && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Edit transaction" onClick={() => setEditing(null)}>
          <div className="card modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit transaction</h3>
            <TransactionForm categories={cats.data || []} initial={editing} submitLabel="Update" onSubmit={save} onCancel={() => setEditing(null)} />
          </div>
        </div>
      )}
    </>
  );
}
