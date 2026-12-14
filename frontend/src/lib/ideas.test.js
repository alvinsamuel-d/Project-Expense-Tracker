import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSavingsPicture, buildSpendingIdeas, COMMON_OPTIONS, DISCLAIMER } from './ideas.js';

const fmt = (n) => `Rs${Math.round(n)}`;
const trend = [
  { month: '2026-06', income: 0, expense: 0 },
  { month: '2026-09', income: 40000, expense: 30000 },
  { month: '2026-10', income: 40000, expense: 26000 },
  { month: '2026-11', income: 45000, expense: 5000 }, // current month is only partly done and is ignored
];

test('uses finished months only and works out the savings picture', () => {
  const p = buildSavingsPicture(trend, fmt);
  assert.equal(p.months, 2);
  const t = p.lines.join(' | ');
  assert.match(t, /earn Rs40000 and spend Rs28000 a month \(2 months of records\), leaving about Rs12000/);
  assert.match(t, /savings rate of 30%.*20%.*Rs8000 a month, and you are already there/);
  assert.match(t, /3 to 6 months of expenses: Rs84000 to Rs168000/);
  assert.match(t, /about Rs24000 left over.*29% of the 3-month target.*not your bank balance/);
});

test('spending more than earning is called out first, with the gap to 20%', () => {
  const p = buildSavingsPicture([{ month: '2026-10', income: 20000, expense: 25000 }, { month: '2026-11', income: 0, expense: 0 }], fmt);
  const t = p.lines.join(' | ');
  assert.match(t, /spend Rs25000 a month against an income of Rs20000.*before any saving or investing/);
  assert.match(t, /savings rate of -25%.*Rs4000 a month \(Rs9000 more than now\)/);
  assert.match(t, /0% of the 3-month target/);
});

test('falls back to the current month, and returns null when there is no data', () => {
  assert.equal(buildSavingsPicture([{ month: '2026-11', income: 10000, expense: 4000 }], fmt).months, 1);
  assert.equal(buildSavingsPicture([{ month: '2026-10', income: 0, expense: 0 }, { month: '2026-11', income: 0, expense: 0 }], fmt), null);
  assert.equal(buildSavingsPicture([], fmt), null);
  assert.match(buildSavingsPicture([{ month: '2026-11', income: 0, expense: 3000 }], fmt).lines[0], /Add your income/);
});

test('masked amounts leave no numbers behind', () => {
  const t = buildSavingsPicture(trend, () => '***').lines.join(' ').replace(/\d+%/g, '').replace(/3 to 6 months/g, '').replace(/\d+ months?/g, '').replace(/3-month/g, '');
  assert.ok(!/\d/.test(t), t);
});

test('spending ideas skip essentials, small categories and cap at three', () => {
  const byCat = [
    { category: 'Rent', total: 12000, percent: 40 },
    { category: 'Food', total: 6000, percent: 20 },
    { category: 'Travel', total: 4500, percent: 15 },
    { category: 'Shopping', total: 3000, percent: 10 },
    { category: 'Entertainment', total: 2400, percent: 8 },
    { category: 'Pets', total: 1500, percent: 7 },
    { category: 'Bills', total: 1200, percent: 10 },
  ];
  const ideas = buildSpendingIdeas(byCat);
  assert.deepEqual(ideas.map((i) => i.category), ['Food', 'Travel', 'Shopping']);
  assert.match(ideas[0].tip, /cook at home/);
  const custom = buildSpendingIdeas([{ category: 'Gym', total: 900, percent: 30 }]);
  assert.match(custom[0].tip, /Look through your Gym entries/);
  assert.deepEqual(buildSpendingIdeas([]), []);
});

test('static content names no specific product', () => {
  const text = JSON.stringify(COMMON_OPTIONS) + DISCLAIMER;
  assert.ok(!/\b(Nifty|Sensex|Reliance|HDFC|Tata|Zerodha|stock tip|buy)\b/i.test(text));
  assert.match(DISCLAIMER, /not financial advice/);
});
