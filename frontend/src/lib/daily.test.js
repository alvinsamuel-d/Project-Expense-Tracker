import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyStats } from './daily.js';

test('daily stats for a month in progress', () => {
  const rows = [{ date: '2026-11-02', income: 0, expense: 100 }, { date: '2026-11-04', income: 500, expense: 50 }];
  const s = dailyStats(rows, '2026-11', '2026-11-10');
  assert.equal(s.days.length, 30);
  assert.equal(s.average, 15); // 150 over 10 elapsed days
  assert.equal(s.noSpend, 8);
  assert.deepEqual(s.biggest, { date: '2026-11-02', expense: 100 });
  assert.equal(s.peakWeekday, 'Mon'); // 2 Nov 2026 is a Monday
});

test('past and future months', () => {
  assert.equal(dailyStats([], '2026-10', '2026-11-10').noSpend, 31);
  assert.equal(dailyStats([], '2026-12', '2026-11-10').noSpend, 0);
});
