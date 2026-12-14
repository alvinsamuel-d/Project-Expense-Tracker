import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryDb } from './localDb.js';
import { registerLocal, loginLocal, exportBackup, importBackup } from './localAuth.js';
import { extractMessages } from './smsFile.js';
import { csvCell } from './calc.js';

const month = '2026-11';

async function fresh() {
  const db = createMemoryDb();
  const { store } = await registerLocal(db, { username: 'Asha', name: 'Asha', pin: '1234' });
  const cats = await store.listCategories();
  const id = (n) => cats.find((c) => c.name === n).id;
  return { db, store, id };
}

test('registers with default categories and encrypts everything at rest', async () => {
  const { db, store, id } = await fresh();
  assert.equal((await store.listCategories()).length, 12);
  await store.createTransaction({ amount: 450.5, type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-11-05', note: 'Groceries SECRETNOTE', paymentMode: 'UPI' });
  const raw = JSON.stringify([...db._raw.records.values()]);
  assert.ok(!raw.includes('SECRETNOTE') && !raw.includes('450') && !raw.includes('Groceries') && !raw.includes('Food'));
});

test('PIN logs back in, wrong PIN fails, and 5 failures lock the account', async () => {
  const { db, store, id } = await fresh();
  await store.createTransaction({ amount: 10, type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-11-05' });
  const back = await loginLocal(db, { username: ' ASHA ', pin: '1234' });
  assert.equal((await back.store.listTransactions()).totalElements, 1);
  for (let i = 0; i < 5; i++) await assert.rejects(loginLocal(db, { username: 'asha', pin: '0000' }), /Invalid username or PIN/);
  await assert.rejects(loginLocal(db, { username: 'asha', pin: '1234' }), /Too many failed attempts/);
});

test('validation and category/type matching', async () => {
  const { store, id } = await fresh();
  await assert.rejects(store.createTransaction({ amount: 0, type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-11-05' }), /greater than 0/);
  await assert.rejects(store.createTransaction({ amount: 5, type: 'INCOME', categoryId: id('Food'), txnDate: '2026-11-05' }), /expense/);
  await assert.rejects(store.createCategory({ name: 'food', type: 'EXPENSE' }), /already exists/);
});

test('budget warnings at 80% and 100%, and summary maths', async () => {
  const { store, id } = await fresh();
  await store.saveBudget({ categoryId: id('Food'), month, limitAmount: 1000 });
  const base = { type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-11-05' };
  assert.equal((await store.createTransaction({ ...base, amount: 700 })).budgetWarning, undefined);
  assert.equal((await store.createTransaction({ ...base, amount: 150 })).budgetWarning, 'You have used 85% of your Food budget');
  assert.match((await store.createTransaction({ ...base, amount: 200 })).budgetWarning, /reached or exceeded.*105%/);
  await store.createTransaction({ amount: 40000, type: 'INCOME', categoryId: id('Salary'), txnDate: '2026-11-01' });
  const s = await store.summary(month);
  assert.deepEqual([s.totalIncome, s.totalExpense, s.balance], [40000, 1050, 38950]);
  const [b] = await store.listBudgets(month);
  assert.equal(b.status, 'EXCEEDED');
  const cat = await store.byCategory(month);
  assert.equal(cat[0].category, 'Food');
});

test('floating point money stays exact', async () => {
  const { store, id } = await fresh();
  for (const a of [0.1, 0.2]) await store.createTransaction({ amount: a, type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-11-05' });
  assert.equal((await store.summary(month)).totalExpense, 0.3);
});

test('SMS import: preview, save, and the same SMS is never imported twice', async () => {
  const { store, id } = await fresh();
  const sms = 'Rs.450.50 debited from A/c XX1234 on 05-11-26 to VPA swiggy@icici (UPI Ref 1). -HDFC Bank';
  const { items, unparseable } = await store.parseBatch([{ body: sms }, { body: sms }, { body: 'Your OTP is 123456' }]);
  assert.equal(unparseable, 1);
  assert.deepEqual(items.map((i) => i.duplicate), [false, true]);
  const p = items[0];
  const req = { amount: p.amount, type: p.type, categoryId: id('Food'), txnDate: p.date, note: p.note, paymentMode: p.paymentMode, sourceRef: p.sourceRef };
  assert.deepEqual(await store.createBatch([req, req]), { saved: 1, skippedDuplicates: 1 });
  await assert.rejects(store.createTransaction(req), /already imported/);
  assert.equal((await store.parseMessage({ body: sms })).duplicate, true);
});

test('batch is all or nothing when one row is invalid', async () => {
  const { store, id } = await fresh();
  const good = { amount: 5, type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-11-05' };
  await assert.rejects(store.createBatch([good, { ...good, amount: -1 }]));
  assert.equal((await store.listTransactions()).totalElements, 0);
});

test('search, filter and paginate', async () => {
  const { store, id } = await fresh();
  for (let i = 1; i <= 12; i++) await store.createTransaction({ amount: i, type: 'EXPENSE', categoryId: id('Food'), txnDate: `2026-11-${String(i).padStart(2, '0')}`, note: i === 7 ? 'Pizza night' : '' });
  const all = await store.listTransactions({ page: 0, size: 10 });
  assert.equal(all.totalPages, 2);
  assert.equal(all.content[0].txnDate, '2026-11-12');
  assert.equal((await store.listTransactions({ q: 'pizza' })).totalElements, 1);
  assert.equal((await store.listTransactions({ from: '2026-11-10', to: '2026-11-11' })).totalElements, 2);
});

test('a category in use cannot be deleted; unused deletes with its budgets', async () => {
  const { store, id } = await fresh();
  await store.createTransaction({ amount: 5, type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-11-05' });
  await assert.rejects(store.deleteCategory(id('Food')), /has transactions/);
  await store.saveBudget({ categoryId: id('Travel'), month, limitAmount: 100 });
  await store.deleteCategory(id('Travel'));
  assert.equal((await store.listBudgets(month)).length, 0);
});

test('encrypted backup restores into a fresh device, tampering is detected, wrong PIN fails', async () => {
  const { db, store, id } = await fresh();
  await store.createTransaction({ amount: 99, type: 'EXPENSE', categoryId: id('Food'), txnDate: '2026-11-05', note: 'x' });
  const bundle = JSON.parse(JSON.stringify(await exportBackup(db, 'asha')));
  const other = createMemoryDb();
  await importBackup(other, bundle);
  await assert.rejects(importBackup(other, bundle), (e) => e.code === 'EXISTS');
  await assert.rejects(loginLocal(other, { username: 'asha', pin: '9999' }), /Invalid/);
  const { store: restored } = await loginLocal(other, { username: 'asha', pin: '1234' });
  assert.equal((await restored.listTransactions()).content[0].note, 'x');
  // a flipped byte in one record is skipped, not shown as garbage
  const bad = JSON.parse(JSON.stringify(bundle));
  const b = bad.records[0].blob; bad.records[0].blob = b.slice(0, -4) + (b.endsWith('AAAA') ? 'BBBB' : 'AAAA');
  const third = createMemoryDb(); await importBackup(third, bad);
  assert.equal((await loginLocal(third, { username: 'asha', pin: '1234' })).store.corruptRecords, 1);
  await assert.rejects(importBackup(createMemoryDb(), { ...bundle, records: [{ ...bundle.records[0], owner: 'someone' }] }), /damaged/);
  await assert.rejects(importBackup(createMemoryDb(), { hello: 1 }), /not an Expense Tracker backup/);
});

test('SMS file reader handles Android XML, CSV and plain text', () => {
  const xml = '<smses><sms address="HDFCBK" date="1762300800000" type="1" body="Rs.10 debited &amp; paid to X" /><sms type="2" body="sent by me" /></smses>';
  const x = extractMessages('sms.xml', xml);
  assert.equal(x.length, 1);
  assert.equal(x[0].body, 'Rs.10 debited & paid to X');
  assert.match(x[0].date, /^2025-11-0[45]$/);
  assert.equal(extractMessages('a.csv', 'date,body\n2026-11-05,"Rs.5 debited, ok"\n')[0].body, 'Rs.5 debited, ok');
  assert.equal(extractMessages('a.txt', 'one\n\ntwo').length, 2);
});

test('CSV cells neutralise formulas', () => {
  assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(csvCell('plain'), '"plain"');
});
