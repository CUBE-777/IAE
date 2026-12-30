/**
 * رسّام البطاقة على canvas: هو نفسه للمعاينة وللـ PDF. المتصفح يتولى تشكيل العربية.
 * رمز QR لا يُرسم هنا ضمن صورة الطباعة (skipQr) بل متجهيًا في PDF ليبقى حادًا.
 */
import { CARD_W, CARD_H, FONTS, placedBox } from './membershipCard.js';
import { qrSvgPath } from './qr.js';

const cache = new Map();
export function loadImage(src) {
  if (!cache.has(src)) {
    cache.set(src, new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timer = setTimeout(() => { cache.delete(src); resolve(null); }, 10000);
      img.onload = () => { clearTimeout(timer); resolve(img); };
      img.onerror = () => { clearTimeout(timer); cache.delete(src); resolve(null); };
      img.src = src;
    }));
  }
  return cache.get(src);
}

const ICON_PATHS = {
  // مسارات على شبكة 24×24 (خطوط)
  chip: 'M7 7h10v10H7z M10 10h4v4h-4z M9 7V3 M15 7V3 M9 21v-4 M15 21v-4 M7 9H3 M7 15H3 M21 9h-4 M21 15h-4',
  nodes: 'M5 5L12 9L19 4 M12 9L8 17L18 18L12 9 M5 5L8 17 M4 5a1 1 0 1 0 2 0a1 1 0 1 0-2 0 M11 9a1 1 0 1 0 2 0a1 1 0 1 0-2 0 M18 4a1 1 0 1 0 2 0a1 1 0 1 0-2 0 M7 17a1 1 0 1 0 2 0a1 1 0 1 0-2 0 M17 18a1 1 0 1 0 2 0a1 1 0 1 0-2 0',
  circuit: 'M2 6h6l3 3h5 M2 12h9l4 4h7 M8 22v-5l3-3 M22 4h-5l-3 3 M16 9a1 1 0 1 0 2 0a1 1 0 1 0-2 0 M12 7a1 1 0 1 0 2 0a1 1 0 1 0-2 0 M7 22.5a1 1 0 1 0 2 0',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
};

const AR = /[\u0590-\u08FF\uFB1D-\uFEFC]/;

function roundRect(ctx, x, y, w, h, r) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

function drawFitted(ctx, img, x, y, w, h, fit) {
  const s = (fit === 'contain' ? Math.min : Math.max)(w / img.width, h / img.height);
  ctx.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s);
}

/** يلفّ الكلمات في maxLines؛ يُصغّر الخط حتى 65% ثم يقصّ بعلامة حذف (الأسماء الطويلة). */
export function fitLines(measure, text, maxWidth, maxLines, size) {
  const words = String(text).split(/\s+/).filter(Boolean);
  let s = size;
  for (;;) {
    const lines = [];
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (!line || measure(test, s) <= maxWidth) line = test;
      else { lines.push(line); line = word; }
    }
    if (line) lines.push(line);
    if (lines.length <= maxLines && lines.every((l) => measure(l, s) <= maxWidth)) return { lines, size: s };
    if (s > size * 0.65) { s *= 0.95; continue; }
    const kept = lines.slice(0, maxLines);
    if (lines.length > maxLines) kept[maxLines - 1] += '…';
    return {
      size: s,
      lines: kept.map((l) => {
        if (measure(l, s) <= maxWidth) return l;
        const chars = Array.from(l.replace(/…$/, ''));
        while (chars.length && measure(`${chars.join('')}…`, s) > maxWidth) chars.pop();
        return `${chars.join('')}…`;
      }),
    };
  }
}

function drawText(ctx, e, k, text, label) {
  if (!text) return;
  const pad = e.fill ? k : 0;
  const x = e.x * k + pad;
  const w = e.w * k - pad * 2;
  const family = FONTS[e.font] || FONTS.sans;
  const setFont = (px, weight) => { ctx.font = `${weight} ${px}px ${family}`; };
  const put = (line, y) => {
    ctx.direction = AR.test(line) ? 'rtl' : 'ltr';
    ctx.textAlign = e.align;
    ctx.fillText(line, e.align === 'center' ? x + w / 2 : e.align === 'right' ? x + w : x, y);
  };
  let y = e.y * k;
  ctx.textBaseline = 'middle';
  if (label) {
    const ls = Math.max(1.6, e.size * 0.72) * k;
    ctx.font = `500 ${ls}px ${FONTS.sans}`; // العنوان بخط عادي حتى لو كانت القيمة monospace
    ctx.fillStyle = e.color;
    ctx.globalAlpha *= 0.65;
    put(label, y + ls * 0.6);
    ctx.globalAlpha /= 0.65;
    y += ls * 1.3;
  }
  const measure = (t, s) => { setFont(s, e.weight); return ctx.measureText(t).width; };
  const fitted = fitLines(measure, text, w, e.lines, e.size * k);
  setFont(fitted.size, e.weight);
  ctx.fillStyle = e.color;
  const lh = fitted.size * 1.25;
  const top = e.fill ? e.y * k + (e.h * k - lh * fitted.lines.length) / 2 : y;
  fitted.lines.forEach((l, i) => put(l, top + lh * (i + 0.5)));
}

function drawQr(ctx, e, k, url) {
  const [x, y, s] = [e.x * k, e.y * k, e.w * k];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, s, s);
  if (!url) return;
  const qr = qrSvgPath(url);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / qr.size, s / qr.size);
  ctx.fillStyle = '#0b1220';
  ctx.fill(new Path2D(qr.d));
  ctx.restore();
}

/** شعار النادي: يحلّ محلّ الصورة الشخصية حين لا توجد (أو حُذفت / تعذّر تحميلها). */
export const PHOTO_FALLBACK_SRC = '/logo.jpg';

function drawPhoto(ctx, e, k, img, logo, name) {
  const [x, y, w, h] = [e.x * k, e.y * k, e.w * k, e.h * k];
  if (img) { drawFitted(ctx, img, x, y, w, h, 'cover'); return; }
  if (logo) {
    // الشعار كاملًا دون قصّ ولا تمديد، على خلفيته البيضاء داخل إطار الصورة نفسه
    const pad = Math.min(w, h) * 0.04;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, w, h);
    drawFitted(ctx, logo, x + pad, y + pad, w - pad * 2, h - pad * 2, 'contain');
    return;
  }
  // احتياط أخير إن تعذّر تحميل الشعار: الأحرف الأولى من الاسم
  ctx.fillStyle = '#d5e6fb';
  ctx.fillRect(x, y, w, h);
  const initials = String(name || 'IAE').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => Array.from(p)[0]).join(AR.test(name) ? '\u200c' : '');
  ctx.fillStyle = '#0c3573';
  ctx.font = `700 ${Math.min(w, h) * 0.34}px ${FONTS.sans}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials.toUpperCase(), x + w / 2, y + h / 2);
}

export async function ensureFonts() {
  try {
    await Promise.all([400, 600, 700].flatMap((w) => [
      document.fonts.load(`${w} 16px "IBM Plex Sans Arabic"`, 'A\u0623'), document.fonts.load(`${w} 16px Inter`, 'A'),
    ]));
  } catch { /* الخط الاحتياطي يكفي */ }
}

/**
 * يرسم وجهًا على canvas بمقياس k (بكسل/مم) مع نزيف bleed مم حول البطاقة.
 * data = { values, labels, photoUrl, url, mirrored }. يُرجع عدد الصور التي تعذّر تحميلها.
 */
export async function drawSide(canvas, side, data, k, { bleed = 0, skipQr = false } = {}) {
  const sources = [side.bg.image, ...side.elements.filter((e) => !e.hidden).map((e) => (e.type === 'photo' ? data.photoUrl : e.type === 'image' ? e.src : ''))].filter(Boolean);
  const images = new Map(await Promise.all(sources.map(async (s) => [s, await loadImage(s)])));

  const needsLogo = !images.get(data.photoUrl) && side.elements.some((e) => e.type === 'photo' && !e.hidden);
  const logo = needsLogo ? await loadImage(PHOTO_FALLBACK_SRC) : null;

  canvas.width = Math.round((CARD_W + 2 * bleed) * k);
  canvas.height = Math.round((CARD_H + 2 * bleed) * k);
  const ctx = canvas.getContext('2d');
  const { width: cw, height: ch } = canvas;
  if (side.bg.color2) {
    const g = ctx.createLinearGradient(0, 0, cw, ch);
    g.addColorStop(0, side.bg.color);
    g.addColorStop(1, side.bg.color2);
    ctx.fillStyle = g;
  } else ctx.fillStyle = side.bg.color;
  ctx.fillRect(0, 0, cw, ch);
  if (images.get(side.bg.image)) drawFitted(ctx, images.get(side.bg.image), 0, 0, cw, ch, 'cover');
  ctx.translate(bleed * k, bleed * k);

  for (const raw of side.elements) {
    if (raw.hidden) continue;
    const e = placedBox(raw, data.mirrored);
    const [x, y, w, h] = [e.x * k, e.y * k, e.w * k, e.h * k];
    const radius = (e.radius || 0) * k;
    ctx.save();
    ctx.globalAlpha = e.opacity;
    const value = e.type === 'field' ? data.values[e.field] : e.type === 'text' ? (e.key ? data.labels[e.key] : e.text) : '';
    if (e.fill && e.type !== 'ellipse' && (e.type !== 'field' || value)) { roundRect(ctx, x, y, w, h, radius); ctx.fillStyle = e.fill; ctx.fill(); }
    if (e.type === 'text' || e.type === 'field') {
      drawText(ctx, e, k, value, e.showLabel ? data.labels[`field_${e.field}`] : '');
    } else if (e.type === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.fillStyle = e.fill || '#1e90ff';
      ctx.fill();
    } else if (e.type === 'image' || e.type === 'photo') {
      ctx.save();
      roundRect(ctx, x, y, w, h, radius);
      ctx.clip();
      if (e.type === 'photo') drawPhoto(ctx, e, k, images.get(data.photoUrl), logo, data.values.name);
      else if (images.get(e.src)) drawFitted(ctx, images.get(e.src), x, y, w, h, e.fit);
      ctx.restore();
    } else if (e.type === 'icon') {
      ctx.translate(x, y);
      ctx.scale(w / 24, h / 24);
      ctx.strokeStyle = e.color;
      ctx.lineWidth = w > 20 * k ? 0.35 : 1.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(new Path2D(ICON_PATHS[e.icon]));
    }
    ctx.restore();
    if (e.stroke && e.strokeW) {
      roundRect(ctx, x, y, w, h, radius);
      ctx.lineWidth = e.strokeW * k;
      ctx.strokeStyle = e.stroke;
      ctx.stroke();
    }
  }
  // QR دائمًا فوق كل شيء حتى لا يحجبه عنصر
  if (!skipQr) for (const e of side.elements) if (e.type === 'qr' && !e.hidden) drawQr(ctx, placedBox(e, data.mirrored), k, data.url);
  return [...images.values()].filter((v) => !v).length;
}
