import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { addMonths, currentMonth, monthLabel } from '../lib/money.js';
import CategoryBreakdown from '../components/CategoryBreakdown.jsx';
import { ErrorNote, Loading } from '../components/Status.jsx';

/** Charts: Expenses / Income toggle, a scrolling month strip, the donut and the top list. */
export default function Charts() {
  const { store } = useApp();
  const [type, setType] = useState('EXPENSE');
  const [month, setMonth] = useState(currentMonth());
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => addMonths(currentMonth(), i - 11)), []);
  const { data, error, loading, reload } = useAsync(() => store.byCategory(month, type), [store, month, type]);
  return (
    <>
      <div className="monthband">
        <div className="bandtitle">Charts</div>
        <div className="segmented tri onband" role="tablist">
          {[['EXPENSE', 'Expenses'], ['INCOME', 'Income']].map(([v, l]) => <button key={v} role="tab" aria-selected={type === v} className={type === v ? 'active' : ''} onClick={() => setType(v)}>{l}</button>)}
        </div>
      </div>
      <div className="monthstrip" role="tablist" aria-label="Month">
        {months.map((m) => <button key={m} role="tab" aria-selected={m === month} className={m === month ? 'on' : ''} onClick={() => setMonth(m)} ref={(el) => { if (el && m === month) el.scrollIntoView?.({ inline: 'center', block: 'nearest' }); }}>{monthLabel(m, true)}</button>)}
      </div>
      <ErrorNote error={error} onRetry={reload} />
      <section className="card">
        {loading && !data ? <Loading /> : <CategoryBreakdown items={data || []} empty="No records" />}
      </section>
    </>
  );
}
