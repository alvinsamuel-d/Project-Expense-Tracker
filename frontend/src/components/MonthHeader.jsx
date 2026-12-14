import { addMonths, monthLabel } from '../lib/money.js';
import Money from './Money.jsx';

/** The coloured band at the top of a page: month picker, expenses and income for that month. */
export default function MonthHeader({ month, onChange, expense, income, balance, title, expenseLabel = 'Expenses', incomeLabel = 'Income' }) {
  const [y, m] = month.split('-');
  return (
    <div className="monthband">
      {title && <div className="bandtitle">{title}</div>}
      <div className="bandrow" style={balance !== undefined ? { gridTemplateColumns: 'auto 1fr 1fr 1fr' } : undefined}>
        <div className="bandmonth">
          <button type="button" onClick={() => onChange(addMonths(month, -1))} aria-label="Previous month">‹</button>
          <div><small>{y}</small><strong title={monthLabel(month)}>{m}</strong></div>
          <button type="button" onClick={() => onChange(addMonths(month, 1))} aria-label="Next month">›</button>
        </div>
        <div className="bandnum"><small>{expenseLabel}</small><Money value={expense} /></div>
        <div className="bandnum"><small>{incomeLabel}</small><Money value={income} /></div>
        {balance !== undefined && <div className="bandnum"><small>Balance</small><Money value={balance} /></div>}
      </div>
    </div>
  );
}
