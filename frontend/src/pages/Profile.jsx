import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';

const ITEMS = [
  ['Manage', [['/categories', '🏷️', 'Category settings'], ['/accounts', '🏦', 'Manage accounts'], ['/budgets', '🎯', 'Budget settings'], ['/recurring', '🔁', 'Recurring'], ['/goals', '🐷', 'Savings goals'], ['/groups', '👥', 'Shared groups']]],
  ['Tools', [['/calendar', '📅', 'Calendar'], ['/transactions', '🧾', 'All transactions and search'], ['/import', '📥', 'Import from SMS or bank file'], ['/statements', '📄', 'Statements, PDF and Excel']]],
  ['Account', [['/security', '🔒', 'Security and sign-ins'], ['/settings', '⚙️', 'Settings, backup and reminders']]],
];

export default function Profile() {
  const { user, mode, privacy, setPrivacy, logout } = useApp();
  const isAdmin = mode === 'cloud' && user?.role === 'ADMIN';
  return (
    <>
      <div className="monthband profilehead">
        <span className="avatar big">{(user?.name || '?').slice(0, 1).toUpperCase()}</span>
        <div><strong>{user?.name}</strong><br /><small>{user?.email} · {mode === 'cloud' ? 'Cloud' : 'Local'}</small></div>
      </div>
      <button type="button" className="card menuitem" onClick={() => setPrivacy(!privacy)}><span className="ico">{privacy ? '🙈' : '👁'}</span><span className="grow">Privacy mode (hide amounts)</span><b>{privacy ? 'On' : 'Off'}</b></button>
      {isAdmin && <Link className="card menuitem" to="/admin"><span className="ico">🛡️</span><span className="grow">Admin portal</span>›</Link>}
      {ITEMS.map(([title, rows]) => (
        <section key={title}>
          <h3 className="menutitle">{title}</h3>
          {rows.map(([to, icon, label]) => <Link key={to} className="card menuitem" to={to}><span className="ico">{icon}</span><span className="grow">{label}</span>›</Link>)}
        </section>
      ))}
      <button type="button" className="btn ghost wide" onClick={() => logout()}>Sign out</button>
    </>
  );
}
