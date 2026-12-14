import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStatementCsv, parseDate, parseAmount, applyRuleNames } from './statementCsv.js';

test('dates and amounts in common bank formats', () => {
  assert.equal(parseDate('05/11/2026'), '2026-11-05');
  assert.equal(parseDate('5-Nov-26'), '2026-11-05');
  assert.equal(parseDate('2026-11-05 10:30:00'), '2026-11-05');
  assert.equal(parseDate('31/02/2026'), null);
  assert.equal(parseAmount('1,23,456.50'), 123456.5);
  assert.equal(parseAmount('₹ 450.00 Dr'), -450);
  assert.equal(parseAmount('(99.10)'), -99.1);
  assert.equal(parseAmount(''), null);
});

test('debit/credit columns, preamble lines, totals skipped, repeated rows kept apart', () => {
  const csv = [
    'Account Statement for XX1234', '',
    'Date,Narration,Chq/Ref No,Withdrawal Amt.,Deposit Amt.,Closing Balance',
    '01/11/26,"SALARY ACME, LTD",,,"40,000.00","50,000.00"',
    '05/11/26,UPI-SWIGGY-swiggy@icici,123,450.50,,"49,549.50"',
    '05/11/26,UPI-TEA STALL,124,20.00,,"49,529.50"',
    '05/11/26,UPI-TEA STALL,125,20.00,,"49,529.50"',
    'Opening balance,,,,,',
  ].join('\n');
  const { items, skipped } = parseStatementCsv(csv);
  assert.equal(items.length, 4);
  assert.equal(skipped, 1);
  assert.deepEqual([items[0].type, items[0].amount, items[0].date, items[0].suggestedCategory], ['INCOME', 40000, '2026-11-01', 'Salary']);
  assert.equal(items[1].type, 'EXPENSE');
  assert.equal(new Set(items.map((i) => i.sourceRef)).size, 4);
  assert.deepEqual(parseStatementCsv(csv).items.map((i) => i.sourceRef), items.map((i) => i.sourceRef)); // stable, so re-import is detected
  assert.ok(items.every((i) => i.sourceRef.length <= 64));
});

test('single Amount column with Dr/Cr flag, semicolon separated', () => {
  const csv = 'Txn Date;Description;Amount;Dr/Cr\n05-11-2026;Rent;12000;DR\n06-11-2026;Refund;300;CR\n';
  const { items } = parseStatementCsv(csv);
  assert.deepEqual(items.map((i) => [i.type, i.amount]), [['EXPENSE', 12000], ['INCOME', 300]]);
});

test('unreadable files give a clear error; learned rules override the guess', () => {
  assert.throws(() => parseStatementCsv('hello,world\n1,2'), /Could not find the columns/);
  assert.throws(() => parseStatementCsv('Date,Narration,Debit,Credit\nx,y,,'), /No transactions/);
  const { items } = parseStatementCsv('Date,Narration,Debit,Credit\n05/11/26,RAPIDO RIDE,250,\n');
  assert.equal(applyRuleNames(items, [{ keyword: 'rapido', category: 'Travel' }])[0].suggestedCategory, 'Travel');
});
