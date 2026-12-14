// Spending suggestions. Plain rules over monthly totals (no AI, no extra data leaves the device or server).
// `fmt` formats a money amount (it returns a mask while privacy mode is on).
import { currentMonth } from './money.js';

const pct = (a, b) => (b > 0 ? Math.round(((a - b) * 100) / b) : null);

export function daysInMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

const ORDER = { warn: 0, tip: 1, info: 2 };

/**
 * @param {object} a
 * @param {string} a.month            'YYYY-MM' being viewed
 * @param {Date}   [a.today]
 * @param {{totalIncome:number,totalExpense:number}} a.summary
 * @param {{totalIncome:number,totalExpense:number}} [a.prevSummary]  month before `month`
 * @param {{categoryId:any,category:string,total:number,percent:number}[]} a.byCat      expenses of `month`
 * @param {{categoryId:any,category:string,total:number}[]} [a.prevByCat]  expenses of the month before
 * @param {{categoryId:any,category:string,total:number}[][]} [a.history]  expenses of the 3 months before `month`
 * @param {{categoryId:any,category:string,limitAmount:number,spent:number,status:string}[]} [a.budgets]
 * @param {(n:number)=>string} a.fmt
 * @returns {{kind:'warn'|'tip'|'info', text:string}[]}
 */
export function buildInsights({ month, today = new Date(), summary, prevSummary, byCat, prevByCat = [], history = [], budgets = [], fmt }) {
  const out = [];
  const isCurrent = month === currentMonth(today);
  const dom = today.getDate();
  const dim = daysInMonth(month);
  const expense = summary.totalExpense;
  const income = summary.totalIncome;
  const when = isCurrent ? 'this month' : 'that month';

  if (!(expense > 0)) return out;

  // Month-end projection only makes sense once a few days have passed.
  const factor = isCurrent && dom >= 5 ? dim / dom : null;

  // 1. Pace
  if (factor) {
    const projected = expense * factor;
    if (income > 0 && projected > income) {
      out.push({ kind: 'warn', text: `At this pace you will spend about ${fmt(projected)} this month, which is more than your income of ${fmt(income)}.` });
    } else if (prevSummary && prevSummary.totalExpense > 0) {
      const change = pct(projected, prevSummary.totalExpense);
      if (change >= 15) out.push({ kind: 'warn', text: `At this pace you will spend about ${fmt(projected)} this month, ${change}% more than last month.` });
      else if (change <= -15) out.push({ kind: 'tip', text: `At this pace you will spend ${-change}% less than last month. Nice work.` });
    }
  }

  // 2. Categories that grew a lot compared with last month
  const grew = [];
  for (const c of byCat) {
    const prev = prevByCat.find((p) => p.categoryId === c.categoryId);
    const basis = isCurrent ? (factor ? c.total * factor : null) : c.total;
    if (!prev || basis === null || prev.total < 500) continue;
    const diff = basis - prev.total;
    const change = pct(basis, prev.total);
    if (diff >= 500 && change >= 25) grew.push({ c, diff, change });
  }
  grew.sort((a, b) => b.diff - a.diff).slice(0, 2).forEach(({ c, diff, change }) => {
    out.push({ kind: 'warn', text: `${c.category} ${isCurrent ? 'is heading' : 'was'} ${change}% above last month (about ${fmt(diff)} more).` });
  });

  // 3. Budgets likely to be passed before the month ends
  if (factor) {
    budgets
      .filter((b) => b.status !== 'EXCEEDED' && b.limitAmount > 0 && b.spent * factor > b.limitAmount)
      .sort((a, b) => b.spent / b.limitAmount - a.spent / a.limitAmount)
      .slice(0, 2)
      .forEach((b) => out.push({ kind: 'warn', text: `At this pace ${b.category} will pass its ${fmt(b.limitAmount)} budget before the month ends.` }));
  }

  // 4. Savings rate (not in the first half of the current month, when it would mislead)
  if (income > 0 && (!isCurrent || dom >= 15)) {
    const rate = Math.round(((income - expense) * 100) / income);
    if (rate < 0) out.push({ kind: 'warn', text: `You spent more than you earned ${when} (savings rate ${rate}%).` });
    else if (rate < 10) out.push({ kind: 'info', text: `Your savings rate ${when} is ${rate}%. Many people aim for at least 20%.` });
    else if (rate >= 20) out.push({ kind: 'tip', text: `You kept ${rate}% of your income ${when}. Well done.` });
  }

  // 5. One category dominating spending
  if (byCat.length >= 2 && byCat[0].percent >= 45) {
    out.push({ kind: 'info', text: `${byCat[0].category} is ${byCat[0].percent}% of your spending ${when}.` });
  }

  // 6. Budget ideas from the last 3 months, for categories without a budget
  if (isCurrent) {
    const budgeted = new Set(budgets.map((b) => b.categoryId));
    const stats = new Map();
    for (const monthRows of history) {
      for (const c of monthRows) {
        if (!(c.total > 0)) continue;
        const s = stats.get(c.categoryId) || { name: c.category, sum: 0, n: 0 };
        s.sum += c.total; s.n += 1;
        stats.set(c.categoryId, s);
      }
    }
    [...stats.entries()]
      .map(([id, s]) => ({ id, name: s.name, n: s.n, avg: s.sum / s.n }))
      .filter((s) => s.n >= 2 && s.avg >= 1000 && !budgeted.has(s.id))
      .sort((a, b) => b.avg - a.avg)
      .slice(0, 2)
      .forEach((s) => {
        const suggested = Math.ceil((s.avg * 1.1) / 100) * 100;
        out.push({ kind: 'tip', text: `You have no budget for ${s.name}. You usually spend about ${fmt(s.avg)} a month, so ${fmt(suggested)} could be a good limit.` });
      });
  }

  return out.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]).slice(0, 6);
}
