import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInsights } from './insights.js';

const fmt = (n) => `Rs${Math.round(n)}`;
const today = new Date(2026, 10, 20); // 20 Nov 2026 (30-day month)

const base = {
  month: '2026-11', today, fmt,
  summary: { totalIncome: 45000, totalExpense: 20000 },
  prevSummary: { totalIncome: 45000, totalExpense: 20000 },
  byCat: [
    { categoryId: 1, category: 'Food', total: 8000, percent: 40 },
    { categoryId: 2, category: 'Travel', total: 3600, percent: 18 },
  ],
  prevByCat: [{ categoryId: 1, category: 'Food', total: 4000 }, { categoryId: 2, category: 'Travel', total: 3600 }],
  history: [
    [{ categoryId: 3, category: 'Shopping', total: 2000 }],
    [{ categoryId: 3, category: 'Shopping', total: 2400 }],
    [{ categoryId: 3, category: 'Shopping', total: 1800 }],
  ],
  budgets: [
    { categoryId: 1, category: 'Food', limitAmount: 1100, spent: 8000, status: 'EXCEEDED' },
    { categoryId: 2, category: 'Travel', limitAmount: 5000, spent: 3600, status: 'OK' },
  ],
};
const texts = (r) => r.map((i) => i.text).join(' | ');

test('warns about pace, growth, risky budgets and suggests a budget', () => {
  const r = buildInsights(base);
  const t = texts(r);
  assert.match(t, /At this pace you will spend about Rs30000 this month, 50% more than last month/);
  assert.match(t, /Food is heading 200% above last month/);
  assert.match(t, /Travel will pass its Rs5000 budget/);
  assert.match(t, /no budget for Shopping.*about Rs2067.*Rs2300/);
  assert.ok(!/Food will pass/.test(t), 'already exceeded budgets are not repeated');
  assert.equal(r[0].kind, 'warn');
  assert.ok(r.length <= 6);
});

test('income smaller than projected spending is the first warning', () => {
  const r = buildInsights({ ...base, summary: { totalIncome: 20000, totalExpense: 20000 } });
  assert.match(r[0].text, /more than your income of Rs20000/);
});

test('no spending gives no suggestions; early month skips projections', () => {
  assert.deepEqual(buildInsights({ ...base, summary: { totalIncome: 1, totalExpense: 0 } }), []);
  const early = buildInsights({ ...base, today: new Date(2026, 10, 3) });
  assert.ok(!/At this pace/.test(texts(early)));
});

test('past months compare real totals and talk about "that month"', () => {
  const r = buildInsights({ ...base, month: '2026-09', summary: { totalIncome: 40000, totalExpense: 12000 }, byCat: [{ categoryId: 1, category: 'Food', total: 9000, percent: 75 }, { categoryId: 2, category: 'Travel', total: 3000, percent: 25 }] });
  const t = texts(r);
  assert.match(t, /Food was 125% above last month/);
  assert.match(t, /You kept 70% of your income that month/);
  assert.match(t, /Food is 75% of your spending that month/);
  assert.ok(!/At this pace|no budget for/.test(t));
});

test('overspending the month is flagged, amounts can be masked', () => {
  const r = buildInsights({ ...base, fmt: () => '***', today: new Date(2026, 10, 28), summary: { totalIncome: 10000, totalExpense: 15000 } });
  assert.match(texts(r), /spent more than you earned this month \(savings rate -50%\)/);
  assert.ok(!/\d{3,}/.test(texts(r).replace(/\d+%/g, '')), 'no raw amounts when masked');
});
