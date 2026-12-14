import { addMonths, monthLabel } from '../lib/money.js';

export function Loading({ error, onRetry }) {
  if (error) {
    return (
      <div className="banner error" role="alert">
        {error.message || 'Something went wrong'} {onRetry && <button type="button" className="link" onClick={onRetry}>Try again</button>}
      </div>
    );
  }
  return <p className="muted">Loading…</p>;
}

export function MonthPicker({ month, onChange }) {
  return (
    <div className="monthpicker">
      <button type="button" className="btn ghost" onClick={() => onChange(addMonths(month, -1))} aria-label="Previous month">‹</button>
      <strong>{monthLabel(month)}</strong>
      <button type="button" className="btn ghost" onClick={() => onChange(addMonths(month, 1))} aria-label="Next month">›</button>
    </div>
  );
}

export function Pager({ page, totalPages, onChange }) {
  if (totalPages <= 1) return null;
  return (
    <div className="pager">
      <button type="button" className="btn ghost" disabled={page <= 0} onClick={() => onChange(page - 1)}>Previous</button>
      <span className="muted small">Page {page + 1} of {totalPages}</span>
      <button type="button" className="btn ghost" disabled={page + 1 >= totalPages} onClick={() => onChange(page + 1)}>Next</button>
    </div>
  );
}

export function Modal({ title, onClose, children }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between"><h3>{title}</h3><button type="button" className="btn ghost" onClick={onClose} aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  );
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const sameId = (a, b) => String(a) === String(b);
