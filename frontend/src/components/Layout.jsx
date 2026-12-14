import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import QuickAdd from './QuickAdd.jsx';
import ReminderBanner from './ReminderBanner.jsx';
import { useApp } from '../context/AppContext.jsx';

// The same groups, in the same order, everywhere (side menu, "More" sheet).
const GROUPS = [
  ['Daily', [['/', 'Home', '🏠', true], ['/charts', 'Charts', '🥧'], ['/calendar', 'Calendar', '📅'], ['/transactions', 'Transactions', '🧾']]],
  ['Plan', [['/budgets', 'Budgets', '🎯'], ['/accounts', 'Accounts', '🏦'], ['/assets', 'Assets', '📈'], ['/goals', 'Goals', '🐷'], ['/recurring', 'Recurring', '🔁']]],
  ['Insights', [['/reports', 'Reports', '📊'], ['/statements', 'Statements', '📄']]],
  ['Tools', [['/import', 'Import', '📥'], ['/categories', 'Categories', '🏷️'], ['/groups', 'Groups', '👥']]],
  ['Account', [['/profile', 'Profile', '👤'], ['/security', 'Security', '🔒'], ['/settings', 'Settings', '⚙️']]],
];

export default function Layout() {
  const { user, mode, privacy, setPrivacy, logout } = useApp();
  const [adding, setAdding] = useState(false);
  const [refresh, setRefresh] = useState(0); // bumps after a quick add so the open page reloads
  const location = useLocation();
  const isAdmin = mode === 'cloud' && user?.role === 'ADMIN';
  const isDemo = user?.email === 'demo@expense.app' || user?.email === 'demo';
  const groups = isAdmin ? [['Admin', [['/admin', 'Admin portal', '🛡️']]], ...GROUPS] : GROUPS;
  const link = ([to, label, icon, end]) => (
    <NavLink key={to} to={to} end={end} ><span className="ico" aria-hidden="true">{icon}</span>{label}</NavLink>
  );
  return (
    <div className="shell">
      <aside className="side" aria-label="Main">
        <div className="brand">Expense Tracker</div>
        {groups.map(([title, items]) => (
          <div key={title} className="navgroup"><div className="navtitle">{title}</div>{items.map(link)}</div>
        ))}
      </aside>
      <div className="body">
        <header className="topbar">
          <div className="brand mobile-only">Expense Tracker</div>
          <div className="top-actions">
            <span className={`pill ${mode}`} title={mode === 'cloud' ? 'Data is stored on the server (MySQL)' : 'Data is stored only in this browser'}>{mode === 'cloud' ? 'Cloud' : 'Local'}</span>
            {isDemo && <span className="pill demo">Demo</span>}
            {isAdmin && <span className="pill admin">Admin</span>}
            <button className={`btn ghost ${privacy ? 'on' : ''}`} aria-pressed={privacy} onClick={() => setPrivacy(!privacy)} title="Hide or show all amounts">{privacy ? '🙈 Hidden' : '👁 Amounts'}</button>
            <span className="who">{user?.name}</span>
            <button className="btn ghost" onClick={() => logout()}>Sign out</button>
          </div>
        </header>
        <main className="content" key={`${location.pathname}-${refresh}`}>
          <ReminderBanner />
          <Outlet />
        </main>
      </div>
      <button className="fab" onClick={() => setAdding(true)} aria-label="Add expense, income or transfer" title="Add">+</button>
      <nav className="tabbar" aria-label="Quick navigation">
        {link(['/', 'Home', '🏠', true])}
        {link(['/charts', 'Charts', '🥧'])}
        <button type="button" className="tabplus" onClick={() => setAdding(true)} aria-label="Add expense, income or transfer">+</button>
        {link(['/reports', 'Reports', '📊'])}
        {link(['/profile', 'Profile', '👤'])}
      </nav>
      {adding && <QuickAdd onClose={() => setAdding(false)} onSaved={() => setRefresh((n) => n + 1)} />}
    </div>
  );
}
