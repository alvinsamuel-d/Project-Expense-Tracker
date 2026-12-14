// Reads a bank statement exported as CSV (net banking "download statement") into the same preview rows the SMS
// import uses. Works with a Debit and Credit column pair, or one Amount column with Dr/Cr or a minus sign.
// PDF statements are not supported: their layout differs for every bank and cannot be read reliably.
import { fingerprint, suggestCategory } from './smsParser.js';

const MAX_ROWS = 20000;

export function parseCsv(text) {
  const clean = String(text).replace(/^﻿/, '');
  const first = clean.split(/\r?\n/, 1)[0] || '';
  const delim = [',', ';', '\t', '|'].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"') { if (clean[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      if (rows.length > MAX_ROWS + 200) break;
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');

/** dd/mm/yyyy, dd-mm-yy, dd-Mon-yyyy, yyyy-mm-dd (Indian statements are day-first). Returns YYYY-MM-DD or null. */
export function parseDate(raw) {
  const s = String(raw || '').trim().split(/[ T]/)[0];
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  let y; let mo; let d;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; } else {
    m = s.match(/^(\d{1,2})[-/. ]([A-Za-z]{3})[a-z]*[-/. ](\d{2,4})$/);
    if (m) { d = +m[1]; mo = MONTHS[m[2].toLowerCase()]; y = +m[3]; } else {
      m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
      if (!m) return null;
      d = +m[1]; mo = +m[2]; y = +m[3];
    }
  }
  if (y < 100) y += 2000;
  if (!mo || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

export function parseAmount(raw) {
  let s = String(raw ?? '').trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (/\bdr\b\.?$/i.test(s)) neg = true;
  s = s.replace(/\b(dr|cr)\b\.?/ig, '').replace(/[₹,\s]|rs\.?|inr/ig, '');
  if (s.startsWith('-')) { neg = true; s = s.slice(1); }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Math.round(parseFloat(s) * 100) / 100;
  return neg ? -n : n;
}

const norm = (h) => String(h || '').toLowerCase().replace(/[^a-z]/g, '');
const FIND = {
  date: (h) => h === 'date' || h === 'txndate' || h === 'transactiondate' || h === 'valuedate' || h === 'postingdate' || h.startsWith('date'),
  desc: (h) => /narration|description|particulars|details|remarks|transactionremarks/.test(h),
  debit: (h) => /^(debit|withdrawal|withdrawals|dr|debitamount|withdrawalamt|withdrawalamount)/.test(h),
  credit: (h) => /^(credit|deposit|deposits|cr|creditamount|depositamt|depositamount)/.test(h),
  amount: (h) => h === 'amount' || h === 'amountinr' || h === 'transactionamount',
  drcr: (h) => h === 'drcr' || h === 'type' || h === 'crdr' || h === 'transactiontype',
  balance: (h) => h.includes('balance'),
};

function findHeader(rows) {
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const h = rows[i].map(norm);
    const col = (k) => h.findIndex((x) => x && FIND[k](x));
    const date = col('date');
    const debit = col('debit');
    const credit = col('credit');
    const amount = col('amount');
    if (date >= 0 && ((debit >= 0 && credit >= 0) || amount >= 0)) {
      return { at: i, date, desc: col('desc'), debit, credit, amount, drcr: col('drcr'), balance: col('balance') };
    }
  }
  return null;
}

/**
 * Returns { items, skipped } where each item looks like a parsed SMS: amount, type, date, merchant, paymentMode,
 * suggestedCategory, note, sourceRef. Rows that are not transactions (opening balance, totals) are counted in skipped.
 */
export function parseStatementCsv(text, accountTag = '') {
  const rows = parseCsv(text);
  const head = findHeader(rows);
  if (!head) throw new Error("Could not find the columns. The file needs a Date column and either Debit and Credit columns or an Amount column.");
  const items = [];
  const seen = new Map();
  let skipped = 0;
  for (const r of rows.slice(head.at + 1, head.at + 1 + MAX_ROWS)) {
    const date = parseDate(r[head.date]);
    let signed = null;
    if (head.debit >= 0 && head.credit >= 0) {
      const d = parseAmount(r[head.debit]);
      const c = parseAmount(r[head.credit]);
      if (d) signed = -Math.abs(d); else if (c) signed = Math.abs(c);
    } else {
      const a = parseAmount(r[head.amount]);
      if (a !== null) {
        const flag = head.drcr >= 0 ? String(r[head.drcr] || '').trim().toLowerCase() : '';
        signed = /^(dr|debit|d|withdrawal)/.test(flag) ? -Math.abs(a) : /^(cr|credit|c|deposit)/.test(flag) ? Math.abs(a) : a;
      }
    }
    if (!date || !signed) { skipped += 1; continue; }
    const narration = String(head.desc >= 0 ? r[head.desc] : '').replace(/\s+/g, ' ').trim();
    const type = signed < 0 ? 'EXPENSE' : 'INCOME';
    const amount = Math.abs(signed);
    const balance = head.balance >= 0 ? String(r[head.balance] || '').trim() : '';
    const base = [date, amount.toFixed(2), type, narration.toLowerCase(), balance, accountTag].join('|');
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    items.push({
      amount, type, date, merchant: narration.slice(0, 60) || null, paymentMode: 'BANK',
      suggestedCategory: suggestCategory(narration, type), note: (narration || 'Bank statement').slice(0, 200),
      sourceRef: `st:${fingerprint(`${base}|${n}`).slice(0, 24)}`, duplicate: false,
    });
  }
  if (!items.length) throw new Error('No transactions found in this file');
  return { items, skipped };
}

/** Lets the user's learned rules (keyword -> category name) override the built-in guess. */
export function applyRuleNames(items, rules) {
  return items.map((p) => {
    const hay = `${p.merchant || ''} ${p.note || ''}`.toLowerCase();
    let best = null;
    for (const r of rules) if (hay.includes(r.keyword) && (!best || r.keyword.length > best.keyword.length)) best = r;
    return best ? { ...p, suggestedCategory: best.category } : p;
  });
}
