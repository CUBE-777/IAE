/**
 * src/utils/reportRender.js
 * رسم صفحات reportLayout على canvas (المتصفح يتولى تشكيل العربية، كما في بقية ملفات PDF في المشروع)
 * ثم جمعها في PDF متعدد الصفحات بـ jsPDF الموجودة (تُحمَّل عند الضغط فقط).
 */
import { layoutReport } from './reportLayout.js';

const FONT = '"IBM Plex Sans Arabic", Inter, "Segoe UI", Tahoma, Arial, sans-serif';
export const DPI = 160;

const loadImage = (src) => new Promise((resolve) => {
  const img = new Image();
  const timer = setTimeout(() => resolve(null), 8000);
  img.onload = () => { clearTimeout(timer); resolve(img); };
  img.onerror = () => { clearTimeout(timer); resolve(null); };
  img.src = src;
});

export function makeMeasure(ctx) {
  return (text, size, weight) => {
    ctx.font = `${weight} ${size * 10}px ${FONT}`; // قياس بعشرة بكسلات لكل مم
    return ctx.measureText(text).width / 10;
  };
}

export function drawPage(ctx, items, page, { k, dir, logo }) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, page.w * k, page.h * k);
  ctx.direction = dir;
  ctx.textBaseline = 'top';
  for (const it of items) {
    if (it.t === 'rect') {
      if (it.fill) { ctx.fillStyle = it.fill; ctx.fillRect(it.x * k, it.y * k, it.w * k, it.h * k); }
      if (it.stroke) { ctx.strokeStyle = it.stroke; ctx.lineWidth = 0.2 * k; ctx.strokeRect(it.x * k, it.y * k, it.w * k, it.h * k); }
    } else if (it.t === 'logo') {
      if (logo) ctx.drawImage(logo, it.x * k, it.y * k, it.w * k, it.h * k);
    } else {
      ctx.font = `${it.weight} ${it.size * k}px ${FONT}`;
      ctx.fillStyle = it.color;
      ctx.textAlign = it.align;
      ctx.fillText(it.text, it.x * k, it.y * k, it.maxW * k); // maxWidth: لا يتجاوز نص طويل خليته
    }
  }
}

/** يولّد الوثيقة وينزّلها. يُرجع عدد الصفحات. */
export async function downloadReportPdf(model, { paper = 'a3', orientation = 'portrait', onProgress } = {}) {
  const [{ jsPDF }, logo] = await Promise.all([import('jspdf'), loadImage('/logo.jpg')]);
  try {
    await Promise.all([400, 700].map((w) => document.fonts.load(`${w} 16px "IBM Plex Sans Arabic"`, 'A\u0623')));
  } catch { /* الخط الاحتياطي يكفي */ }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const { page, pages } = layoutReport(model, { paper, orientation }, makeMeasure(ctx));
  const k = DPI / 25.4;
  canvas.width = Math.round(page.w * k);
  canvas.height = Math.round(page.h * k);

  const pdf = new jsPDF({ unit: 'mm', format: paper, orientation, compress: true });
  for (let i = 0; i < pages.length; i += 1) {
    if (i) pdf.addPage(paper, orientation);
    drawPage(ctx, pages[i], page, { k, dir: model.dir, logo });
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, page.w, page.h, `p${i}`, 'FAST');
    onProgress?.(i + 1, pages.length);
    await new Promise((r) => setTimeout(r, 0));
  }
  pdf.setProperties({ title: model.title });
  pdf.save(model.fileName);
  return pages.length;
}
