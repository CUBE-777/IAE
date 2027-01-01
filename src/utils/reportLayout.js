/**
 * src/utils/reportLayout.js
 * تخطيط الوثائق الإدارية (بالمليمتر): منطق خالص بلا DOM يُختبر في Node.
 * المدخل نموذج وثيقة، والمخرج صفحات من عناصر رسم (text / rect / line / logo).
 * الصف لا يُقسَّم بين صفحتين، ورأس الجدول يتكرر، والاتجاه RTL يُطبَّق هنا بعكس الإحداثيات.
 */
export const PAPER = Object.freeze({ a3: { w: 297, h: 420 }, a4: { w: 210, h: 297 } });

export function pageSize(paper = 'a3', orientation = 'portrait') {
  const p = PAPER[paper] || PAPER.a3;
  return orientation === 'landscape' ? { w: p.h, h: p.w } : { w: p.w, h: p.h };
}

const NAVY = '#07254f';
const BLUE = '#0a66c8';
const INK = '#12233f';
const MUTED = '#52627f';
const LINE = '#c4d0e4';
const ZEBRA = '#f4f7fc';
const HEAD_FILL = '#e4edfa';

const MARGIN = 12;
const FOOTER = 12;
const CELL_PAD = 1.8;
const BODY = 3.4; // حجم خط الجدول (مم) ≈ 9.6pt
const LH = 1.45;

/** يلفّ النص على عرض معيّن؛ الكلمة الأطول من العمود (بريد مثلًا) تُكسر حرفيًا. */
export function wrapText(text, maxWidth, measure, size, weight = 400) {
  const out = [];
  for (const para of String(text ?? '').split('\n')) {
    let line = '';
    for (let word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (measure(test, size, weight) <= maxWidth) { line = test; continue; }
      if (line) { out.push(line); line = ''; }
      while (word.length > 1 && measure(word, size, weight) > maxWidth) {
        let n = word.length - 1;
        while (n > 1 && measure(word.slice(0, n), size, weight) > maxWidth) n -= 1;
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}

/**
 * @param model { dir, orgName, title, subtitle?, meta?, stats?, sections[], signatures?, footerNote?, pageLabel(p, n), generated }
 * @param measure (text, sizeMm, weight) => widthMm
 */
export function layoutReport(model, { paper = 'a3', orientation = 'portrait' } = {}, measure) {
  const page = pageSize(paper, orientation);
  const rtl = model.dir === 'rtl';
  const width = page.w - 2 * MARGIN;
  const bottom = page.h - MARGIN - FOOTER;
  const pages = [];
  let items;
  let y;

  // x منطقي يبدأ من حافة البداية (يمين في العربية)
  const px = (x, w = 0) => (rtl ? page.w - x - w : x);
  const rect = (x, ry, w, h, fill, stroke) => items.push({ t: 'rect', x: px(x, w), y: ry, w, h, fill, stroke });
  const text = (value, x, w, ty, { size = BODY, weight = 400, color = INK, align = 'start' } = {}) => {
    let a = 'center';
    let ax = px(x, w) + w / 2;
    if (align !== 'center') {
      const right = (align === 'start') === rtl;
      a = right ? 'right' : 'left';
      ax = right ? px(x, w) + w : px(x, w);
    }
    items.push({ t: 'text', text: String(value), x: ax, y: ty, size, weight, color, align: a, maxW: w });
  };
  const lines = (list, x, w, top, style = {}) => {
    const size = style.size || BODY;
    list.forEach((l, i) => text(l, x, w, top + i * size * LH, style));
    return list.length * size * LH;
  };

  const newPage = () => {
    items = [];
    pages.push(items);
    const first = pages.length === 1;
    const logo = first ? 18 : 9;
    items.push({ t: 'logo', x: px(MARGIN, logo), y: MARGIN, w: logo, h: logo });
    const tx = MARGIN + logo + 4;
    const tw = width - logo - 4;
    if (first) {
      text(model.orgName, tx, tw, MARGIN + 1, { size: 3.6, weight: 700, color: BLUE });
      let h = 7 + lines(wrapText(model.title, tw, measure, 7, 700), tx, tw, MARGIN + 7, { size: 7, weight: 700, color: NAVY });
      if (model.subtitle) h += lines(wrapText(model.subtitle, tw, measure, 3.6), tx, tw, MARGIN + h, { size: 3.6, color: MUTED });
      y = MARGIN + Math.max(logo, h) + 3;
    } else {
      lines(wrapText(`${model.orgName} — ${model.title}`, tw, measure, 3.4, 700).slice(0, 1), tx, tw, MARGIN + 2.5, { size: 3.4, weight: 700, color: NAVY });
      y = MARGIN + logo + 2;
    }
    rect(MARGIN, y, width, 0.8, BLUE);
    y += 5;
  };

  const ensure = (h) => { if (y + h > bottom) newPage(); };
  newPage();

  for (const [label, value] of model.meta || []) {
    const wrapped = wrapText(`${label}: ${value}`, width, measure, 3.6);
    ensure(wrapped.length * 3.6 * LH);
    y += lines(wrapped, MARGIN, width, y, { size: 3.6 });
  }
  if (model.meta?.length) y += 3;

  if (model.stats?.length) {
    const perRow = Math.min(model.stats.length, page.w > 250 ? 4 : 3);
    const gap = 3;
    const w = (width - gap * (perRow - 1)) / perRow;
    for (let i = 0; i < model.stats.length; i += perRow) {
      ensure(17);
      model.stats.slice(i, i + perRow).forEach(([label, value], j) => {
        const x = MARGIN + j * (w + gap);
        rect(x, y, w, 15, ZEBRA, LINE);
        text(label, x + 2, w - 4, y + 2.2, { size: 3, color: MUTED, align: 'center' });
        text(value, x + 2, w - 4, y + 7.5, { size: 4.8, weight: 700, color: NAVY, align: 'center' });
      });
      y += 18;
    }
    y += 2;
  }

  const drawHeading = (heading) => {
    text(heading, MARGIN, width, y, { size: 4.4, weight: 700, color: NAVY });
    y += 8;
  };

  for (const section of model.sections || []) {
    if (section.paragraphs) {
      if (section.heading) { ensure(8 + BODY * LH * 2); drawHeading(section.heading); }
      for (const p of section.paragraphs) {
        for (const l of wrapText(p, width, measure, 3.6)) {
          ensure(3.6 * LH);
          text(l, MARGIN, width, y, { size: 3.6 });
          y += 3.6 * LH;
        }
        y += 2;
      }
      y += 3;
      continue;
    }

    const { columns, rows, rowMinH = 7, emptyText } = section.table;
    const total = columns.reduce((s, c) => s + c.w, 0);
    let x = MARGIN;
    const cols = columns.map((c) => {
      const w = (c.w / total) * width;
      const col = { ...c, x, width: w };
      x += w;
      return col;
    });
    const head = cols.map((c) => wrapText(c.label, c.width - 2 * CELL_PAD, measure, BODY, 700));
    const headH = Math.max(...head.map((h) => h.length)) * BODY * LH + 2 * CELL_PAD;
    const drawHead = () => {
      rect(MARGIN, y, width, headH, HEAD_FILL, LINE);
      cols.forEach((c, i) => {
        rect(c.x, y, c.width, headH, null, LINE);
        lines(head[i], c.x + CELL_PAD, c.width - 2 * CELL_PAD, y + CELL_PAD, { weight: 700, color: NAVY, align: c.align });
      });
      y += headH;
    };

    // صف أطول من صفحة كاملة (حالة استثنائية): يُجزَّأ دون حذف أي نص
    const headingH = section.heading ? 8 : 0;
    const maxLines = Math.max(1, Math.floor((bottom - MARGIN - 24 - headH - headingH - 2 * CELL_PAD) / (BODY * LH)));
    const prepared = [];
    for (const row of rows.length ? rows : [null]) {
      const cells = row
        ? cols.map((c) => wrapText(row[c.key] ?? '', c.width - 2 * CELL_PAD, measure, BODY))
        : [wrapText(emptyText || '—', width - 2 * CELL_PAD, measure, BODY)];
      const n = Math.max(...cells.map((c) => c.length));
      for (let from = 0; from < n; from += maxLines) {
        const part = cells.map((c) => c.slice(from, from + maxLines));
        const h = Math.max(rowMinH, Math.max(...part.map((c) => c.length)) * BODY * LH + 2 * CELL_PAD);
        prepared.push({ cells: part, h, empty: !row });
      }
    }

    ensure(headingH + headH + prepared[0].h); // العنوان ورأس الجدول لا يبقيان يتيمين
    if (section.heading) drawHeading(section.heading);
    drawHead();
    prepared.forEach((row, index) => {
      if (y + row.h > bottom) { newPage(); drawHead(); }
      if (index % 2) rect(MARGIN, y, width, row.h, ZEBRA);
      if (row.empty) {
        rect(MARGIN, y, width, row.h, null, LINE);
        lines(row.cells[0], MARGIN + CELL_PAD, width - 2 * CELL_PAD, y + CELL_PAD, { color: MUTED, align: 'center' });
      } else {
        cols.forEach((c, i) => {
          rect(c.x, y, c.width, row.h, null, LINE);
          lines(row.cells[i], c.x + CELL_PAD, c.width - 2 * CELL_PAD, y + CELL_PAD, { align: c.align });
        });
      }
      y += row.h;
    });
    y += 6;
  }

  if (model.signatures?.length) {
    ensure(38);
    y += 3;
    const gap = 8;
    const w = (width - gap * (model.signatures.length - 1)) / model.signatures.length;
    model.signatures.forEach((label, i) => {
      const sx = MARGIN + i * (w + gap);
      rect(sx, y, w, 32, null, LINE);
      text(label, sx + 2, w - 4, y + 2.5, { weight: 700, color: NAVY, align: 'center' });
    });
    y += 32;
  }

  pages.forEach((list, i) => {
    items = list;
    const fy = page.h - MARGIN - 5;
    rect(MARGIN, fy - 3, width, 0.3, LINE);
    text(model.generated, MARGIN, width * 0.4, fy, { size: 3, color: MUTED });
    if (model.footerNote) text(model.footerNote, MARGIN + width * 0.4, width * 0.35, fy, { size: 3, color: MUTED, align: 'center' });
    text(model.pageLabel(i + 1, pages.length), MARGIN + width * 0.75, width * 0.25, fy, { size: 3, color: MUTED, align: 'end' });
  });

  return { page, pages };
}
