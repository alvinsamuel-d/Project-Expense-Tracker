import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { todayIso } from '../lib/money.js';

const KEY = 'et.reminder.dismissed';

function dismissedToday() {
  try { return sessionStorage.getItem(KEY) === todayIso(); } catch { return false; }
}

/** Monthly checklist: is the budget set, is recent spending recorded, are account balances current. */
export default function ReminderBanner() {
  const { store } = useApp();
  const status = useAsync(() => store.reminderStatus(), [store]);
  const [hidden, setHidden] = useState(dismissedToday);
  const s = status.data;
  if (hidden || !s || !s.todo || s.todo.length === 0) return null;
  const dismiss = () => { try { sessionStorage.setItem(KEY, todayIso()); } catch { /* ignore */ } setHidden(true); };
  return (
    <div className="alert warn reminder" role="status">
      <strong>Time to update your details</strong>
      <ul>{s.todo.map((t) => <li key={t}>{t}</li>)}</ul>
      <div className="row">
        <Link to="/budgets">Budgets</Link><Link to="/assets">Assets</Link><Link to="/accounts">Accounts</Link>
        <button className="link" onClick={dismiss}>Remind me later</button>
      </div>
    </div>
  );
}
