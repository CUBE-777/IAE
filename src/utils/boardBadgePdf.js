/** تصدير شارات المكتب PDF في المتصفح (jsPDF يُحمَّل عند الضغط فقط). الـ QR يُعاد رسمه متجهيًا لحدّة المسح. */
import { drawBadge, loadBadgeAssets, sheetSlot, SHEET, QR_BOX, W } from './boardBadge.js';
import { qrRects } from './certificateRender.js';

/** @param items [{ data }] @returns {{ pdf, missingPhotos: string[] }} */
export async function buildBadgesPdf(items, lang, { sheet = false, onProgress } = {}) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: sheet ? 'a4' : [SHEET.w, SHEET.h], orientation: 'portrait', compress: true });
  const canvas = document.createElement('canvas');
  const missingPhotos = [];
  let page = 0;
  for (let i = 0; i < items.length; i += 1) {
    const { data } = items[i];
    const slot = sheet ? sheetSlot(i) : { page: i, x: 0, y: 0 };
    if (slot.page > page) { pdf.addPage(); page = slot.page; }
    const assets = await loadBadgeAssets(data);
    if (!assets.seal || !assets.faculty) throw new Error('badge_logo_load_failed');
    if (data.photo && !assets.photo) missingPhotos.push(data.name);
    // الرمز غير الصالح يوقف التصدير بدل طباعة شارة بلا QR
    const k = SHEET.w / W;
    const q = qrRects(data.qrUrl, slot.x + (lang === 'ar' ? W - QR_BOX.x - QR_BOX.side : QR_BOX.x) * k, slot.y + QR_BOX.y * k, QR_BOX.side * k, QR_BOX.side * k);
    drawBadge(canvas, data, lang, assets);
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.94), 'JPEG', slot.x, slot.y, SHEET.w, SHEET.h);
    pdf.setFillColor(255, 255, 255);
    pdf.rect(q.ox, q.oy, q.side, q.side, 'F');
    pdf.setFillColor(11, 18, 32);
    for (const r of q.rects) pdf.rect(r.x, r.y, r.w, r.h + 0.01, 'F');
    onProgress?.(i + 1);
  }
  return { pdf, missingPhotos };
}
