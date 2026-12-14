import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../context/AppContext.jsx';
import { useAsync } from '../lib/useAsync.js';
import { download } from '../lib/download.js';
import { reportPdf, reportXlsx } from '../lib/reportFiles.js';
import { todayIso } from '../lib/money.js';
import { currentMonth, formatMoney, monthLabel } from '../lib/money.js';
import Money from '../components/Money.jsx';
import MonthHeader from '../components/MonthHeader.jsx';
import CategoryBreakdown from '../components/CategoryBreakdown.jsx';
import { Empty, ErrorNote, Loading } from '../components/Status.jsx';

export default function Statements() {
  const { store, privacy, user } = useApp();
  const yearStart = `${new Date().getFullYear()}-01-01`;
  const [range, setRange] = useState({ from: yearStart, to: todayIso() });
  const [rangeMsg, setRangeMsg] = useState('');
  const tags = useAsync(() => (range.from && range.to && range.from <= range.to ? store.byTag(range.from, range.to) : Promise.resolve([])), [store, range.from, range.to]);

  async function downloadRange(kind) {
    setRangeMsg(''); setExportError(null);
    try {
      const report = await store.rangeReport(range.from, range.to);
      if (kind === 'pdf') download(reportPdf(report, user.name), `report-${range.from}-to-${range.to}.pdf`);
      else download(reportXlsx(report), `report-${range.from}-to-${range.to}.xlsx`);
      setRangeMsg(`Downloaded ${report.transactions.length} transactions${report.truncated ? ' (the first 5000 only)' : ''}.`);
    } catch (e) { setExportError(e); }
  }
  const preset = (from, to) => setRange({ from, to });
  const y = new Date().getFullYear();
  const [month, setMonth] = useState(currentMonth());
  const [type, setType] = useState('EXPENSE');
  const [exportError, setExportError] = useState(null);
  const { data, error, loading, reload } = useAsync(async () => {
    const [summary, byCat, trend] = await Promise.all([store.summary(month), store.byCategory(month, type), store.trend(12)]);
    return { summary, byCat, trend };
  }, [store, month, type]);

  async function exportCsv() {
    setExportError(null);
    try { download(await store.exportCsv(month), `transactions-${month}.csv`); } catch (e) { setExportError(e); }
  }

  return (
    <>
      <MonthHeader title="Statements and export" month={month} onChange={setMonth} expense={data ? data.summary.totalExpense : 0} income={data ? data.summary.totalIncome : 0} />
      <div className="row end"><button className="btn ghost" onClick={exportCsv}>Export CSV</button></div>
      <ErrorNote error={error || exportError} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && (
        <>
          <section className="card">
            <div className="row between">
              <h3>By category, {monthLabel(month)}</h3>
              <div className="segmented small" role="group" aria-label="Type">
                {['EXPENSE', 'INCOME'].map((t) => (
                  <button key={t} className={type === t ? 'active' : ''} onClick={() => setType(t)}>{t === 'EXPENSE' ? 'Expense' : 'Income'}</button>
                ))}
              </div>
            </div>
            <CategoryBreakdown items={data.byCat} empty="Nothing recorded for this month." />
          </section>

          <section className="card">
            <h3>Custom range, PDF and Excel</h3>
            <p className="hint">Yearly summaries and any date range, for tax, reimbursement or sharing. The PDF and Excel files contain every transaction in the range.</p>
            <div className="row">
              <label>From <input type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></label>
              <label>To <input type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></label>
              <button className="btn ghost" disabled={!range.from || !range.to || range.from > range.to} onClick={() => downloadRange('pdf')}>Download PDF</button>
              <button className="btn ghost" disabled={!range.from || !range.to || range.from > range.to} onClick={() => downloadRange('xlsx')}>Download Excel</button>
            </div>
            <div className="row">
              <button className="link" onClick={() => preset(`${y}-01-01`, todayIso())}>This year</button>
              <button className="link" onClick={() => preset(`${y - 1}-01-01`, `${y - 1}-12-31`)}>Last year</button>
              <button className="link" onClick={() => preset(`${y}-04-01`, todayIso())}>Since 1 April</button>
            </div>
            {rangeMsg && <div className="alert info" role="status">{rangeMsg}</div>}
            <h4>Spending by tag in this range</h4>
            {tags.loading && !tags.data ? <Loading /> : (tags.data || []).length === 0 ? <Empty>No #tags used in this range. Add tags like #trip or #office to notes.</Empty> : (
              <ul className="list">
                {tags.data.map((t) => <li key={t.tag} className="catrow"><span className="grow">#{t.tag} <span className="muted small">{t.count} item{t.count === 1 ? '' : 's'}</span></span><Money value={t.total} /></li>)}
              </ul>
            )}
          </section>

          <section className="card">
            <h3>Last 12 months</h3>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={data.trend.map((t) => ({ ...t, label: monthLabel(t.month, true) }))}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" fontSize={11} interval={0} angle={-30} textAnchor="end" height={55} />
                <YAxis fontSize={12} tick={privacy ? false : undefined} width={privacy ? 8 : 60} />
                <Tooltip formatter={(v) => (privacy ? 'Hidden' : formatMoney(v))} />
                <Legend verticalAlign="top" />
                <Bar dataKey="income" name="Income" fill="#16a34a" radius={[3, 3, 0, 0]} />
                <Bar dataKey="expense" name="Expense" fill="#dc2626" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </section>
        </>
      )}
    </>
  );
}
