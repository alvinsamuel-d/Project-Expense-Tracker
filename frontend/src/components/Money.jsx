import { useApp } from '../context/AppContext.jsx';
import { MASKED, formatMoney } from '../lib/money.js';

/** Shows an amount, or a mask while privacy mode is on. */
export default function Money({ value, className = '' }) {
  const { privacy } = useApp();
  return <span className={`money ${privacy ? 'masked' : ''} ${className}`}>{privacy ? MASKED : formatMoney(value)}</span>;
}
