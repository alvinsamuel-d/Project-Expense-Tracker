// "Ideas to consider": general savings and spending ideas worked out from the user's own totals.
// It never names a specific stock, fund or product, and it is general information, not financial advice.

const pct = (a, b) => (b > 0 ? Math.round((a * 100) / b) : 0);

/**
 * @param {{month:string,income:number,expense:number}[]} trend  oldest first, last item is the current month
 * @param {(n:number)=>string} fmt
 * @returns {null | {months:number, lines:string[]}}
 */
export function buildSavingsPicture(trend, fmt) {
  if (!Array.isArray(trend) || !trend.length) return null;
  const hasData = (t) => t.income > 0 || t.expense > 0;
  // Use finished months. Fall back to the current month only when it is all there is.
  let used = trend.slice(0, -1).filter(hasData);
  if (!used.length) used = trend.slice(-1).filter(hasData);
  if (!used.length) return null;

  const n = used.length;
  const avgIncome = used.reduce((s, t) => s + t.income, 0) / n;
  const avgExpense = used.reduce((s, t) => s + t.expense, 0) / n;
  const avgSurplus = avgIncome - avgExpense;
  const saved = Math.max(0, used.reduce((s, t) => s + (t.income - t.expense), 0));
  const lines = [];
  const basis = `${n} month${n === 1 ? '' : 's'} of records`;

  if (avgIncome > 0) {
    if (avgSurplus >= 0) {
      lines.push(`On average you earn ${fmt(avgIncome)} and spend ${fmt(avgExpense)} a month (${basis}), leaving about ${fmt(avgSurplus)}.`);
    } else {
      lines.push(`On average you spend ${fmt(avgExpense)} a month against an income of ${fmt(avgIncome)} (${basis}). Spending less than you earn comes first, before any saving or investing.`);
    }
    const rate = Math.round((avgSurplus * 100) / avgIncome);
    const target = avgIncome * 0.2;
    const gap = target - avgSurplus;
    lines.push(`That is a savings rate of ${rate}%. A common goal is 20%, which would be about ${fmt(target)} a month${gap > 0 ? ` (${fmt(gap)} more than now)` : ', and you are already there'}.`);
  } else {
    lines.push(`You spend about ${fmt(avgExpense)} a month (${basis}). Add your income to see your savings rate.`);
  }

  if (avgExpense > 0) {
    const e3 = avgExpense * 3;
    lines.push(`A common emergency-fund target is 3 to 6 months of expenses: ${fmt(e3)} to ${fmt(avgExpense * 6)}.`);
    if (avgIncome > 0) {
      lines.push(`Your records show about ${fmt(saved)} left over in this period, roughly ${Math.min(100, pct(saved, e3))}% of the 3-month target. This is a rough guide from your entries, not your bank balance.`);
    }
  }
  return { months: n, lines };
}

const RULES = [
  [/rent|housing|health|medical|insurance/i, null], // fixed or essential: no trimming tip
  [/food|grocer|dining|restaurant|meal/i, 'Plan the week\'s meals and groceries together and cook at home a few more days. Eating out and food delivery usually add up fastest.'],
  [/travel|transport|fuel|commute|cab/i, 'Compare options such as sharing rides, public transport or combining trips, and check whether fuel or cab costs can be trimmed.'],
  [/shop|cloth|apparel/i, 'Try a 24-hour rule: wait a day before non-essential purchases and see if you still want the item.'],
  [/entertain|subscri|stream|movie/i, 'Review subscriptions you rarely use and cancel or share plans where that is allowed.'],
  [/bill|recharge|utilit|electric|internet|phone|broadband/i, 'Compare your mobile, broadband and electricity plans once a year, and switch off devices you do not use.'],
  [/^other$/i, 'Look inside "Other". Moving those entries into proper categories makes it easier to spot savings.'],
];

/** Up to 3 ways to trim spending, for the biggest categories (10% of spending or more). */
export function buildSpendingIdeas(byCat) {
  const out = [];
  for (const c of [...(byCat || [])].sort((a, b) => b.total - a.total)) {
    if (out.length >= 3) break;
    if (c.percent < 10) continue;
    let tip;
    let skip = false;
    for (const [re, text] of RULES) {
      if (re.test(c.category)) { tip = text; skip = text === null; break; }
    }
    if (skip) continue;
    out.push({ category: c.category, percent: c.percent, tip: tip || `Look through your ${c.category} entries and note which were planned and which were impulse buys.` });
  }
  return out;
}

export const COMMON_OPTIONS = [
  ['Savings account or liquid fund', 'Easy access. Often used for an emergency fund.'],
  ['Fixed or recurring deposit', 'A fixed return, but your money is usually locked for a set period.'],
  ['Long-term options such as an index-fund SIP, PPF or NPS', 'Meant for goals many years away. Market-linked options can fall as well as rise, and rules and lock-ins differ.'],
];

export const DISCLAIMER = 'General information only, not financial advice. Check the risks and rules of anything you consider, and speak to a SEBI-registered adviser before investing.';
