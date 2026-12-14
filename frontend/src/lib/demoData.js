// Sample data for the local demo user, so every screen has something to show.
import { addMonths, currentMonth, todayIso } from './money.js';
import { resolveCategoryId } from './calc.js';

const EXPENSES = [
  ['Rent', 12000, 5, 'BANK', 'House rent'],
  ['Food', 450.5, 3, 'UPI', 'Groceries'],
  ['Food', 320, 8, 'CARD', 'Dinner out'],
  ['Food', 180, 11, 'CASH', 'Tea and snacks'],
  ['Travel', 250, 6, 'UPI', 'Cab to office'],
  ['Travel', 1800, 12, 'CARD', 'Fuel'],
  ['Shopping', 2499, 10, 'CARD', 'Shoes'],
  ['Bills', 899, 7, 'UPI', 'Mobile recharge'],
  ['Bills', 1450, 9, 'BANK', 'Electricity bill'],
  ['Entertainment', 649, 13, 'CARD', 'Streaming and a movie'],
  ['Health', 540, 4, 'CASH', 'Pharmacy'],
];

export async function seedDemoData(store) {
  const cats = await store.listCategories();
  const today = todayIso();
  const thisMonth = currentMonth();
  const dayOf = (ym, d) => `${ym}-${String(Math.min(d, 28)).padStart(2, '0')}`;
  const requests = [];
  for (let back = 2; back >= 0; back--) {
    const ym = addMonths(thisMonth, -back);
    requests.push({ amount: 40000, type: 'INCOME', categoryId: resolveCategoryId(cats, 'Salary', 'INCOME'), txnDate: dayOf(ym, 1), note: 'Monthly salary', paymentMode: 'BANK' });
    for (const [cat, amount, day, mode, note] of EXPENSES) {
      requests.push({ amount, type: 'EXPENSE', categoryId: resolveCategoryId(cats, cat, 'EXPENSE'), txnDate: dayOf(ym, day), note, paymentMode: mode });
    }
  }
  await store.createBatch(requests.filter((r) => r.txnDate <= today));
  for (const [cat, limit] of [['Food', 1100], ['Travel', 5000], ['Shopping', 2500]]) {
    await store.saveBudget({ categoryId: resolveCategoryId(cats, cat, 'EXPENSE'), month: thisMonth, limitAmount: limit });
  }
}
