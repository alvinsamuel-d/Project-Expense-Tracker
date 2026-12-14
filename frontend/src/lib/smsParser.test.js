import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSms } from './smsParser.js';

const fb = '2026-11-13';

test('UPI debit with VPA', () => {
  const t = parseSms('Rs.450.50 debited from A/c XX1234 on 05-11-26 to VPA swiggy@icici (UPI Ref 123456789012). -HDFC Bank', fb);
  assert.equal(t.amount, 450.5);
  assert.equal(t.type, 'EXPENSE');
  assert.equal(t.date, '2026-11-05');
  assert.equal(t.merchant, 'Swiggy');
  assert.equal(t.paymentMode, 'UPI');
  assert.equal(t.accountHint, '1234');
  assert.equal(t.suggestedCategory, 'Food');
});

test('credit card spend ignores the available limit', () => {
  const t = parseSms('INR 1,250.00 spent on HDFC Bank Credit Card XX4321 at AMAZON on 05-Nov-2026. Avl limit INR 45,000', fb);
  assert.equal(t.amount, 1250);
  assert.equal(t.type, 'EXPENSE');
  assert.equal(t.merchant, 'Amazon');
  assert.equal(t.paymentMode, 'CARD');
  assert.equal(t.suggestedCategory, 'Shopping');
});

test('salary credit', () => {
  const t = parseSms('Your a/c no. XXXXXX1234 is credited by Rs 40000.00 on 01-11-2026 by salary', fb);
  assert.equal(t.type, 'INCOME');
  assert.equal(t.suggestedCategory, 'Salary');
  assert.equal(t.date, '2026-11-01');
});

test('ATM is cash, refund is income, sent-to-person works', () => {
  assert.equal(parseSms('Rs 2000 withdrawn from ATM at T Nagar on 10-11-2026. Avl Bal Rs 15,000', fb).paymentMode, 'CASH');
  assert.equal(parseSms('Dear Customer, Rs 500 refund credited to your account on 02-Nov-2026', fb).type, 'INCOME');
  assert.equal(parseSms('Rs.1,000.00 sent from HDFC Bank A/c *1234 to RAHUL on 03-11-26', fb).merchant, 'Rahul');
});

test('missing date uses the fallback', () => {
  assert.equal(parseSms('Rs.99 debited from A/c XX1234 to VPA chai@okaxis', fb).date, fb);
});

test('non-transactions are rejected', () => {
  for (const m of ['Your OTP is 123456 for txn of Rs 500 at Amazon', 'Get 20% off on Amazon! Offer ends 30-11-2026', 'Avl Bal Rs 10,000 as on 10-11-2026', '  ', null]) {
    assert.equal(parseSms(m, fb), null, String(m));
  }
});

test('same text gives the same fingerprint, different text differs', () => {
  const a = 'Rs.10 debited from A/c XX1 on 01-11-26 to VPA a@b';
  assert.equal(parseSms(a, fb).sourceRef, parseSms('  ' + a + ' ', fb).sourceRef);
  assert.notEqual(parseSms(a, fb).sourceRef, parseSms(a.replace('Rs.10', 'Rs.11'), fb).sourceRef);
});
