// The portable copy of a user's data. Cloud (Spring Boot DataBundle) and local storage use this same shape,
// so "move my data" works both ways. Items refer to each other by name, because ids differ between stores.
export const BUNDLE_VERSION = 1;

export function toBundle({ cats, accounts, budgets, txns, transfers, recurring, goals, rules }) {
  const cat = (id) => (cats.find((c) => c.id === id) || {}).name || '';
  const acc = (id) => (id ? (accounts.find((a) => a.id === id) || {}).name || null : null);
  return {
    version: BUNDLE_VERSION,
    categories: cats.map((c) => ({ name: c.name, type: c.type, parent: c.parentId ? (cats.find((p) => p.id === c.parentId) || {}).name || null : null })),
    accounts: accounts.map((a) => ({ name: a.name, type: a.type, openingBalance: a.openingBalance, creditLimit: a.creditLimit ?? null, dueDay: a.dueDay ?? null })),
    budgets: budgets.map((b) => ({ category: cat(b.categoryId), month: b.month, limitAmount: b.limitAmount })),
    transactions: txns.map((t) => ({
      amount: t.amount, type: t.type, category: cat(t.categoryId), date: t.txnDate, note: t.note ?? null, paymentMode: t.paymentMode,
      source: t.source, sourceRef: t.sourceRef ?? null, account: acc(t.accountId), currency: t.currency ?? null,
      originalAmount: t.originalAmount ?? null, fxRate: t.fxRate ?? null,
    })),
    transfers: transfers.map((t) => ({ from: acc(t.fromAccountId), to: acc(t.toAccountId), amount: t.amount, date: t.txnDate, note: t.note ?? null })),
    recurring: recurring.map((r) => ({
      amount: r.amount, type: r.type, category: cat(r.categoryId), account: acc(r.accountId), frequency: r.frequency, nextDate: r.nextDate,
      anchorDay: r.anchorDay, endDate: r.endDate ?? null, note: r.note ?? null, paymentMode: r.paymentMode, active: r.active,
    })),
    goals: goals.map((g) => ({ name: g.name, targetAmount: g.targetAmount, savedAmount: g.savedAmount, targetDate: g.targetDate ?? null })),
    rules: rules.map((r) => ({ keyword: r.keyword, category: cat(r.categoryId) })),
  };
}

export function checkBundle(b) {
  const ok = b && typeof b === 'object' && b.version === BUNDLE_VERSION
    && ['categories', 'accounts', 'budgets', 'transactions', 'transfers', 'recurring', 'goals', 'rules'].every((k) => Array.isArray(b[k] ?? []));
  if (!ok) throw new Error('This is not an Expense Tracker data file');
}

const key = (s) => String(s || '').trim().toLowerCase();
const sig = (t) => [t.date, Number(t.amount).toFixed(2), t.type, key(t.category), key(t.note), key(t.account)].join('|');

/**
 * Adds everything from `bundle` that the target store does not already have. Safe to run twice:
 * names are matched case-insensitively and transactions by reference or by date, amount, category and note.
 */
export async function importBundleInto(store, bundle) {
  checkBundle(bundle);
  const result = { categories: 0, accounts: 0, budgets: 0, transactions: 0, skipped: 0, transfers: 0, recurring: 0, goals: 0, rules: 0 };
  const mine = await store.exportAll();

  // categories
  const catIds = new Map((await store.listCategories()).map((c) => [key(c.name), c.id]));
  for (const c of bundle.categories || []) {
    if (!catIds.has(key(c.name))) { catIds.set(key(c.name), (await store.createCategory({ name: c.name, type: c.type })).id); result.categories += 1; }
  }
  const catId = (name) => catIds.get(key(name));
  // subcategories: link new children to their parents after all categories exist
  const parentOf = new Map((mine.categories || []).map((c) => [key(c.name), c.parent]));
  for (const c of bundle.categories || []) {
    if (!c.parent || parentOf.has(key(c.name)) || catId(c.parent) == null) continue;
    // recreate is not possible (names are unique), so children made above are patched through the store
    if (store.setCategoryParent) await store.setCategoryParent(catId(c.name), catId(c.parent));
  }

  // accounts
  const accIds = new Map((await store.listAccounts()).map((a) => [key(a.name), a.id]));
  for (const a of bundle.accounts || []) {
    if (!accIds.has(key(a.name))) {
      accIds.set(key(a.name), (await store.saveAccount({ name: a.name, type: a.type, openingBalance: a.openingBalance, creditLimit: a.creditLimit, dueDay: a.dueDay })).id);
      result.accounts += 1;
    }
  }
  const accId = (name) => (name ? accIds.get(key(name)) ?? null : null);

  // budgets (only months/categories not set yet)
  const haveBudget = new Set((mine.budgets || []).map((b) => `${key(b.category)}|${b.month}`));
  for (const b of bundle.budgets || []) {
    if (haveBudget.has(`${key(b.category)}|${b.month}`) || catId(b.category) == null) continue;
    await store.saveBudget({ categoryId: catId(b.category), month: b.month, limitAmount: b.limitAmount });
    result.budgets += 1;
  }

  // transactions
  const haveSig = new Set((mine.transactions || []).map(sig));
  const reqs = [];
  for (const t of bundle.transactions || []) {
    if (catId(t.category) == null) { result.skipped += 1; continue; }
    if (!t.sourceRef && haveSig.has(sig(t))) { result.skipped += 1; continue; }
    haveSig.add(sig(t));
    const foreign = t.currency && t.originalAmount != null && t.fxRate != null;
    reqs.push({
      amount: foreign ? t.originalAmount : t.amount, type: t.type, categoryId: catId(t.category), txnDate: t.date, note: t.note,
      paymentMode: t.paymentMode, source: t.source, sourceRef: t.sourceRef, accountId: accId(t.account),
      currency: foreign ? t.currency : null, fxRate: foreign ? t.fxRate : null,
    });
  }
  for (let i = 0; i < reqs.length; i += 500) {
    const r = await store.importTransactions(reqs.slice(i, i + 500));
    result.transactions += r.saved;
    result.skipped += r.skipped;
  }

  // transfers
  const xsig = (x) => [x.date, Number(x.amount).toFixed(2), key(x.from), key(x.to), key(x.note)].join('|');
  const haveX = new Set((mine.transfers || []).map(xsig));
  for (const x of bundle.transfers || []) {
    if (haveX.has(xsig(x)) || accId(x.from) == null || accId(x.to) == null) continue;
    haveX.add(xsig(x));
    await store.createTransfer({ fromAccountId: accId(x.from), toAccountId: accId(x.to), amount: x.amount, txnDate: x.date, note: x.note });
    result.transfers += 1;
  }

  // recurring
  const rsig = (r) => [Number(r.amount).toFixed(2), r.type, key(r.category), r.frequency, key(r.note)].join('|');
  const haveR = new Set((mine.recurring || []).map(rsig));
  for (const r of bundle.recurring || []) {
    if (haveR.has(rsig(r)) || catId(r.category) == null) continue;
    haveR.add(rsig(r));
    const saved = await store.saveRecurring({
      amount: r.amount, type: r.type, categoryId: catId(r.category), accountId: accId(r.account), frequency: r.frequency,
      startDate: r.nextDate, anchorDay: r.anchorDay, endDate: r.endDate, note: r.note, paymentMode: r.paymentMode,
    });
    if (r.active === false) await store.setRecurringActive(saved.id, false);
    result.recurring += 1;
  }

  // goals
  const haveG = new Set((mine.goals || []).map((g) => key(g.name)));
  for (const g of bundle.goals || []) {
    if (haveG.has(key(g.name))) continue;
    haveG.add(key(g.name));
    const made = await store.saveGoal({ name: g.name, targetAmount: g.targetAmount, targetDate: g.targetDate });
    if (Number(g.savedAmount) > 0) await store.contributeGoal(made.id, g.savedAmount);
    result.goals += 1;
  }

  // rules
  const haveRule = new Set((mine.rules || []).map((r) => key(r.keyword)));
  for (const r of bundle.rules || []) {
    if (haveRule.has(key(r.keyword)) || catId(r.category) == null) continue;
    await store.saveRule({ keyword: r.keyword, categoryId: catId(r.category) });
    result.rules += 1;
  }
  return result;
}
