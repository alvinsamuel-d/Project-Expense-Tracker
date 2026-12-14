// Turns an uploaded SMS export into a list of { body, date } messages.
// Supported: "SMS Backup & Restore" XML, CSV (with a body/message/text column), and plain text
// (messages separated by blank lines, or one per line).

const MAX_MESSAGES = 5000;

const XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeXml(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    }
    return XML_ENTITIES[e.toLowerCase()] ?? '';
  });
}

const pad = (n) => String(n).padStart(2, '0');

function isoFromMillis(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  const d = new Date(n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function fromXml(text) {
  const out = [];
  for (const tag of text.matchAll(/<sms\b([^>]*)>/gi)) {
    const attrs = {};
    for (const a of tag[1].matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) attrs[a[1]] = decodeXml(a[2]);
    // type 1 = received. Skip messages the user sent.
    if (attrs.body && (attrs.type === undefined || attrs.type === '1')) {
      out.push({ body: attrs.body, date: isoFromMillis(attrs.date) });
    }
  }
  return out;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

function fromCsv(text) {
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const bodyIdx = header.findIndex((h) => ['body', 'message', 'text', 'content', 'sms'].includes(h));
  if (bodyIdx < 0) return fromPlain(text);
  const dateIdx = header.findIndex((h) => ['date', 'time', 'timestamp', 'received'].includes(h));
  return rows.slice(1).filter((r) => r[bodyIdx] && r[bodyIdx].trim()).map((r) => {
    let date;
    if (dateIdx >= 0 && r[dateIdx]) {
      const raw = r[dateIdx].trim();
      date = /^\d{12,}$/.test(raw) ? isoFromMillis(raw) : /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : undefined;
    }
    return { body: r[bodyIdx].trim(), date };
  });
}

function fromPlain(text) {
  const normalized = text.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];
  const blocks = /\n\s*\n/.test(normalized) ? normalized.split(/\n\s*\n/) : normalized.split('\n');
  return blocks.map((b) => b.replace(/\s+/g, ' ').trim()).filter(Boolean).map((body) => ({ body }));
}

/** @returns {{body:string, date?:string}[]} */
export function extractMessages(fileName, text) {
  const name = (fileName || '').toLowerCase();
  const trimmed = text.replace(/^﻿/, '').trim();
  let list;
  if (name.endsWith('.xml') || trimmed.startsWith('<')) list = fromXml(trimmed);
  else if (name.endsWith('.csv')) list = fromCsv(trimmed);
  else list = fromPlain(trimmed);
  return list.filter((m) => m.body && m.body.length <= 1000).slice(0, MAX_MESSAGES);
}
