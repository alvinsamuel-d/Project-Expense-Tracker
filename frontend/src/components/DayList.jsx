import Money from './Money.jsx';
import CatIcon from './CatIcon.jsx';

/** Transactions grouped by day, newest first, with the day's income and expense in the header. */
export default function DayList({ rows, onOpen }) {
  const days = [];
  for (const t of rows) {
    let d = days[days.length - 1];
    if (!d || d.date !== t.txnDate) { d = { date: t.txnDate, items: [], income: 0, expense: 0 }; days.push(d); }
    d.items.push(t);
    d[t.type === 'INCOME' ? 'income' : 'expense'] += Number(t.amount) || 0;
  }
  return (
    <div className="daylist">
      {days.map((d) => {
        const dt = new Date(`${d.date}T00:00:00`);
        return (
          <section key={d.date}>
            <div className="dayhead">
              <span>{dt.getMonth() + 1}/{dt.getDate()} <small>{dt.toLocaleDateString('en-IN', { weekday: 'long' })}</small></span>
              <span className="daysum">{d.expense > 0 && <>Expenses: <Money value={d.expense} /></>} {d.income > 0 && <>Income: <Money value={d.income} /></>}</span>
            </div>
            <ul>
              {d.items.map((t) => (
                <li key={t.id}>
                  <button type="button" className="dayrow" onClick={() => onOpen && onOpen(t)}>
                    <CatIcon name={t.category} />
                    <span className="grow"><strong>{t.category}</strong>{t.note ? <small className="muted"> · {t.note}</small> : null}<br /><small className="muted">{t.accountName || t.paymentMode}{(t.tags || []).map((g) => ` #${g}`).join('')}</small></span>
                    <Money value={t.amount} className={t.type === 'INCOME' ? 'pos' : 'neg'} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
