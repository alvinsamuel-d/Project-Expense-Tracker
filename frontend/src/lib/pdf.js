// Small dependency-free PDF writer for text reports (A4, built-in Helvetica fonts).
// The standard fonts have no rupee sign, so reports use "Rs." and unknown characters become "?".
const W = 595.28;
const H = 841.89;
const M = 40;

const toLatin = (s) => String(s ?? '')
  .replace(/₹/g, 'Rs.').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...')
  // eslint-disable-next-line no-control-regex
  .replace(/[^\x20-\x7e\xa1-\xff]/g, '?');
const pdfStr = (s) => `(${toLatin(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')})`;

// approximate Helvetica width, good enough to truncate and right-align
const textWidth = (s, size, bold) => toLatin(s).length * size * (bold ? 0.56 : 0.52);
const fit = (s, width, size, bold) => {
  let t = toLatin(s);
  if (textWidth(t, size, bold) <= width) return t;
  while (t.length > 1 && textWidth(`${t}...`, size, bold) > width) t = t.slice(0, -1);
  return `${t}...`;
};

export function createPdf({ title, footer = '' }) {
  const pages = [];
  let ops = null;
  let y = 0;

  const newPage = () => { ops = []; pages.push(ops); y = H - M; };
  const text = (x, yy, s, size = 10, bold = false, align = 'left', maxWidth = 0) => {
    let t = maxWidth ? fit(s, maxWidth, size, bold) : toLatin(s);
    let px = x;
    if (align === 'right') px = x - textWidth(t, size, bold);
    ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${px.toFixed(2)} ${yy.toFixed(2)} Td ${pdfStr(t)} Tj ET`);
  };
  const line = (x1, y1, x2, y2, gray = 0.8) => ops.push(`${gray} G 0.5 w ${x1} ${y1} m ${x2} ${y2} l S 0 G`);
  const ensure = (need) => { if (y - need < M + 20) newPage(); };
  newPage();
  text(M, y, title, 18, true); y -= 24;

  const api = {
    heading(s) { ensure(40); y -= 8; text(M, y, s, 12, true); y -= 6; line(M, y, W - M, y); y -= 14; },
    paragraph(s) { ensure(16); text(M, y, s, 10, false, 'left', W - 2 * M); y -= 14; },
    gap(n = 8) { y -= n; },
    /** columns: [{ header, width (points), align }] rows: arrays of strings */
    table(columns, rows) {
      const drawHeader = () => {
        ensure(24);
        let x = M;
        for (const c of columns) { text(c.align === 'right' ? x + c.width - 4 : x, y, c.header, 9, true, c.align, c.width - 6); x += c.width; }
        y -= 4; line(M, y, W - M, y, 0.5); y -= 12;
      };
      drawHeader();
      for (const row of rows) {
        if (y - 14 < M + 20) { newPage(); drawHeader(); }
        let x = M;
        columns.forEach((c, i) => { text(c.align === 'right' ? x + c.width - 4 : x, y, row[i], 9, false, c.align, c.width - 6); x += c.width; });
        y -= 13;
      }
      y -= 6;
    },
    build() {
      const objs = [];
      const add = (body) => { objs.push(body); return objs.length; };
      const catalog = add('');
      const pagesObj = add('');
      const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
      const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
      const kids = [];
      pages.forEach((p, i) => {
        const all = [...p];
        all.push(`BT /F1 8 Tf ${M} 24 Td ${pdfStr(footer)} Tj ET`);
        all.push(`BT /F1 8 Tf ${(W - M - 60).toFixed(2)} 24 Td ${pdfStr(`Page ${i + 1} of ${pages.length}`)} Tj ET`);
        const content = all.join('\n');
        const c = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
        const pg = add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${c} 0 R >>`);
        kids.push(`${pg} 0 R`);
      });
      objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
      objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
      let out = '%PDF-1.4\n';
      const offsets = [];
      objs.forEach((body, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
      const xref = out.length;
      out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
      out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
      // every character is <= U+00FF after toLatin, so one byte per character
      const bytes = new Uint8Array(out.length);
      for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
      return new Blob([bytes], { type: 'application/pdf' });
    },
  };
  return api;
}
