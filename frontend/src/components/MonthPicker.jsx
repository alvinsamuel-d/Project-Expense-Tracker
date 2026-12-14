import { addMonths, monthLabel } from '../lib/money.js';

export default function MonthPicker({ month, onChange }) {
  return (
    <div className="month-picker">
      <button className="btn ghost" aria-label="Previous month" onClick={() => onChange(addMonths(month, -1))}>&lsaquo;</button>
      <strong>{monthLabel(month)}</strong>
      <button className="btn ghost" aria-label="Next month" onClick={() => onChange(addMonths(month, 1))}>&rsaquo;</button>
    </div>
  );
}
