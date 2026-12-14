// Pure calculations for accounts, goals and category rules (local mode). Mirrors the backend services.
import { toCents } from './money.js';
import { nextOccurrence } from './recurrence.js';

const c2 = (cents) => cents / 100;

export function accountBalances(accounts, txns, transfers, today) {
  const move = new Map();
  const add = (id, cents) => move.set(id, (move.get(id) || 0) + cents);
  for (const t of txns) {
    if (t.accountId) add(t.accountId, (t.type === 'INCOME' ? 1 : -1) * toCents(t.amount));
  }
  for (const x of transfers) { add(x.fromAccountId, -toCents(x.amount)); add(x.toAccountId, toCents(x.amount)); }
  return accounts
    .map((a) => {
      const balance = toCents(a.openingBalance) + (move.get(a.id) || 0);
      const credit = a.type === 'CREDIT_CARD';
      const due = credit ? Math.max(0, -balance) : 0;
      return {
        id: a.id, name: a.name, type: a.type, openingBalance: a.openingBalance, creditLimit: a.creditLimit ?? null,
        dueDay: a.dueDay ?? null, balance: c2(balance), due: c2(due),
        nextDueDate: credit && a.dueDay ? nextDueDate(a.dueDay, today) : null,
        availableCredit: credit && a.creditLimit != null ? c2(toCents(a.creditLimit) + balance) : null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function nextDueDate(dueDay, todayIso) {
  const [y, m, d] = todayIso.split('-').map(Number);
  const pad = (n) => String(n).padStart(2, '0');
  if (d <= dueDay) return `${y}-${pad(m)}-${pad(dueDay)}`;
  return nextOccurrence(`${y}-${pad(m)}-${pad(dueDay)}`, 'MONTHLY', dueDay);
}

export function goalView(g, todayIso) {
  const target = toCents(g.targetAmount);
  const saved = toCents(g.savedAmount);
  const remaining = Math.max(0, target - saved);
  const percent = target === 0 ? 0 : Math.min(100, Math.floor((saved * 100) / target));
  const completed = remaining === 0;
  let monthlyNeeded = null;
  if (!completed && g.targetDate && g.targetDate > todayIso) {
    const [ty, tm] = g.targetDate.split('-').map(Number);
    const [cy, cm] = todayIso.split('-').map(Number);
    const months = Math.max(1, (ty - cy) * 12 + (tm - cm));
    monthlyNeeded = Math.ceil(remaining / 100 / months);
  }
  return {
    id: g.id, name: g.name, targetAmount: g.targetAmount, savedAmount: g.savedAmount, targetDate: g.targetDate ?? null,
    percent, remaining: c2(remaining), monthlyNeeded, completed,
  };
}

/** Longest matching keyword that belongs to the same type wins (same as the backend). */
export function suggestCategory(rules, cats, { merchant, body, type }) {
  const hay = `${merchant || ''} ${body || ''}`.toLowerCase();
  let best = null;
  for (const r of rules) {
    const cat = cats.find((c) => c.id === r.categoryId);
    if (cat && cat.type === type && hay.includes(r.keyword) && (!best || r.keyword.length > best.keyword.length)) best = { ...r, cat };
  }
  return best ? best.cat.name : null;
}

/** Lower-case merchant text used as a rule keyword. */
export const ruleKeyword = (merchant) => String(merchant || '').trim().toLowerCase().slice(0, 80);

/** A short, stable keyword from a merchant or bank narration, e.g. "UPI-SWIGGY-swiggy@icici-4821937" gives "swiggy swiggy@icici". Null if too vague. */
export function keywordFromMerchant(merchant) {
  const k = String(merchant || '').toLowerCase()
    .replace(/\d{4,}/g, ' ')
    .replace(/^(upi|imps|neft|rtgs|pos|ach|atm)[-/ ]+/, '')
    .replace(/[^a-z0-9@.&' ]+/g, ' ')
    .trim().split(/\s+/).filter(Boolean).slice(0, 3).join(' ').slice(0, 40);
  return k.length >= 3 ? k : null;
}

const pad2 = (n) => String(n).padStart(2, '0');

/** One entry per day that has something: totals, counts and the transfers on that day. */
export function calendarFor(txns, transfers, month) {
  const days = new Map();
  const day = (d) => { if (!days.has(d)) days.set(d, { date: d, income: 0, expense: 0, count: 0, transfers: 0 }); return days.get(d); };
  for (const t of txns) {
    if (t.txnDate.slice(0, 7) !== month) continue;
    const e = day(t.txnDate);
    e[t.type === 'INCOME' ? 'income' : 'expense'] += toCents(t.amount);
    e.count += 1;
  }
  for (const x of transfers) {
    if (x.txnDate.slice(0, 7) !== month) continue;
    day(x.txnDate).transfers += 1;
  }
  return [...days.values()].map((e) => ({ ...e, income: e.income / 100, expense: e.expense / 100 })).sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Assets, liabilities and net worth at each month end (the current month ends today). Same maths as the backend. */
export function assetHistoryFor(accounts, txns, transfers, months, todayIso) {
  const n = Math.min(Math.max(months, 1), 36);
  const [ty, tm] = todayIso.split('-').map(Number);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const idx = ty * 12 + (tm - 1) - i;
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    const ym = `${y}-${pad2(m)}`;
    const end = i === 0 ? todayIso : `${ym}-${pad2(new Date(Date.UTC(y, m, 0)).getUTCDate())}`;
    const bal = new Map(accounts.map((a) => [a.id, toCents(a.openingBalance)]));
    const add = (id, c) => { if (bal.has(id)) bal.set(id, bal.get(id) + c); };
    for (const t of txns) if (t.accountId && t.txnDate <= end) add(t.accountId, (t.type === 'INCOME' ? 1 : -1) * toCents(t.amount));
    for (const x of transfers) if (x.txnDate <= end) { add(x.fromAccountId, -toCents(x.amount)); add(x.toAccountId, toCents(x.amount)); }
    let assets = 0;
    let liabilities = 0;
    for (const b of bal.values()) { if (b >= 0) assets += b; else liabilities += -b; }
    out.push({ month: ym, assets: assets / 100, liabilities: liabilities / 100, net: (assets - liabilities) / 100 });
  }
  return out;
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The same checklist the server uses for its reminder emails. */
export function reminderFor({ budgetSet, recent, hasAccounts, today, enabled }) {
  const day = Number(today.slice(8, 10));
  const name = MONTH_NAMES[Number(today.slice(5, 7)) - 1];
  const todo = [];
  if (!budgetSet) todo.push(`Set your budget for ${name} (Budgets page).`);
  else if (day === 1) todo.push(`Review your ${name} budget (Budgets page).`);
  if (!recent) todo.push('Add your recent income and expenses. Nothing was recorded in the last 7 days.');
  if (hasAccounts && (day === 1 || !recent)) todo.push('Update your account balances so your asset graph stays correct (Accounts page).');
  return { month: today.slice(0, 7), budgetSet, recentActivity: recent, enabled, todo };
}
