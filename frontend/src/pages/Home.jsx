import { useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { currentMonth } from '../lib/money.js';
import MonthHeader from '../components/MonthHeader.jsx';
import DayList from '../components/DayList.jsx';
import EntryEditor from '../components/EntryEditor.jsx';
import Money from '../components/Money.jsx';
import { Empty, ErrorNote, Loading } from '../components/Status.jsx';

/** Home: the month at a glance and every entry, grouped by day. */
export default function Home() {
  const { store } = useApp();
  const [month, setMonth] = useState(currentMonth());
  const [editing, setEditing] = useState(null);
  const { data, error, loading, reload } = useAsync(async () => {
    const [y, m] = month.split('-').map(Number);
    const from = `${month}-01`;
    const to = `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
    const [summary, transfers] = await Promise.all([store.summary(month), store.listTransfers()]);
    const rows = [];
    for (let page = 0; page < 20; page++) {
      const r = await store.listTransactions({ from, to, page, size: 100 });
      rows.push(...r.content);
      if (page + 1 >= r.totalPages) break;
    }
    return { summary, rows, transfers: transfers.filter((t) => t.txnDate.slice(0, 7) === month) };
  }, [store, month]);
  const s = data?.summary;
  return (
    <>
      <MonthHeader title="Money Manager" month={month} onChange={setMonth} expense={s ? s.totalExpense : 0} income={s ? s.totalIncome : 0} balance={s ? s.balance : 0} />
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : data && data.rows.length === 0 && data.transfers.length === 0 ? <Empty>No records. Tap + to add your first one.</Empty> : data && (
        <section className="card">
          <DayList rows={data.rows} onOpen={setEditing} />
          {data.transfers.length > 0 && (
            <>
              <h3 className="toplists">Transfers</h3>
              <ul className="list">
                {data.transfers.map((t) => <li key={t.id} className="catrow"><span className="grow">{t.txnDate.slice(5)} · {t.fromAccount} → {t.toAccount}{t.note ? ` · ${t.note}` : ''}</span><Money value={t.amount} /></li>)}
              </ul>
            </>
          )}
        </section>
      )}
      {editing && <EntryEditor entry={editing} onClose={() => setEditing(null)} onChanged={reload} />}
    </>
  );
}
