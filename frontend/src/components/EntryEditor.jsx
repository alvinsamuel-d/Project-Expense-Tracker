import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { applyReceiptChoice } from '../lib/receipt.js';
import TransactionForm from './TransactionForm.jsx';

/** Edit or delete one entry. Used by Home, Charts and the calendar. */
export default function EntryEditor({ entry, onClose, onChanged }) {
  const { store } = useApp();
  const cats = useAsync(() => store.listCategories(), [store]);
  async function save(req, choice) {
    await store.updateTransaction(entry.id, req);
    try { await applyReceiptChoice(store, entry.id, choice); } catch { /* receipt is optional */ }
    onChanged(); onClose();
  }
  async function remove() {
    if (!window.confirm(`Delete this ${entry.category} entry?`)) return;
    await store.deleteTransaction(entry.id);
    onChanged(); onClose();
  }
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label="Edit entry" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card modal">
        <div className="row between"><h3>Edit entry</h3><button className="link danger" onClick={remove}>Delete</button></div>
        <TransactionForm categories={cats.data || []} initial={entry} submitLabel="Update" onSubmit={save} onCancel={onClose} />
      </div>
    </div>
  );
}
