// Dates for repeating transactions. Mirrors the backend RecurrenceMath.
const pad = (n) => String(n).padStart(2, '0');
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-12

export const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
export const fmtIso = ({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`;

export function addDays(iso, n) {
  const { y, m, d } = parseIso(iso);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** The occurrence after `current`. Monthly/yearly keep the anchor day, clamped to the month length. */
export function nextOccurrence(current, frequency, anchorDay) {
  if (frequency === 'WEEKLY') return addDays(current, 7);
  const { y, m } = parseIso(current);
  let ny = y;
  let nm = m;
  if (frequency === 'MONTHLY') { nm += 1; if (nm > 12) { nm = 1; ny += 1; } }
  else if (frequency === 'YEARLY') { ny += 1; }
  else throw new Error(`Unknown frequency ${frequency}`);
  return fmtIso({ y: ny, m: nm, d: Math.min(anchorDay, daysIn(ny, nm)) });
}

/**
 * Every occurrence of a rule that is due on or before `today` and not past its end date.
 * Returns the dates plus the rule's new nextDate. A safety cap stops runaway loops.
 */
export function dueOccurrences(rule, today, cap = 400) {
  const dates = [];
  let next = rule.nextDate;
  while (next <= today && (!rule.endDate || next <= rule.endDate) && dates.length < cap) {
    dates.push(next);
    next = nextOccurrence(next, rule.frequency, rule.anchorDay);
  }
  return { dates, nextDate: next };
}
