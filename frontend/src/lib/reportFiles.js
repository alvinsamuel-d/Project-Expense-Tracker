// Builds the Excel and PDF files for a date-range report (data comes from store.rangeReport).
import { buildXlsx } from './xlsx.js';
import { createPdf } from './pdf.js';
import { monthLabel } from './money.js';

const inr = (n) => `Rs. ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function reportXlsx(report) {
  return buildXlsx([
    {
      name: 'Summary',
      columns: [{ header: 'Item', width: 22 }, { header: 'Amount', width: 18, money: true }],
      rows: [['Period', `${report.from} to ${report.to}`], ['Income', report.income], ['Expense', report.expense], ['Net', report.net]],
    },
    {
      name: 'By category',
      columns: [{ header: 'Category', width: 24 }, { header: 'Spent', width: 16, money: true }, { header: 'Share %', width: 10 }],
      rows: report.byCategory.map((c) => [c.category, c.total, c.percent]),
    },
    {
      name: 'By month',
      columns: [{ header: 'Month', width: 18 }, { header: 'Income', width: 16, money: true }, { header: 'Expense', width: 16, money: true }],
      rows: report.byMonth.map((m) => [monthLabel(m.month), m.income, m.expense]),
    },
    {
      name: 'Transactions',
      columns: [{ header: 'Date', width: 12 }, { header: 'Type', width: 10 }, { header: 'Category', width: 20 }, { header: 'Amount', width: 16, money: true },
        { header: 'Account', width: 18 }, { header: 'Payment mode', width: 14 }, { header: 'Note', width: 40 }],
      rows: report.transactions.map((t) => [t.txnDate, t.type, t.category, t.amount, t.accountName || '', t.paymentMode, t.note || '']),
    },
  ]);
}

export function reportPdf(report, who = '') {
  const pdf = createPdf({ title: 'Expense report', footer: `Expense Tracker${who ? ` - ${who}` : ''}` });
  pdf.paragraph(`Period: ${report.from} to ${report.to}`);
  pdf.heading('Summary');
  pdf.table([{ header: 'Item', width: 200 }, { header: 'Amount', width: 150, align: 'right' }], [
    ['Income', inr(report.income)], ['Expense', inr(report.expense)], ['Net (income - expense)', inr(report.net)],
  ]);
  if (report.byCategory.length) {
    pdf.heading('Spending by category');
    pdf.table([{ header: 'Category', width: 220 }, { header: 'Spent', width: 130, align: 'right' }, { header: 'Share', width: 70, align: 'right' }],
      report.byCategory.map((c) => [c.category, inr(c.total), `${c.percent}%`]));
  }
  if (report.byMonth.length > 1) {
    pdf.heading('By month');
    pdf.table([{ header: 'Month', width: 160 }, { header: 'Income', width: 130, align: 'right' }, { header: 'Expense', width: 130, align: 'right' }],
      report.byMonth.map((m) => [monthLabel(m.month), inr(m.income), inr(m.expense)]));
  }
  pdf.heading(`Transactions (${report.transactions.length}${report.truncated ? ', first 5000' : ''})`);
  pdf.table(
    [{ header: 'Date', width: 62 }, { header: 'Category', width: 100 }, { header: 'Amount', width: 96, align: 'right' }, { header: 'Note', width: 257 }],
    report.transactions.map((t) => [t.txnDate, t.category, `${t.type === 'INCOME' ? '+' : '-'} ${inr(t.amount)}`, t.note || '']),
  );
  return pdf.build();
}
