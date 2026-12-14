import { useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { useApp } from '../context/AppContext.jsx';
import { formatMoney, MASKED } from '../lib/money.js';
import { SLICE_COLORS } from '../lib/categoryIcons.js';
import CatIcon from './CatIcon.jsx';
import { Empty } from './Status.jsx';

/** Donut with percentages, plus "Top lists" bars. Tap a slice or a row to highlight it. */
export default function CategoryBreakdown({ items, empty }) {
  const { privacy } = useApp();
  const [active, setActive] = useState(null);
  const total = items.reduce((a, c) => a + c.total, 0);
  if (!items.length || total <= 0) return <Empty>{empty || 'Nothing to show yet.'}</Empty>;
  const sorted = [...items].sort((a, b) => b.total - a.total);
  const top = sorted.slice(0, 4);
  const rest = sorted.slice(4).reduce((a, c) => a + c.total, 0);
  const slices = rest > 0 ? [...top, { categoryId: 'other', category: 'Other', total: rest }] : top;
  const pct = (v) => ((v / total) * 100).toFixed(2);
  const fmt = (v) => (privacy ? MASKED : formatMoney(v));
  const shown = active ? slices.find((s) => s.categoryId === active) : null;
  return (
    <>
      <div className="donutrow">
        <div className="donutbox">
          <ResponsiveContainer width="100%" height={190}>
            <PieChart>
              <Pie data={slices} dataKey="total" nameKey="category" innerRadius={52} outerRadius={84} paddingAngle={1} stroke="none" onClick={(d) => setActive(active === d.categoryId ? null : d.categoryId)}>
                {slices.map((s, i) => <Cell key={s.categoryId} fill={SLICE_COLORS[i % SLICE_COLORS.length]} opacity={!active || active === s.categoryId ? 1 : 0.35} />)}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="donutmid"><small>{shown ? shown.category : 'Total'}</small><strong>{fmt(shown ? shown.total : total)}</strong></div>
        </div>
        <ul className="legend">
          {slices.map((s, i) => (
            <li key={s.categoryId} className={active === s.categoryId ? 'on' : ''}>
              <button type="button" onClick={() => setActive(active === s.categoryId ? null : s.categoryId)}>
                <i style={{ background: SLICE_COLORS[i % SLICE_COLORS.length] }} /><span>{s.category}</span><b>{pct(s.total)}%</b>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <h3 className="toplists">Top lists</h3>
      <ul className="toplist">
        {sorted.slice(0, 8).map((s, i) => (
          <li key={s.categoryId}>
            <CatIcon name={s.category} />
            <div className="grow"><div className="row between"><span>{s.category} <small className="muted">{pct(s.total)}%</small></span><span>{fmt(s.total)}</span></div>
              <div className="bar"><span style={{ width: `${Math.max(2, (s.total / sorted[0].total) * 100)}%`, background: SLICE_COLORS[i % SLICE_COLORS.length] }} /></div></div>
          </li>
        ))}
      </ul>
    </>
  );
}
