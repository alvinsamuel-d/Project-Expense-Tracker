import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryDb } from './localDb.js';
import { registerLocal, loginLocal, changeLocalPin } from './localAuth.js';
import { extractTags, hasTag } from './tags.js';
import { nextOccurrence, dueOccurrences } from './recurrence.js';
import { keywordFromMerchant } from './features.js';

async function fresh(name = 'Asha') {
  const db = createMemoryDb();
  const { store } = await registerLocal(db, { username: name, name, pin: '1234' });
  const cats = await store.listCategories();
  return { db, store, id: (n) => cats.find((c) => c.name === n).id };
}

test('tags are found in notes, lower case, no duplicates', () => {
  assert.deepEqual(extractTags('Lunch #Trip with team #office #trip'), ['trip', 'office']);
  assert.deepEqual(extractTags('mail a#b'), []);
  assert.ok(hasTag('cab #Trip', '#trip'));
  assert.ok(!hasTag('cab #trips', 'trip'));
});

test('recurrence keeps the anchor day and stops at the end date', () => {
  assert.equal(nextOccurrence('2026-01-31', 'MONTHLY', 31), '2026-02-28');
  assert.equal(nextOccurrence('2026-02-28', 'MONTHLY', 31), '2026-03-31');
  assert.equal(nextOccurrence('2026-12-15', 'MONTHLY', 15), '2027-01-15');
  assert.equal(nextOccurrence('2024-02-29', 'YEARLY', 29), '2025-02-28');
  assert.equal(nextOccurrence('2026-12-28', 'WEEKLY', 28), '2027-01-04');
  const r = dueOccurrences({ nextDate: '2026-09-05', frequency: 'MONTHLY', anchorDay: 5, endDate: '2026-11-05' }, '2026-11-24');
  assert.deepEqual(r.dates, ['2026-09-05', '2026-10-05', '2026-11-05']);
});

test('tags: filter and totals across categories', async () => {
  const { store, id } = await fresh();
  const base = { type: 'EXPENSE', txnDate: '2026-11-05' };
  await store.createTransaction({ ...base, amount: 500, categoryId: id('Travel'), note: 'Cab #goa' });
  await store.createTransaction({ ...base, amount: 1500, categoryId: id('Food'), note: 'Dinner #goa #team' });
  await store.createTransaction({ ...base, amount: 99, categoryId: id('Food'), note: 'Tea' });
  assert.equal((await store.listTransactions({ tag: 'goa' })).totalElements, 2);
  assert.deepEqual(await store.byTag('2026-11-01', '2026-11-30'), [{ tag: 'goa', total: 2000, count: 2 }, { tag: 'team', total: 1500, count: 1 }]);
});

test('recurring: creates due items once, catches up, honours pause', async () => {
  const { store, id } = await fresh();
  const rule = await store.saveRecurring({ amount: 12000, type: 'EXPENSE', categoryId: id('Rent'), frequency: 'MONTHLY', startDate: '2026-09-05', note: 'Rent' });
  assert.equal(await store.runRecurring('2026-11-24'), 3);
  assert.equal(await store.runRecurring('2026-11-24'), 0);
  const all = await store.listTransactions({ size: 50 });
  assert.equal(all.totalElements, 3);
  assert.ok(all.content.every((t) => t.source === 'RECURRING'));
  assert.equal((await store.listRecurring())[0].nextDate, '2026-12-05');
  await store.setRecurringActive(rule.id, false);
  assert.equal(await store.runRecurring('2027-03-01'), 0);
});

test('accounts: balances, transfers and credit card dues', async () => {
  const { store, id } = await fresh();
  const bank = await store.saveAccount({ name: 'HDFC', type: 'BANK', openingBalance: 10000 });
  const card = await store.saveAccount({ name: 'Visa', type: 'CREDIT_CARD', openingBalance: 0, creditLimit: 50000, dueDay: 20 });
  await store.createTransaction({ amount: 3000, type: 'EXPENSE', categoryId: id('Shopping'), txnDate: '2026-11-05', accountId: card.id });
  let list = await store.listAccounts();
  assert.equal(list.find((a) => a.name === 'Visa').due, 3000);
  assert.equal(list.find((a) => a.name === 'Visa').availableCredit, 47000);
  await store.createTransfer({ fromAccountId: bank.id, toAccountId: card.id, amount: 3000, txnDate: '2026-11-18' });
  list = await store.listAccounts();
  assert.equal(list.find((a) => a.name === 'Visa').due, 0);
  assert.equal(list.find((a) => a.name === 'HDFC').balance, 7000);
  await assert.rejects(store.createTransfer({ fromAccountId: bank.id, toAccountId: bank.id, amount: 1, txnDate: '2026-11-18' }), /different/);
  await assert.rejects(store.deleteAccount(bank.id), /used by/);
  // transfers are not expenses
  assert.equal((await store.summary('2026-11')).totalExpense, 3000);
});

test('goals: progress, monthly amount and over-withdrawal', async () => {
  const { store } = await fresh();
  const g = await store.saveGoal({ name: 'Laptop', targetAmount: 60000, targetDate: '2099-03-31' });
  assert.equal(g.percent, 0);
  const g2 = await store.contributeGoal(g.id, 15000);
  assert.equal(g2.percent, 25);
  assert.equal(g2.remaining, 45000);
  await assert.rejects(store.contributeGoal(g.id, -20000), /take back more/);
  assert.equal((await store.contributeGoal(g.id, 45000)).completed, true);
});

test('learned rules change the suggested category for imports', async () => {
  const { store, id } = await fresh();
  const sms = 'Rs.250.00 debited from A/c XX1234 on 05-11-26 to VPA rapido@axis (UPI Ref 9). -HDFC Bank';
  const before = await store.parseMessage({ body: sms });
  await store.saveRule({ keyword: ' Rapido ', categoryId: id('Travel') });
  const after = await store.parseMessage({ body: sms });
  assert.equal(after.suggestedCategory, 'Travel');
  assert.ok(before.suggestedCategory !== undefined);
  assert.equal((await store.listRules())[0].keyword, 'rapido');
  await store.deleteRule((await store.listRules())[0].id);
  assert.equal((await store.listRules()).length, 0);
});

test('multi-currency converts with the rate and keeps the original', async () => {
  const { store, id } = await fresh();
  const t = await store.createTransaction({ amount: 20, type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-11-05', currency: 'usd', fxRate: 83.5 });
  assert.equal(t.amount, 1670);
  assert.equal(t.currency, 'USD');
  assert.equal(t.originalAmount, 20);
  await assert.rejects(store.createTransaction({ amount: 20, type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-11-05', currency: 'USD' }), /exchange rate/);
  assert.equal((await store.summary('2026-11')).totalExpense, 1670);
});

test('receipts are stored encrypted and removed with the transaction', async () => {
  const { db, store, id } = await fresh();
  const t = await store.createTransaction({ amount: 5, type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-11-05' });
  await store.saveReceipt(t.id, { contentType: 'image/png', data: 'SECRETIMAGEDATA', size: 10 });
  assert.equal((await store.listTransactions()).content[0].hasReceipt, true);
  assert.ok(!JSON.stringify([...db._raw.records.values()]).includes('SECRETIMAGEDATA'));
  await assert.rejects(store.saveReceipt(t.id, { contentType: 'application/pdf', data: 'x', size: 1 }), /JPEG/);
  await assert.rejects(store.saveReceipt(t.id, { contentType: 'image/png', data: 'x', size: 4 * 1024 * 1024 }), /3 MB/);
  const again = await loginLocal(db, { username: 'asha', pin: '1234' });
  assert.equal((await again.store.getReceipt(t.id)).data, 'SECRETIMAGEDATA');
  await store.deleteTransaction(t.id);
  assert.equal([...db._raw.records.keys()].filter((k) => k.includes('rcpt')).length, 0);
});

test('change PIN re-encrypts everything; old PIN stops working', async () => {
  const { db, store, id } = await fresh();
  await store.createTransaction({ amount: 77, type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-11-05', note: 'keep me' });
  await assert.rejects(changeLocalPin(db, { username: 'asha', currentPin: '0000', newPin: '5678' }), /incorrect/);
  await assert.rejects(changeLocalPin(db, { username: 'asha', currentPin: '1234', newPin: '12' }), /4 to 8/);
  await changeLocalPin(db, { username: 'asha', currentPin: '1234', newPin: '567890' });
  await assert.rejects(loginLocal(db, { username: 'asha', pin: '1234' }), /Invalid/);
  const back = await loginLocal(db, { username: 'asha', pin: '567890' });
  assert.equal(back.store.corruptRecords, 0);
  assert.equal((await back.store.listTransactions()).content[0].note, 'keep me');
});

test('move data: export from one store and import into another, twice, without duplicates', async () => {
  const a = await fresh('One');
  const bank = await a.store.saveAccount({ name: 'HDFC', type: 'BANK', openingBalance: 500 });
  await a.store.createTransaction({ amount: 10, type: 'EXPENSE', categoryId: a.id('Food'), txnDate: '2026-11-05', note: 'Tea #x', accountId: bank.id });
  await a.store.saveBudget({ categoryId: a.id('Food'), month: '2026-11', limitAmount: 900 });
  await a.store.saveGoal({ name: 'Trip', targetAmount: 1000 });
  await a.store.saveRule({ keyword: 'chai', categoryId: a.id('Food') });
  await a.store.saveRecurring({ amount: 99, type: 'EXPENSE', categoryId: a.id('Bills'), frequency: 'MONTHLY', startDate: '2099-01-31', note: 'Plan' });
  const bundle = JSON.parse(JSON.stringify(await a.store.exportAll()));
  assert.equal(bundle.recurring[0].anchorDay, 31);
  const b = await fresh('Two');
  const r1 = await b.store.importAll(bundle);
  assert.equal(r1.transactions, 1); assert.equal(r1.accounts, 1); assert.equal(r1.goals, 1); assert.equal(r1.rules, 1); assert.equal(r1.recurring, 1);
  const r2 = await b.store.importAll(bundle);
  assert.deepEqual([r2.transactions, r2.accounts, r2.goals, r2.rules, r2.recurring, r2.budgets], [0, 0, 0, 0, 0, 0]);
  assert.equal((await b.store.listTransactions()).totalElements, 1);
  assert.equal((await b.store.listAccounts())[0].balance, 490);
  assert.equal((await b.store.listRecurring())[0].nextDate, '2099-01-31');
  await assert.rejects(b.store.importAll({ hello: 1 }), /not an Expense Tracker data file/);
});

test('merchant keywords for learned rules', () => {
  assert.equal(keywordFromMerchant('UPI-SWIGGY-swiggy@icici-4821937'), 'swiggy swiggy@icici');
  assert.equal(keywordFromMerchant('Rapido'), 'rapido');
  assert.equal(keywordFromMerchant('ab'), null);
  assert.equal(keywordFromMerchant(null), null);
});

test('subcategories: parent rules, one level, delete order, and they survive move data', async () => {
  const { store, id } = await fresh();
  const food = id('Food');
  const groceries = await store.createCategory({ name: 'Groceries', type: 'EXPENSE', parentId: food });
  assert.equal(groceries.parentId, food);
  await assert.rejects(store.createCategory({ name: 'Veg', type: 'EXPENSE', parentId: groceries.id }), /own subcategories/);
  await assert.rejects(store.createCategory({ name: 'Bonus', type: 'INCOME', parentId: food }), /same type/);
  await assert.rejects(store.deleteCategory(food), /subcategories/);
  await store.createTransaction({ amount: 10, type: 'EXPENSE', categoryId: groceries.id, txnDate: '2026-11-05' });
  const bundle = JSON.parse(JSON.stringify(await store.exportAll()));
  assert.equal(bundle.categories.find((c) => c.name === 'Groceries').parent, 'Food');
  const other = await fresh('Two');
  await other.store.importAll(bundle);
  const cats = await other.store.listCategories();
  assert.equal(cats.find((c) => c.name === 'Groceries').parentId, cats.find((c) => c.name === 'Food').id);
});

test('calendar totals per day, including transfers', async () => {
  const { store, id } = await fresh();
  const a = await store.saveAccount({ name: 'A', type: 'BANK', openingBalance: 0 });
  const b = await store.saveAccount({ name: 'B', type: 'CASH', openingBalance: 0 });
  await store.createTransaction({ amount: 100, type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-11-05' });
  await store.createTransaction({ amount: 40.5, type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-11-05' });
  await store.createTransaction({ amount: 5000, type: 'INCOME', categoryId: id('Salary'), txnDate: '2026-11-01' });
  await store.createTransaction({ amount: 1, type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-10-31' });
  await store.createTransfer({ fromAccountId: a.id, toAccountId: b.id, amount: 10, txnDate: '2026-11-05' });
  const cal = await store.calendar('2026-11');
  assert.deepEqual(cal.map((d) => d.date), ['2026-11-01', '2026-11-05']);
  assert.deepEqual(cal[1], { date: '2026-11-05', income: 0, expense: 140.5, count: 2, transfers: 1 });
});

test('asset history follows month ends and counts credit cards as liabilities', async () => {
  const { store, id } = await fresh();
  const bank = await store.saveAccount({ name: 'Bank', type: 'BANK', openingBalance: 1000 });
  const card = await store.saveAccount({ name: 'Card', type: 'CREDIT_CARD', openingBalance: 0, creditLimit: 5000, dueDay: 10 });
  await store.createTransaction({ amount: 300, type: 'EXPENSE', categoryId: id('Shopping'), txnDate: '2000-01-15', accountId: card.id });
  const h = await store.assetHistory(3);
  assert.equal(h.length, 3);
  assert.deepEqual([h[2].assets, h[2].liabilities, h[2].net], [1000, 300, 700]);
  await store.createTransfer({ fromAccountId: bank.id, toAccountId: card.id, amount: 300, txnDate: '2000-02-01' });
  const h2 = await store.assetHistory(1);
  assert.deepEqual([h2[0].assets, h2[0].liabilities, h2[0].net], [700, 0, 700]);
});

test('reminder checklist: missing budget and no recent activity', async () => {
  const { store, id } = await fresh();
  const s = await store.reminderStatus();
  assert.equal(s.budgetSet, false);
  assert.ok(s.todo.some((t) => /Set your budget/.test(t)));
  assert.ok(s.todo.some((t) => /last 7 days/.test(t)));
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  await store.saveBudget({ categoryId: id('Food'), month: iso.slice(0, 7), limitAmount: 100 });
  await store.createTransaction({ amount: 5, type: 'EXPENSE', categoryId: id('Food'), txnDate: iso });
  const s2 = await store.reminderStatus();
  assert.equal(s2.budgetSet, true);
  assert.equal(s2.recentActivity, true);
});
