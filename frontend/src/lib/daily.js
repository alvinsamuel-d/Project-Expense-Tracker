// Per-day figures for the month charts, built from calendarFor() rows ({date, income, expense}).
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function dailyStats(rows, month, todayIso) {
  const [y, m] = month.split('-').map(Number);
  const count = new Date(y, m, 0).getDate();
  const byDate = new Map(rows.map((r) => [r.date, r]));
  const days = [];
  const weekday = WEEK.map((label) => ({ label, expense: 0 }));
  let elapsed = count;
  if (todayIso.slice(0, 7) === month) elapsed = Number(todayIso.slice(8));
  else if (todayIso.slice(0, 7) < month) elapsed = 0;
  let total = 0;
  let noSpend = 0;
  let biggest = null;
  for (let d = 1; d <= count; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    const r = byDate.get(date);
    const expense = r ? r.expense : 0;
    const income = r ? r.income : 0;
    days.push({ day: d, date, expense, income });
    weekday[new Date(y, m - 1, d).getDay()].expense += expense;
    total += expense;
    if (d <= elapsed && expense === 0) noSpend += 1;
    if (expense > 0 && (!biggest || expense > biggest.expense)) biggest = { date, expense };
  }
  const peak = weekday.reduce((a, b) => (b.expense > a.expense ? b : a), weekday[0]);
  return {
    days,
    weekday: weekday.map((w) => ({ ...w, expense: Math.round(w.expense * 100) / 100 })),
    average: elapsed > 0 ? Math.round((total / elapsed) * 100) / 100 : 0,
    noSpend,
    biggest,
    peakWeekday: peak.expense > 0 ? peak.label : null,
  };
}
