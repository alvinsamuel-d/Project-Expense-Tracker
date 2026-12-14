// "Local" data store: everything lives in this browser, encrypted. Same API as cloudStore.js,
// so every page works unchanged in both modes.
import { decryptJson, encryptJson, newId } from './crypto.js';
import { currentMonth } from './money.js';
import { parseSms } from './smsParser.js';
import {
  budgetStatuses, byCategoryFor, filterTransactions, monthOf, paginate, sortNewestFirst,
  summaryFor, toCsv, trendFor, warningFor,
} from './calc.js';
import { extractTags, hasTag, totalsByTag } from './tags.js';
import { addDays, dueOccurrences } from './recurrence.js';
import { accountBalances, goalView, ruleKeyword, suggestCategory } from './features.js';
import { toCents, todayIso } from './money.js';
import { importBundleInto, toBundle } from './bundle.js';
import { assetHistoryFor, calendarFor, reminderFor } from './features.js';

const DEFAULT_EXPENSE = ['Food', 'Travel', 'Rent', 'Shopping', 'Bills', 'Entertainment', 'Health', 'Other'];
const DEFAULT_INCOME = ['Salary', 'Freelance', 'Interest', 'Other Income'];
const MODES = ['CASH', 'CARD', 'UPI', 'BANK', 'OTHER'];
const ACCOUNT_TYPES = ['CASH', 'BANK', 'CARD', 'WALLET', 'CREDIT_CARD'];
const FREQUENCIES = ['WEEKLY', 'MONTHLY', 'YEARLY'];
const BASE_CURRENCY = 'INR';
export const MAX_RECEIPT_BYTES = 3 * 1024 * 1024;

const fail = (message) => { throw new Error(message); };
const round2 = (n) => Math.round(Number(n) * 100) / 100;

export async function createLocalStore({ db, owner, key }) {
  let txns = [];
  let cats = [];
  let budgets = [];
  let rules = [];
  let recurring = [];
  let accounts = [];
  let transfers = [];
  let goals = [];
  const receipts = new Map(); // transaction id -> { contentType, data }
  let corrupt = 0;

  for (const rec of await db.getRecords(owner)) {
    try {
      const { kind, ...data } = await decryptJson(key, rec.blob);
      if (kind === 'txn') txns.push(data);
      else if (kind === 'cat') cats.push(data);
      else if (kind === 'budget') budgets.push(data);
      else if (kind === 'rule') rules.push(data);
      else if (kind === 'recurring') recurring.push(data);
      else if (kind === 'account') accounts.push(data);
      else if (kind === 'transfer') transfers.push(data);
      else if (kind === 'goal') goals.push(data);
      else if (kind === 'receipt') receipts.set(data.txnId, data);
    } catch {
      corrupt += 1; // a record that cannot be decrypted is skipped, never shown as garbage
    }
  }

  const persist = async (kind, obj) =>
    db.putRecord({ id: `${owner}:${obj.id}`, owner, blob: await encryptJson(key, { kind, ...obj }) });
  const remove = (obj) => db.deleteRecord(`${owner}:${obj.id}`);

  const catName = (id) => (cats.find((c) => c.id === id) || {}).name || 'Unknown';
  const toResponse = (t, budgetWarning) => ({
    id: t.id, amount: t.amount, type: t.type, categoryId: t.categoryId, category: catName(t.categoryId),
    txnDate: t.txnDate, note: t.note ?? null, paymentMode: t.paymentMode, source: t.source,
    accountId: t.accountId ?? null, accountName: t.accountId ? ((accounts.find((a) => a.id === t.accountId) || {}).name ?? null) : null,
    hasReceipt: receipts.has(t.id), currency: t.currency ?? null, originalAmount: t.originalAmount ?? null,
    fxRate: t.fxRate ?? null, tags: extractTags(t.note),
    ...(budgetWarning ? { budgetWarning } : {}),
  });

  function validate(req) {
    const amount = round2(req.amount);
    if (!(amount > 0)) fail('Amount must be greater than 0');
    if (amount > 9999999999.99) fail('Amount is too large');
    if (req.type !== 'INCOME' && req.type !== 'EXPENSE') fail('Type is required');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(req.txnDate || '')) fail('Date is required');
    const note = (req.note || '').trim();
    if (note.length > 255) fail('Note can be at most 255 characters');
    const cat = cats.find((c) => c.id === req.categoryId);
    if (!cat) fail('Category not found');
    if (cat.type !== req.type) fail(`Category '${cat.name}' is for ${cat.type.toLowerCase()} transactions`);
    const out = {
      amount, type: req.type, categoryId: cat.id, txnDate: req.txnDate, note: note || null,
      paymentMode: MODES.includes(req.paymentMode) ? req.paymentMode : 'OTHER',
      accountId: null, currency: null, originalAmount: null, fxRate: null,
    };
    if (req.accountId) {
      if (!accounts.some((a) => a.id === req.accountId)) fail('Account not found');
      out.accountId = req.accountId;
    }
    const cur = String(req.currency || '').trim().toUpperCase();
    if (cur && cur !== BASE_CURRENCY) {
      if (!/^[A-Z]{3}$/.test(cur)) fail('Currency must be a 3-letter code such as USD');
      const rate = Number(req.fxRate);
      if (!(rate > 0)) fail(`Enter the exchange rate to ${BASE_CURRENCY} for ${cur}`);
      out.currency = cur;
      out.originalAmount = amount;
      out.fxRate = rate;
      out.amount = round2(amount * rate);
      if (!(out.amount > 0)) fail('Converted amount is too small');
    }
    return out;
  }

  const withRule = (p, body) => {
    const name = suggestCategory(rules, cats, { merchant: p.merchant, body, type: p.type });
    return name ? { ...p, suggestedCategory: name } : p;
  };
  const warn = (t) => (t.type === 'EXPENSE' ? warningFor(budgets, txns, cats, t.categoryId, monthOf(t.txnDate)) : null);
  const refExists = (ref) => ref && txns.some((t) => t.sourceRef === ref);

  const recView = (r) => ({
    id: r.id, amount: r.amount, type: r.type, categoryId: r.categoryId, category: catName(r.categoryId), accountId: r.accountId ?? null,
    frequency: r.frequency, nextDate: r.nextDate, endDate: r.endDate ?? null, note: r.note ?? null, paymentMode: r.paymentMode, active: r.active,
  });

  const store = {
    mode: 'local',
    corruptRecords: corrupt,

    async listTransactions({ page = 0, size = 10, tag, ...filters } = {}) {
      const rows = sortNewestFirst(filterTransactions(txns, cats, filters).filter((t) => hasTag(t.note, tag)));
      const p = paginate(rows, page, size);
      return { ...p, content: p.content.map((t) => toResponse(t)) };
    },

    async createTransaction(req) {
      const ref = (req.sourceRef || '').trim() || null;
      if (refExists(ref)) fail('This message was already imported');
      const t = { id: newId(), ...validate(req), source: ref ? 'SMS' : req.source === 'SMS' ? 'SMS' : 'MANUAL', sourceRef: ref, createdAt: Date.now() };
      await persist('txn', t);
      txns.push(t);
      return toResponse(t, warn(t));
    },

    async updateTransaction(id, req) {
      const t = txns.find((x) => x.id === id) || fail('Transaction not found');
      const next = { ...t, ...validate(req) };
      await persist('txn', next);
      Object.assign(t, next);
      return toResponse(t, warn(t));
    },

    async deleteTransaction(id) {
      const t = txns.find((x) => x.id === id) || fail('Transaction not found');
      if (receipts.has(id)) { await remove({ id: `rcpt:${id}` }); receipts.delete(id); }
      await remove(t);
      txns = txns.filter((x) => x.id !== id);
    },

    async createBatch(requests) {
      const prepared = [];
      const seen = new Set();
      let skipped = 0;
      for (const req of requests) {
        const ref = (req.sourceRef || '').trim() || null;
        if (ref && (seen.has(ref) || refExists(ref))) { skipped += 1; continue; }
        if (ref) seen.add(ref);
        prepared.push({ id: newId(), ...validate(req), source: 'SMS', sourceRef: ref, createdAt: Date.now() }); // throws before anything is saved
      }
      for (const t of prepared) { await persist('txn', t); txns.push(t); }
      return { saved: prepared.length, skippedDuplicates: skipped };
    },

    async parseMessage({ body, date }) {
      const p = parseSms(body, date);
      if (!p) fail('This message does not look like a completed bank, card or UPI transaction');
      return { ...withRule(p, body), duplicate: !!refExists(p.sourceRef) };
    },

    async parseBatch(messages) {
      const items = [];
      const seen = new Set();
      let unparseable = 0;
      for (const m of messages) {
        const p = parseSms(m.body, m.date);
        if (!p) { unparseable += 1; continue; }
        items.push({ ...withRule(p, m.body), duplicate: !!refExists(p.sourceRef) || seen.has(p.sourceRef) });
        seen.add(p.sourceRef);
      }
      return { items, unparseable };
    },

    async listCategories() {
      return [...cats].sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name, type, parentId }) => ({ id, name, type, parentId: parentId ?? null }));
    },

    async createCategory({ name, type, parentId }) {
      const n = (name || '').trim();
      if (!n) fail('Category name is required');
      if (n.length > 80) fail('Category name is too long');
      if (type !== 'INCOME' && type !== 'EXPENSE') fail('Category type is required');
      if (cats.some((c) => c.name.toLowerCase() === n.toLowerCase())) fail(`A category named '${n}' already exists`);
      let parent = null;
      if (parentId) {
        parent = cats.find((x) => x.id === parentId) || fail('Parent category not found');
        if (parent.parentId) fail('A subcategory cannot have its own subcategories');
        if (parent.type !== type) fail('A subcategory must be of the same type as its parent');
      }
      const c = { id: newId(), name: n, type, parentId: parent ? parent.id : null };
      await persist('cat', c);
      cats.push(c);
      return c;
    },

    /** Used by importAll to attach an imported subcategory to its parent. */
    async setCategoryParent(id, parentId) {
      const c = cats.find((x) => x.id === id) || fail('Category not found');
      const p = cats.find((x) => x.id === parentId) || fail('Parent category not found');
      if (p.parentId || p.type !== c.type || c.id === p.id || cats.some((x) => x.parentId === c.id)) return;
      const next = { ...c, parentId: p.id };
      await persist('cat', next);
      Object.assign(c, next);
    },

    async deleteCategory(id) {
      const c = cats.find((x) => x.id === id) || fail('Category not found');
      if (cats.some((x) => x.parentId === id)) fail('This category has subcategories. Delete them first.');
      if (txns.some((t) => t.categoryId === id)) fail('This category has transactions. Delete or move them first.');
      if (recurring.some((r) => r.categoryId === id)) fail('A recurring item uses this category. Delete it first.');
      for (const r of rules.filter((x) => x.categoryId === id)) await remove(r);
      rules = rules.filter((r) => r.categoryId !== id);
      for (const b of budgets.filter((x) => x.categoryId === id)) await remove(b);
      budgets = budgets.filter((b) => b.categoryId !== id);
      await remove(c);
      cats = cats.filter((x) => x.id !== id);
    },

    async listBudgets(month) {
      return budgetStatuses(budgets, txns, cats, month || currentMonth());
    },

    async saveBudget({ categoryId, month, limitAmount }) {
      const cat = cats.find((c) => c.id === categoryId) || fail('Category not found');
      if (cat.type !== 'EXPENSE') fail('Budgets can only be set for expense categories');
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || '')) fail('Month must look like 2026-11');
      const limit = round2(limitAmount);
      if (!(limit > 0)) fail('Limit must be greater than 0');
      let b = budgets.find((x) => x.categoryId === categoryId && x.month === month);
      if (b) b.limitAmount = limit;
      else { b = { id: newId(), categoryId, month, limitAmount: limit }; budgets.push(b); }
      await persist('budget', b);
      return budgetStatuses(budgets, txns, cats, month).find((x) => x.id === b.id);
    },

    async deleteBudget(id) {
      const b = budgets.find((x) => x.id === id) || fail('Budget not found');
      await remove(b);
      budgets = budgets.filter((x) => x.id !== id);
    },

    async summary(month) { return summaryFor(txns, month || currentMonth()); },
    async byCategory(month, type = 'EXPENSE') { return byCategoryFor(txns, cats, month || currentMonth(), type); },
    async trend(months = 6) { return trendFor(txns, months, currentMonth()); },
    async exportCsv(month) { return new Blob([toCsv(txns, cats, month || currentMonth())], { type: 'text/csv' }); },


    // ---- calendar, assets, reminders ----
    async calendar(month) { return calendarFor(txns, transfers, month); },

    async assetHistory(months = 12) { return assetHistoryFor(accounts, txns, transfers, months, todayIso()); },

    async setReminders() { return undefined; },
    async testReminder() { fail('Email reminders need a cloud account'); },

    async reminderStatus() {
      const today = todayIso();
      const month = today.slice(0, 7);
      return reminderFor({ budgetSet: budgets.some((b) => b.month === month), recent: txns.some((t) => t.txnDate >= addDays(today, -7)),
        hasAccounts: accounts.length > 0, today, enabled: true });
    },

    // ---- tags and range reports ----
    async byTag(from, to) { return totalsByTag(txns, from, to); },

    async rangeReport(from, to) {
      if (!from || !to || from > to) fail("'from' date must not be after 'to' date");
      const rows = sortNewestFirst(txns.filter((t) => t.txnDate >= from && t.txnDate <= to));
      let income = 0;
      let expense = 0;
      const byCat = new Map();
      const byMonth = new Map();
      for (const t of rows) {
        const c = toCents(t.amount);
        const m = byMonth.get(monthOf(t.txnDate)) || { income: 0, expense: 0 };
        if (t.type === 'INCOME') { income += c; m.income += c; } else {
          expense += c; m.expense += c;
          byCat.set(t.categoryId, (byCat.get(t.categoryId) || 0) + c);
        }
        byMonth.set(monthOf(t.txnDate), m);
      }
      return {
        from, to, income: income / 100, expense: expense / 100, net: (income - expense) / 100,
        byCategory: [...byCat.entries()].map(([id, c]) => ({ categoryId: id, category: (cats.find((x) => x.id === id) || {}).name || 'Unknown', total: c / 100, percent: expense ? Math.round((c * 100) / expense) : 0 })).sort((a, b) => b.total - a.total),
        byMonth: [...byMonth.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([month, v]) => ({ month, income: v.income / 100, expense: v.expense / 100 })),
        transactions: rows.slice(0, 5000).map((t) => toResponse(t)),
        truncated: rows.length > 5000,
      };
    },

    // ---- learned category rules ----
    async listRules() {
      return rules.map((r) => ({ id: r.id, keyword: r.keyword, categoryId: r.categoryId, category: catName(r.categoryId) }))
        .sort((a, b) => a.keyword.localeCompare(b.keyword));
    },

    async saveRule({ keyword, categoryId }) {
      const k = ruleKeyword(keyword);
      if (!k) fail('Keyword is required');
      if (!cats.some((c) => c.id === categoryId)) fail('Category not found');
      let r = rules.find((x) => x.keyword === k);
      if (r) r.categoryId = categoryId; else { r = { id: newId(), keyword: k, categoryId }; rules.push(r); }
      await persist('rule', r);
      return { id: r.id, keyword: r.keyword, categoryId: r.categoryId, category: catName(r.categoryId) };
    },

    async deleteRule(id) {
      const r = rules.find((x) => x.id === id) || fail('Rule not found');
      await remove(r);
      rules = rules.filter((x) => x.id !== id);
    },

    // ---- accounts and transfers ----
    async listAccounts() { return accountBalances(accounts, txns, transfers, todayIso()); },

    async saveAccount(req, id) {
      const name = (req.name || '').trim();
      if (!name) fail('Account name is required');
      if (name.length > 80) fail('Account name is too long');
      if (!ACCOUNT_TYPES.includes(req.type)) fail('Account type is required');
      if (accounts.some((a) => a.id !== id && a.name.toLowerCase() === name.toLowerCase())) fail(`You already have an account called '${name}'`);
      const opening = round2(req.openingBalance ?? 0);
      const limit = req.creditLimit === '' || req.creditLimit == null ? null : round2(req.creditLimit);
      const due = req.dueDay === '' || req.dueDay == null ? null : Number(req.dueDay);
      if (due != null && !(Number.isInteger(due) && due >= 1 && due <= 28)) fail('Due day must be between 1 and 28');
      let a = id ? accounts.find((x) => x.id === id) : null;
      if (id && !a) fail('Account not found');
      const next = { id: a ? a.id : newId(), name, type: req.type, openingBalance: opening, creditLimit: limit, dueDay: due };
      await persist('account', next);
      if (a) Object.assign(a, next); else accounts.push(next);
      return (accountBalances(accounts, txns, transfers, todayIso())).find((x) => x.id === next.id);
    },

    async deleteAccount(id) {
      const a = accounts.find((x) => x.id === id) || fail('Account not found');
      if (txns.some((t) => t.accountId === id) || transfers.some((x) => x.fromAccountId === id || x.toAccountId === id)
        || recurring.some((r) => r.accountId === id)) fail('This account is used by transactions or transfers. Remove those first.');
      await remove(a);
      accounts = accounts.filter((x) => x.id !== id);
    },

    async listTransfers() {
      const nm = (id) => (accounts.find((a) => a.id === id) || {}).name || 'Unknown';
      return [...transfers].sort((a, b) => (a.txnDate < b.txnDate ? 1 : a.txnDate > b.txnDate ? -1 : (b.createdAt || 0) - (a.createdAt || 0)))
        .map((t) => ({ id: t.id, fromAccountId: t.fromAccountId, fromAccount: nm(t.fromAccountId), toAccountId: t.toAccountId,
          toAccount: nm(t.toAccountId), amount: t.amount, txnDate: t.txnDate, note: t.note ?? null }));
    },

    async createTransfer({ fromAccountId, toAccountId, amount, txnDate, note }) {
      if (!accounts.some((a) => a.id === fromAccountId) || !accounts.some((a) => a.id === toAccountId)) fail('Account not found');
      if (fromAccountId === toAccountId) fail('Choose two different accounts');
      const amt = round2(amount);
      if (!(amt > 0)) fail('Amount must be greater than 0');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(txnDate || '')) fail('Date is required');
      const t = { id: newId(), fromAccountId, toAccountId, amount: amt, txnDate, note: (note || '').trim().slice(0, 255) || null, createdAt: Date.now() };
      await persist('transfer', t);
      transfers.push(t);
      return (await store.listTransfers()).find((x) => x.id === t.id);
    },

    async deleteTransfer(id) {
      const t = transfers.find((x) => x.id === id) || fail('Transfer not found');
      await remove(t);
      transfers = transfers.filter((x) => x.id !== id);
    },

    // ---- savings goals ----
    async listGoals() { return goals.map((g) => goalView(g, todayIso())); },

    async saveGoal({ name, targetAmount, targetDate }, id) {
      const n = (name || '').trim();
      if (!n) fail('Goal name is required');
      if (n.length > 100) fail('Goal name is too long');
      const target = round2(targetAmount);
      if (!(target >= 1)) fail('Target must be at least 1');
      if (targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) fail('Target date is not valid');
      let g = id ? goals.find((x) => x.id === id) : null;
      if (id && !g) fail('Goal not found');
      const next = { id: g ? g.id : newId(), name: n, targetAmount: target, savedAmount: g ? g.savedAmount : 0, targetDate: targetDate || null, createdAt: g ? g.createdAt : Date.now() };
      await persist('goal', next);
      if (g) Object.assign(g, next); else goals.push(next);
      return goalView(next, todayIso());
    },

    async contributeGoal(id, amount) {
      const g = goals.find((x) => x.id === id) || fail('Goal not found');
      const next = round2(g.savedAmount + round2(amount));
      if (next < 0) fail('You cannot take back more than you have saved');
      const updated = { ...g, savedAmount: next };
      await persist('goal', updated);
      Object.assign(g, updated);
      return goalView(g, todayIso());
    },

    async deleteGoal(id) {
      const g = goals.find((x) => x.id === id) || fail('Goal not found');
      await remove(g);
      goals = goals.filter((x) => x.id !== id);
    },

    // ---- recurring ----
    async listRecurring() { return [...recurring].sort((a, b) => (a.nextDate < b.nextDate ? -1 : 1)).map(recView); },

    async upcomingRecurring(days = 7) {
      const limit = addDays(todayIso(), days);
      return recurring.filter((r) => r.active && r.nextDate <= limit && (!r.endDate || r.nextDate <= r.endDate))
        .sort((a, b) => (a.nextDate < b.nextDate ? -1 : 1)).map(recView);
    },

    async saveRecurring(req, id) {
      const base = validate({ ...req, txnDate: req.startDate });
      if (!FREQUENCIES.includes(req.frequency)) fail('Frequency is required');
      if (req.endDate && req.endDate < req.startDate) fail('End date must not be before the start date');
      const old = id ? recurring.find((x) => x.id === id) : null;
      if (id && !old) fail('Recurring item not found');
      const next = {
        id: old ? old.id : newId(), amount: base.amount, type: base.type, categoryId: base.categoryId, accountId: base.accountId,
        paymentMode: base.paymentMode, note: base.note, frequency: req.frequency,
        nextDate: old && old.nextDate > req.startDate && old.frequency === req.frequency ? old.nextDate : req.startDate,
        anchorDay: Number(req.anchorDay) >= 1 && Number(req.anchorDay) <= 31 ? Number(req.anchorDay) : Number(req.startDate.slice(8, 10)), endDate: req.endDate || null, active: old ? old.active : true,
      };
      await persist('recurring', next);
      if (old) Object.assign(old, next); else recurring.push(next);
      return recView(next);
    },

    async setRecurringActive(id, active) {
      const r = recurring.find((x) => x.id === id) || fail('Recurring item not found');
      const next = { ...r, active: !!active };
      await persist('recurring', next);
      Object.assign(r, next);
      return recView(r);
    },

    async deleteRecurring(id) {
      const r = recurring.find((x) => x.id === id) || fail('Recurring item not found');
      await remove(r);
      recurring = recurring.filter((x) => x.id !== id);
    },

    /** Creates every transaction that has come due. Safe to call often: each occurrence is created once. */
    async runRecurring(today = todayIso()) {
      let created = 0;
      for (const r of recurring.filter((x) => x.active)) {
        const { dates, nextDate } = dueOccurrences(r, today);
        for (const d of dates) {
          const ref = `rec:${r.id}:${d}`;
          if (refExists(ref)) continue;
          const t = { id: newId(), amount: r.amount, type: r.type, categoryId: r.categoryId, txnDate: d, note: r.note, paymentMode: r.paymentMode,
            accountId: r.accountId ?? null, currency: null, originalAmount: null, fxRate: null, source: 'RECURRING', sourceRef: ref, createdAt: Date.now() };
          await persist('txn', t);
          txns.push(t);
          created += 1;
        }
        if (nextDate !== r.nextDate) {
          const updated = { ...r, nextDate };
          await persist('recurring', updated);
          Object.assign(r, updated);
        }
      }
      return created;
    },

    // ---- receipts (stored encrypted like everything else) ----
    async saveReceipt(txnId, { contentType, data, size }) {
      const t = txns.find((x) => x.id === txnId) || fail('Transaction not found');
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) fail('Only JPEG, PNG or WebP photos are accepted');
      if (size > MAX_RECEIPT_BYTES) fail('The photo is larger than 3 MB');
      const rec = { id: `rcpt:${t.id}`, txnId: t.id, contentType, data };
      await persist('receipt', rec);
      receipts.set(t.id, rec);
    },

    async getReceipt(txnId) {
      const r = receipts.get(txnId) || fail('No receipt attached');
      return { contentType: r.contentType, data: r.data };
    },

    async deleteReceipt(txnId) {
      if (!receipts.has(txnId)) return;
      await remove({ id: `rcpt:${txnId}` });
      receipts.delete(txnId);
    },

    // ---- move data between devices / modes ----
    /** Used by importAll: keeps the original source and reference. Skips references already present. All or nothing. */
    async importTransactions(requests) {
      const prepared = [];
      const seen = new Set();
      let skipped = 0;
      for (const req of requests) {
        const ref = (req.sourceRef || '').trim() || null;
        if (ref && (seen.has(ref) || refExists(ref))) { skipped += 1; continue; }
        if (ref) seen.add(ref);
        const source = ['SMS', 'RECURRING'].includes(req.source) ? req.source : 'MANUAL';
        prepared.push({ id: newId(), ...validate(req), source, sourceRef: ref, createdAt: Date.now() });
      }
      for (const t of prepared) { await persist('txn', t); txns.push(t); }
      return { saved: prepared.length, skipped };
    },

    async exportAll() {
      return toBundle({ cats, accounts, budgets, txns, transfers, recurring, goals, rules });
    },

    async importAll(bundle) {
      return importBundleInto(store, bundle);
    },

    async wipe() { await db.deleteOwner(owner); txns = []; cats = []; budgets = []; rules = []; recurring = []; accounts = []; transfers = []; goals = []; receipts.clear(); },
  };

  // Seed default categories for a brand-new profile.
  if (!cats.length && !txns.length) {
    for (const name of DEFAULT_EXPENSE) await store.createCategory({ name, type: 'EXPENSE' });
    for (const name of DEFAULT_INCOME) await store.createCategory({ name, type: 'INCOME' });
  }
  if (recurring.length) await store.runRecurring(); // catch up anything that came due while the app was closed
  return store;
}
