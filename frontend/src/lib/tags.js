// #tags inside notes, e.g. "Cab to airport #trip". Same rules as the backend TagUtil.
const TAG = /(?<![\p{L}\p{N}_])#([\p{L}\p{N}_]{1,30})/gu;

export function extractTags(note) {
  if (!note) return [];
  const out = [];
  for (const m of String(note).matchAll(TAG)) {
    const t = m[1].toLowerCase();
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

export function hasTag(note, tag) {
  if (!tag || !String(tag).trim()) return true;
  const t = String(tag).trim().replace(/^#/, '').toLowerCase();
  return extractTags(note).includes(t);
}

/** Totals of expenses per tag between two dates (inclusive), biggest first. */
export function totalsByTag(txns, from, to) {
  const map = new Map();
  for (const t of txns) {
    if (t.type !== 'EXPENSE' || (from && t.txnDate < from) || (to && t.txnDate > to)) continue;
    for (const tag of extractTags(t.note)) {
      const e = map.get(tag) || { tag, cents: 0, count: 0 };
      e.cents += Math.round(Number(t.amount) * 100);
      e.count += 1;
      map.set(tag, e);
    }
  }
  return [...map.values()].map((e) => ({ tag: e.tag, total: e.cents / 100, count: e.count })).sort((a, b) => b.total - a.total);
}
