// Reads bank / card / UPI text messages (Indian formats such as
// "Rs.450.50 debited from A/c XX1234 on 05-11-26 to VPA swiggy@icici ...").
// Rule-based and deterministic. This mirrors backend SmsParserService.java so that
// "local" mode (no backend) and "cloud" mode give the same results.

const AMOUNT = /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi;
const BALANCE_WORDS = /\b(avl|avail\w*|bal\w*|limit|outstanding|due)\b/i;
const OTP = /\b(otp|one[- ]time password)\b/i;
const DEBIT = /\b(debited|debit|spent|paid|purchase|purchased|withdrawn|withdrawal|sent|deducted)\b/i;
const CREDIT = /\b(credited|credit|received|deposited|refund|refunded|added)\b/i;

const DATE_ISO = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/;
const DATE_NUM = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/;
const DATE_MON = /\b(\d{1,2})[- ]([a-z]{3})[a-z]*[- ,]*(\d{4}|\d{2})\b/gi;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const VPA = /\bVPA\s+([\w.\-]+)@\w+/i;
const MERCHANT_BODY =
  "([A-Za-z0-9][A-Za-z0-9 &'._*\\-]{1,40}?)(?=\\s+(?:on|via|using|ref|upi|avl|avail|bal|from|dated|for|txn|if|at)\\b|\\s*\\(|[.,;]\\s|[.,;]$|$)";
const MERCHANT_DEBIT = new RegExp('\\b(?:at|to|towards)\\s+' + MERCHANT_BODY, 'gi');
const MERCHANT_CREDIT = new RegExp('\\b(?:by|from)\\s+' + MERCHANT_BODY, 'gi');
const BAD_MERCHANT = /^(a\/c|acct|account|your|the|bank|a|an|you|xx|x+\d*|rs|inr)\b.*|^₹.*/i;
const ACCOUNT = /(?:a\/c|acct|account|card)(?:\s*no\.?)?\s*(?:ending\s*)?[:-]?\s*(?:x+|\*+)?\s*(\d{3,4})\b/i;

const kw = (alt) => new RegExp('\\b(' + alt + ')\\b', 'i');
const DEBIT_CATEGORIES = [
  ['Rent', kw('rent')],
  ['Food', kw('swiggy|zomato|restaurant|cafe|coffee|dominos|pizza|kfc|mcdonalds?|blinkit|zepto|bigbasket|grocery|groceries|food|bakery|hotel')],
  ['Travel', kw('uber|ola|rapido|irctc|redbus|makemytrip|flight|airlines?|indigo|metro|fuel|petrol|diesel|fastag|toll|bpcl|hpcl|iocl|cab|train')],
  ['Entertainment', kw('netflix|spotify|hotstar|prime video|bookmyshow|youtube|movie|pvr|inox')],
  ['Health', kw('pharmacy|apollo|medplus|hospital|clinic|medical|1mg|pharmeasy|doctor')],
  ['Bills', kw('electricity|tneb|tangedco|bescom|water|gas|recharge|jio|airtel|vodafone|broadband|bsnl|insurance|emi|dth|tata play|postpaid|bills?')],
  ['Shopping', kw('amazon|flipkart|myntra|ajio|meesho|nykaa|mall|store|mart')],
];

const pad = (n) => String(n).padStart(2, '0');

function safeDate(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

const year = (y) => (y.length === 2 ? 2000 + Number(y) : Number(y));

function findAmount(text) {
  for (const m of text.matchAll(AMOUNT)) {
    const before = text.slice(Math.max(0, m.index - 20), m.index);
    if (BALANCE_WORDS.test(before)) continue; // "Avl Bal Rs 10,000" is the balance, not the transaction
    const n = Number(m[1].replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function findDirection(text) {
  // "credit card" / "debit card" name the instrument, not the direction
  const t = text.replace(/\b(credit|debit)\s*cards?\b/gi, 'card');
  const di = t.search(DEBIT);
  const ci = t.search(CREDIT);
  if (di < 0 && ci < 0) return null;
  if (di < 0) return 'INCOME';
  if (ci < 0) return 'EXPENSE';
  return di < ci ? 'EXPENSE' : 'INCOME';
}

function findDate(text) {
  let m = text.match(DATE_ISO);
  if (m) {
    const d = safeDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (d) return d;
  }
  m = text.match(DATE_NUM);
  if (m) {
    const d = safeDate(year(m[3]), Number(m[2]), Number(m[1]));
    if (d) return d;
  }
  for (const mm of text.matchAll(DATE_MON)) {
    const idx = MONTHS.indexOf(mm[2].toLowerCase());
    if (idx >= 0) {
      const d = safeDate(year(mm[3]), idx + 1, Number(mm[1]));
      if (d) return d;
    }
  }
  return null;
}

function firstGood(pattern, text) {
  for (const m of text.matchAll(pattern)) {
    const candidate = m[1].trim();
    if (!BAD_MERCHANT.test(candidate) && candidate.length >= 2) return candidate;
  }
  return null;
}

function tidy(raw) {
  let s = raw.replace(/[.\-_*\s]+$/, '').trim();
  if (!s) return null;
  if (s === s.toUpperCase() || s === s.toLowerCase()) {
    s = s.toLowerCase().split(' ').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  }
  return s.length > 80 ? s.slice(0, 80) : s;
}

function findMerchant(text, type) {
  const vpa = text.match(VPA);
  if (vpa) return tidy(vpa[1]);
  let m = firstGood(type === 'EXPENSE' ? MERCHANT_DEBIT : MERCHANT_CREDIT, text);
  // for debits "from A/c ..." is our own account, so only credits fall back to the other pattern
  if (!m && type === 'INCOME') m = firstGood(MERCHANT_DEBIT, text);
  return m ? tidy(m) : null;
}

function findMode(text) {
  const t = text.toLowerCase();
  if (t.includes('atm') || t.includes('cash withdraw')) return 'CASH';
  if (t.includes('upi') || t.includes('vpa')) return 'UPI';
  if (t.includes('card')) return 'CARD';
  if (/neft|imps|rtgs|a\/c|account/.test(t)) return 'BANK';
  return 'OTHER';
}

export function suggestCategory(text, type) {
  const t = text.toLowerCase();
  if (type === 'INCOME') {
    if (t.includes('salary') || t.includes('payroll')) return 'Salary';
    if (t.includes('interest')) return 'Interest';
    return 'Other Income';
  }
  if (t.includes('atm')) return 'Other';
  for (const [name, re] of DEBIT_CATEGORIES) if (re.test(t)) return name;
  return 'Other';
}

/** Two independent 53-bit string hashes (cyrb53). Not cryptographic; only used to spot repeated imports. */
function cyrb53(str, seed) {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

export function fingerprint(normalizedText) {
  const t = normalizedText.toLowerCase();
  return cyrb53(t, 1).toString(16).padStart(14, '0') + cyrb53(t, 7).toString(16).padStart(14, '0');
}

/**
 * Parses one message. Returns null when it is not a completed credit or debit with an amount
 * (OTPs, offers and balance alerts are rejected).
 * @param {string} message
 * @param {string} [fallbackDate] 'YYYY-MM-DD' used when the text has no date (defaults to today)
 */
export function parseSms(message, fallbackDate) {
  if (typeof message !== 'string' || !message.trim() || message.length > 2000) return null;
  const text = message.replace(/\s+/g, ' ').trim();
  if (OTP.test(text)) return null;

  const amount = findAmount(text);
  if (amount === null || amount <= 0) return null;
  const type = findDirection(text);
  if (!type) return null;

  const today = new Date();
  const date = findDate(text) || fallbackDate || `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const merchant = findMerchant(text, type);
  const accountMatch = text.match(ACCOUNT);
  return {
    amount,
    type,
    date,
    merchant,
    paymentMode: findMode(text),
    accountHint: accountMatch ? accountMatch[1] : null,
    suggestedCategory: suggestCategory(text, type),
    note: merchant || 'SMS transaction',
    sourceRef: fingerprint(text),
    duplicate: false,
  };
}
