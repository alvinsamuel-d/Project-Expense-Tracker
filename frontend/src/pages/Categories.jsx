import { useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { categoryTree } from '../lib/categories.js';
import CatIcon from '../components/CatIcon.jsx';
import { Modal } from '../components/ui.jsx';
import { Empty, ErrorNote, Loading } from '../components/Status.jsx';

/** Category settings: Expense / Income tabs, coloured icons, delete, "+ Sub" and a bottom "Add category" button. */
export default function Categories() {
  const { store } = useApp();
  const { data, error, loading, reload } = useAsync(() => store.listCategories(), [store]);
  const [tab, setTab] = useState('EXPENSE');
  const [adding, setAdding] = useState(null); // { parentId }
  const [name, setName] = useState('');
  const [formError, setFormError] = useState('');

  const tree = categoryTree(data || [], tab);
  const parentName = adding && adding.parentId ? (data || []).find((c) => c.id === adding.parentId)?.name : null;

  async function add(e) {
    e.preventDefault();
    setFormError('');
    try {
      await store.createCategory({ name: name.trim(), type: tab, parentId: adding.parentId || null });
      setName(''); setAdding(null); reload();
    } catch (err) { setFormError(err.message); }
  }
  async function remove(c) {
    if (!window.confirm(`Delete the category "${c.name}"? This only works when nothing uses it.`)) return;
    setFormError('');
    try { await store.deleteCategory(c.id); reload(); } catch (err) { setFormError(err.message); }
  }

  return (
    <>
      <div className="monthband">
        <div className="bandtitle">Category settings</div>
        <div className="segmented tri onband" role="tablist">
          {[['EXPENSE', 'Expense'], ['INCOME', 'Income']].map(([v, l]) => <button key={v} role="tab" aria-selected={tab === v} className={tab === v ? 'active' : ''} onClick={() => setTab(v)}>{l}</button>)}
        </div>
      </div>
      {formError && !adding && <div className="alert error" role="alert">{formError}</div>}
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : tree.length === 0 ? <Empty>No categories yet.</Empty> : (
        <section className="card catlist">
          {tree.map((c) => (
            <div key={c.id}>
              <div className="catline">
                <CatIcon name={c.name} size={42} solid /><span className="grow">{c.name}</span>
                <button className="iconbtn" title="Add subcategory" aria-label={`Add subcategory under ${c.name}`} onClick={() => setAdding({ parentId: c.id })}>＋</button>
                <button className="iconbtn danger" title="Delete" aria-label={`Delete ${c.name}`} onClick={() => remove(c)}>🗑</button>
              </div>
              {c.children.map((s) => (
                <div key={s.id} className="catline sub">
                  <CatIcon name={s.name} size={30} solid /><span className="grow">{s.name}</span>
                  <button className="iconbtn danger" title="Delete" aria-label={`Delete ${s.name}`} onClick={() => remove(s)}>🗑</button>
                </div>
              ))}
            </div>
          ))}
        </section>
      )}
      <button type="button" className="addbar" onClick={() => { setFormError(''); setAdding({ parentId: null }); }}>＋ Add category</button>
      {adding && (
        <Modal title={parentName ? `New subcategory under ${parentName}` : `New ${tab === 'EXPENSE' ? 'expense' : 'income'} category`} onClose={() => setAdding(null)}>
          <form className="form" onSubmit={add}>
            {formError && <div className="alert error" role="alert">{formError}</div>}
            <label>Name<input autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Groceries" /></label>
            <div className="row"><CatIcon name={name || '?'} size={42} solid /><span className="hint">The icon follows the name.</span></div>
            <button className="btn primary wide" disabled={!name.trim()}>Save</button>
          </form>
        </Modal>
      )}
    </>
  );
}
