import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import Dashboard from './Dashboard.jsx';
import Assets from './Assets.jsx';
import Money from '../components/Money.jsx';
import { ErrorNote } from '../components/Status.jsx';

const TYPE_ICON = { CASH: '💵', BANK: '🏦', CARD: '💳', WALLET: '👛', CREDIT_CARD: '💳' };

/** Reports: Analytics (month statistics, budget ring, charts) and Accounts (net worth). */
export default function Reports() {
  const [tab, setTab] = useState('analytics');
  return (
    <>
      <div className="monthband">
        <div className="bandtitle">Reports</div>
        <div className="segmented tri onband" role="tablist">
          {[['analytics', 'Analytics'], ['accounts', 'Accounts']].map(([v, l]) => <button key={v} role="tab" aria-selected={tab === v} className={tab === v ? 'active' : ''} onClick={() => setTab(v)}>{l}</button>)}
        </div>
      </div>
      {tab === 'analytics' ? <><Dashboard embedded /><p className="hint"><Link to="/statements">Statements, PDF and Excel export</Link></p></> : <AccountsTab />}
    </>
  );
}

function AccountsTab() {
  const { store } = useApp();
  const { data, error, reload } = useAsync(() => store.listAccounts(), [store]);
  const list = data || [];
  const assets = list.filter((a) => a.balance >= 0).reduce((s, a) => s + a.balance, 0);
  const debts = list.filter((a) => a.balance < 0).reduce((s, a) => s - a.balance, 0);
  return (
    <>
      <ErrorNote error={error} onRetry={reload} />
      <section className="card networth">
        <div><small className="muted">Net Worth</small><div className="bignum"><Money value={assets - debts} /></div></div>
        <span className="bag" aria-hidden="true">💰</span>
      </section>
      <div className="grid2 tiles2">
        <div className="card tile2"><small>Assets</small><strong><Money value={assets} className="pos" /></strong></div>
        <div className="card tile2"><small>Liabilities</small><strong><Money value={debts} className="neg" /></strong></div>
      </div>
      <div className="grid2 tiles2">
        <Link className="card bigbtn" to="/accounts">＋ Add Account</Link>
        <Link className="card bigbtn" to="/accounts">Manage Accounts</Link>
      </div>
      <ul className="acclist">
        {list.map((a) => <li key={a.id} className="card"><span className="caticon accicon" aria-hidden="true">{TYPE_ICON[a.type] || '🏦'}</span><span className="grow"><strong>{a.name}</strong><br /><small className="muted">{a.type.replace('_', ' ').toLowerCase()}</small></span><Money value={a.balance} className={a.balance < 0 ? 'neg' : ''} /></li>)}
      </ul>
      <Assets />
    </>
  );
}
