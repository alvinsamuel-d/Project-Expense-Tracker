// Pure calculations over arrays of records. Used by the local store; mirrors the backend rules.
import { toCents, fromCents, addMonths } from './money.js';

export const monthOf = (isoDate) => isoDate.slice(0, 7);

export function percentUsed(spent, limit) {
  const l = toCents(limit);
  return l > 0 ? Math.floor((toCents(spent) * 100) / l) : 0;
}

export const budgetStatus = (pct) => (pct >= 100 ? 'EXCEEDED' : pct >= 80 ? 'WARNING' : 'OK');

export function budgetWarningText(categoryName, pct) {
  if (pct >= 100) return `You have reached or exceeded your ${categoryName} budget (${pct}% used)`;
  if (pct >= 80) return `You have used ${pct}% of your ${categoryName} budget`;
  return null;
}

export function summaryFor(txns, month) {
  let income = 0;
  let expense = 0;
  for (const t of txns) {
    if (monthOf(t.txnDate) !== month) continue;
    if (t.type === 'INCOME') income += toCents(t.amount);
    else expense += toCents(t.amount);
  }
  return { month, totalIncome: fromCents(income), totalExpense: fromCents(expense), balance: fromCents(income - expense) };
}

export function byCategoryFor(txns, cats, month, type = 'EXPENSE') {
  const names = new Map(cats.map((c) => [c.id, c.name]));
  const totals = new Map();
  let grand = 0;
  for (const t of txns) {
    if (monthOf(t.txnDate) !== month || t.type !== type) continue;
    const c = toCents(t.amount);
    totals.set(t.categoryId, (totals.get(t.categoryId) || 0) + c);
    grand += c;
  }
  return [...totals.entries()]
    .map(([categoryId, cents]) => ({
      categoryId,
      category: names.get(categoryId) || 'Unknown',
      total: fromCents(cents),
      percent: grand ? Math.round((cents * 100) / grand) : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

/** Income and expense per month for the last n months ending at endMonth, oldest first. */
export function trendFor(txns, months, endMonth) {
  const n = Math.min(Math.max(months, 1), 24);
  const buckets = new Map();
  for (let i = n - 1; i >= 0; i--) buckets.set(addMonths(endMonth, -i), { income: 0, expense: 0 });
  for (const t of txns) {
    const b = buckets.get(monthOf(t.txnDate));
    if (!b) continue;
    b[t.type === 'INCOME' ? 'income' : 'expense'] += toCents(t.amount);
  }
  return [...buckets.entries()].map(([month, v]) => ({ month, income: fromCents(v.income), expense: fromCents(v.expense) }));
}

function spentByCategory(txns, month) {
  const spent = new Map();
  for (const t of txns) {
    if (t.type === 'EXPENSE' && monthOf(t.txnDate) === month) {
      spent.set(t.categoryId, (spent.get(t.categoryId) || 0) + toCents(t.amount));
    }
  }
  return spent;
}

export function budgetStatuses(budgets, txns, cats, month) {
  const names = new Map(cats.map((c) => [c.id, c.name]));
  const spent = spentByCategory(txns, month);
  return budgets
    .filter((b) => b.month === month)
    .map((b) => {
      const spentCents = spent.get(b.categoryId) || 0;
      const pct = percentUsed(fromCents(spentCents), b.limitAmount);
      return {
        id: b.id,
        categoryId: b.categoryId,
        category: names.get(b.categoryId) || 'Unknown',
        month: b.month,
        limitAmount: b.limitAmount,
        spent: fromCents(spentCents),
        percentUsed: pct,
        status: budgetStatus(pct),
      };
    })
    .sort((a, b) => a.category.localeCompare(b.category));
}

export function warningFor(budgets, txns, cats, categoryId, month) {
  const b = budgets.find((x) => x.categoryId === categoryId && x.month === month);
  if (!b) return null;
  const cat = cats.find((c) => c.id === categoryId);
  const spent = (spentByCategory(txns, month).get(categoryId) || 0) / 100;
  return budgetWarningText(cat ? cat.name : 'this', percentUsed(spent, b.limitAmount));
}

export function filterTransactions(txns, cats, { type, categoryId, from, to, q } = {}) {
  const names = new Map(cats.map((c) => [c.id, c.name]));
  const needle = q && q.trim() ? q.trim().toLowerCase() : null;
  return txns.filter((t) => {
    if (type && t.type !== type) return false;
    if (categoryId != null && categoryId !== '' && t.categoryId !== categoryId) return false;
    if (from && t.txnDate < from) return false;
    if (to && t.txnDate > to) return false;
    if (needle) {
      const hay = `${t.note || ''} ${names.get(t.categoryId) || ''}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
}

export function sortNewestFirst(txns) {
  return [...txns].sort((a, b) => (a.txnDate < b.txnDate ? 1 : a.txnDate > b.txnDate ? -1 : (b.createdAt || 0) - (a.createdAt || 0)));
}

export function paginate(list, page = 0, size = 10) {
  const s = Math.min(Math.max(size, 1), 100);
  const p = Math.max(page, 0);
  return {
    content: list.slice(p * s, p * s + s),
    page: p,
    size: s,
    totalElements: list.length,
    totalPages: Math.ceil(list.length / s),
  };
}

/** Finds the user's category that best fits a name suggested by the SMS parser. */
export function resolveCategoryId(cats, suggestedName, type) {
  const ofType = cats.filter((c) => c.type === type);
  const byName = ofType.find((c) => c.name.toLowerCase() === String(suggestedName || '').toLowerCase());
  if (byName) return byName.id;
  const fallback = ofType.find((c) => c.name.toLowerCase() === (type === 'INCOME' ? 'other income' : 'other'));
  return (fallback || ofType[0] || {}).id ?? null;
}

/** Quotes a CSV cell and neutralises spreadsheet formulas (a note starting with = + - @ would otherwise run). */
export function csvCell(value) {
  if (value === null || value === undefined) return '';
  let v = String(value);
  if (v && '=+-@\t\r'.includes(v[0])) v = `'${v}`;
  return `"${v.replace(/"/g, '""')}"`;
}

export function toCsv(txns, cats, month) {
  const names = new Map(cats.map((c) => [c.id, c.name]));
  const rows = sortNewestFirst(txns.filter((t) => !month || monthOf(t.txnDate) === month)).reverse();
  const lines = ['Date,Type,Category,Amount,Payment mode,Note'];
  for (const t of rows) {
    lines.push([t.txnDate, t.type, csvCell(names.get(t.categoryId) || ''), Number(t.amount).toFixed(2), t.paymentMode, csvCell(t.note)].join(','));
  }
  return '﻿' + lines.join('\r\n') + '\r\n';
}
