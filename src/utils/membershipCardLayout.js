/**
 * تنسيق الطباعة على A4 (الافتراضي) أو A3 (مم). الشبكة متمركزة، ومواضع الظهر تُشتق بعكس مواضع الوجه نفسه
 * (لا بإعادة الحساب) فيتطابق الوجهان فيزيائيًا في الطباعة على الوجهين.
 */
import { CARD_W, CARD_H } from './membershipCard.js';

export const A4 = Object.freeze({ portrait: { w: 210, h: 297 }, landscape: { w: 297, h: 210 } });

export const A3 = Object.freeze({ portrait: { w: 297, h: 420 }, landscape: { w: 420, h: 297 } });

export const DEFAULT_PRINT = Object.freeze({
  paper: 'a4', orientation: 'portrait', margin: 8, gap: 2, flip: 'long', offsetX: 0, offsetY: 0, cropMarks: true, bleed: 1, dpi: 450,
});

export function gridFor({ paper = 'a4', orientation = 'portrait', margin = 8, gap = 2 } = {}) {
  const sizes = paper === 'a3' ? A3 : A4;
  const page = sizes[orientation] || sizes.portrait;
  const fit = (space, size) => Math.max(0, Math.floor((space - 2 * margin + gap + 1e-6) / (size + gap)));
  const cols = fit(page.w, CARD_W);
  const rows = fit(page.h, CARD_H);
  return { page, cols, rows, perPage: cols * rows };
}

export function frontSlots(opts) {
  const { page, cols, rows } = gridFor(opts);
  const gap = opts.gap ?? 2;
  const x0 = (page.w - (cols * CARD_W + (cols - 1) * gap)) / 2;
  const y0 = (page.h - (rows * CARD_H + (rows - 1) * gap)) / 2;
  const slots = [];
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) slots.push({ x: x0 + c * (CARD_W + gap), y: y0 + r * (CARD_H + gap), rotate: 0 });
  return slots;
}

/**
 * موضع ظهر البطاقة. «الحافة الطويلة/القصيرة» تخص الورقة: في A4 العمودي القلب على الطويلة محوره رأسي،
 * وفي الأفقي محوره أفقي. القلب حول محور أفقي يتطلب تدوير الظهر 180°.
 */
export function backSlot(slot, opts) {
  const { page } = gridFor(opts);
  const portrait = (opts.orientation || 'portrait') === 'portrait';
  const verticalAxis = (opts.flip || 'long') === 'long' ? portrait : !portrait;
  const base = verticalAxis
    ? { x: page.w - slot.x - CARD_W, y: slot.y, rotate: 0 }
    : { x: slot.x, y: page.h - slot.y - CARD_H, rotate: 180 };
  return { ...base, x: base.x + (+opts.offsetX || 0), y: base.y + (+opts.offsetY || 0) };
}

/** صفحات PDF بالترتيب: وجوه الدفعة ثم ظهورها المقابلة، وهكذا. sides: 'both' | 'front' | 'back'. */
export function planPages(count, opts, sides = 'both') {
  const slots = frontSlots(opts);
  if (!slots.length) throw new Error('layout_too_small');
  const pages = [];
  for (let start = 0; start < count; start += slots.length) {
    const batch = slots.slice(0, Math.min(slots.length, count - start));
    if (sides !== 'back') pages.push({ side: 'front', cards: batch.map((s, i) => ({ index: start + i, ...s })) });
    if (sides !== 'front') pages.push({ side: 'back', cards: batch.map((s, i) => ({ index: start + i, ...backSlot(s, opts) })) });
  }
  return pages;
}

/** خطوط علامات القص: في الهوامش خارج الشبكة فقط. تُرجع [x1,y1,x2,y2][]. */
export function cropLines(cards, page, bleed = 0) {
  if (!cards.length) return [];
  const xs = [...new Set(cards.flatMap((c) => [c.x, c.x + CARD_W]))];
  const ys = [...new Set(cards.flatMap((c) => [c.y, c.y + CARD_H]))];
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const off = bleed + 0.5;
  const len = 4;
  const lines = [];
  for (const x of xs) {
    if (minY - off > 0) lines.push([x, Math.max(0, minY - off - len), x, minY - off]);
    if (maxY + off < page.h) lines.push([x, maxY + off, x, Math.min(page.h, maxY + off + len)]);
  }
  for (const y of ys) {
    if (minX - off > 0) lines.push([Math.max(0, minX - off - len), y, minX - off, y]);
    if (maxX + off < page.w) lines.push([maxX + off, y, Math.min(page.w, maxX + off + len), y]);
  }
  return lines;
}
