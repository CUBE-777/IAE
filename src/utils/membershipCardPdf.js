/**
 * PDF الطباعة (A4) بـ jsPDF (اعتمادية موجودة، تُحمَّل عند الطلب).
 * كل بطاقة صورة بأبعادها الفيزيائية الدقيقة + رمز QR متجهي فوقها.
 */
import { CARD_W, CARD_H, placedBox } from './membershipCard.js';
import { planPages, cropLines, gridFor, frontSlots, backSlot } from './membershipCardLayout.js';
import { qrSvgPath } from './qr.js';

/** مستطيلات وحدات QR (مم) داخل بطاقة موضوعة في (cx,cy)، مع تدوير 180° عند اللزوم. */
export function qrRectsMm(url, box, card) {
  const qr = qrSvgPath(url);
  const u = box.w / qr.size;
  const rects = [...qr.d.matchAll(/M(\d+) (\d+)h(\d+)v1/g)].map((m) => ({ x: box.x + +m[1] * u, y: box.y + +m[2] * u, w: +m[3] * u, h: u }));
  const place = (r) => (card.rotate === 180
    ? { ...r, x: card.x + CARD_W - r.x - r.w, y: card.y + CARD_H - r.y - r.h }
    : { ...r, x: card.x + r.x, y: card.y + r.y });
  return { background: place({ x: box.x, y: box.y, w: box.w, h: box.w }), modules: rects.map(place) };
}

/**
 * @param jsPDF المنشئ
 * @param cards [{ key, design, url, data }] — data لـ drawSide
 * @param renderImage async (card, side, rotate) => { data, format, alias }  (صورة تشمل النزيف)
 */
export async function buildCardsPdf({ jsPDF, cards, options, sides = 'both', renderImage, onProgress }) {
  const pages = planPages(cards.length, options, sides);
  const { page } = gridFor(options);
  const orientation = options.orientation === 'landscape' ? 'l' : 'p';
  const format = options.paper === 'a3' ? 'a3' : 'a4';
  const pdf = new jsPDF({ unit: 'mm', format, orientation, compress: true });
  const bleed = Math.min(+options.bleed || 0, (+options.gap || 0) / 2);
  const total = pages.reduce((n, p) => n + p.cards.length, 0);
  let done = 0;

  for (let p = 0; p < pages.length; p += 1) {
    if (p) pdf.addPage(format, orientation);
    const { side, cards: placed } = pages[p];
    for (const slot of placed) {
      const card = cards[slot.index];
      const img = await renderImage(card, side, slot.rotate, bleed);
      pdf.addImage(img.data, img.format, slot.x - bleed, slot.y - bleed, CARD_W + 2 * bleed, CARD_H + 2 * bleed, img.alias, 'FAST');
      for (const e of card.design[side].elements) {
        if (e.type !== 'qr' || e.hidden) continue;
        const { background, modules } = qrRectsMm(card.url, placedBox(e, card.data.mirrored), slot);
        pdf.setFillColor(255, 255, 255);
        pdf.rect(background.x, background.y, background.w, background.h, 'F');
        pdf.setFillColor(11, 18, 32);
        for (const r of modules) pdf.rect(r.x, r.y, r.w, r.h, 'F');
      }
      done += 1;
      onProgress?.(done, total);
    }
    if (options.cropMarks) {
      pdf.setDrawColor(0, 0, 0);
      pdf.setLineWidth(0.15);
      for (const line of cropLines(placed, page, bleed)) pdf.line(...line);
    }
  }
  return pdf;
}

/** صفحة اختبار محاذاة (وجهان): إطارات مرقّمة + علامات تصالب + مسطرة 100مم. النص لاتيني (خطوط PDF القياسية). */
export function buildAlignmentTest(jsPDF, options) {
  const orientation = options.orientation === 'landscape' ? 'l' : 'p';
  const format = options.paper === 'a3' ? 'a3' : 'a4';
  const pdf = new jsPDF({ unit: 'mm', format, orientation });
  const slots = frontSlots(options);
  const draw = (label, boxes) => {
    pdf.setLineWidth(0.2);
    pdf.setFontSize(9);
    boxes.forEach((b, i) => {
      pdf.rect(b.x, b.y, CARD_W, CARD_H);
      const [cx, cy] = [b.x + CARD_W / 2, b.y + CARD_H / 2];
      pdf.line(cx - 8, cy, cx + 8, cy);
      pdf.line(cx, cy - 8, cx, cy + 8);
      pdf.circle(cx, cy, 4);
      const rot = b.rotate === 180;
      pdf.text(`${label} ${i + 1} - TOP`, rot ? cx + 12 : cx - 12, rot ? b.y + CARD_H - 6 : b.y + 6, rot ? { angle: 180 } : undefined);
    });
    pdf.line(20, 4, 120, 4);
    for (let x = 20; x <= 120; x += 10) pdf.line(x, 3, x, 5);
    pdf.text('100 mm - print at 100% / actual size', 124, 5);
  };
  draw('FRONT', slots);
  pdf.addPage(format, orientation);
  draw('BACK', slots.map((s) => backSlot(s, options)));
  return pdf;
}
