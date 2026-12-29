/**
 * شارة أعضاء المكتب: منطق البيانات + رسم الشارة على canvas (نفس الرسم للمعاينة وللـ PDF).
 * canvas بدل html2canvas: تشكيل العربية يتولاه المتصفح، ولا فرق بين الشاشة والطباعة.
 */
import { ADMIN_DICT } from '../i18n/adminDict.data.js';
import { translatePosition } from './personTranslations.js';
import { qrSvgPath } from './qr.js';

export const W = 1024;
export const H = 1536;
export const QR_BOX = { x: 72, y: 1076, side: 220 };
/** A4: أربع شارات 93×139.5mm (نسبة 2:3) في 2×2 */
export const SHEET = { w: 93, h: 139.5, x: 9, y: 6, gap: 6 };
export const sheetSlot = (i) => ({
  page: Math.floor(i / 4),
  x: SHEET.x + (i % 2) * (SHEET.w + SHEET.gap),
  y: SHEET.y + Math.floor((i % 4) / 2) * (SHEET.h + SHEET.gap),
});

export function academicYear(season, now = new Date()) {
  if (season) return String(season).trim();
  const start = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return `${start}/${start + 1}`;
}

/** القيم الافتراضية من سجل board_members، ثم تعديلات المسؤول (الفارغ منها يُحترم). */
export function badgeData(row, lang, season, edits = {}, origin = '') {
  const tr = row.translations || {};
  const year = academicYear(season);
  const name = (lang !== 'ar' && tr.name_latin) || row.full_name || '';
  const position = lang === 'ar' ? row.position : tr[lang]?.position || translatePosition(row.position, lang);
  const pick = (key, fallback) => edits[key] ?? fallback;
  return {
    name: pick(`name_${lang}`, name),
    position: pick(`position_${lang}`, position || ''),
    memberId: pick('memberId', `IAE-${year.slice(0, 4)}-${String(row.id).replace(/-/g, '').slice(0, 4).toUpperCase()}`),
    year: pick('year', year),
    qrUrl: pick('qrUrl', `${origin}/verify-board/${row.id}`),
    photo: row.photo_url || '',
  };
}

const AR = {
  name: 'الاسم الكامل', position: 'المنصب', memberId: 'رقم العضوية', year: 'السنة الجامعية',
  scan: 'امسح الرمز للتحقق', official: 'عضو المكتب', badge: 'شارة العضوية',
};
export const badgeLabel = (key, lang) => (lang === 'ar' ? AR[key] : ADMIN_DICT[AR[key]][lang]);

const images = new Map();
/** يعيد null عند غياب الصورة أو فشلها (يُرسم بديل) */
export function loadImage(src) {
  if (!src) return Promise.resolve(null);
  if (!images.has(src)) {
    images.set(src, new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => { images.delete(src); resolve(null); };
      img.src = src;
    }));
  }
  return images.get(src);
}

export async function loadBadgeAssets(data) {
  if (document.fonts?.load) {
    await Promise.allSettled(['400', '700'].flatMap((w) => [
      document.fonts.load(`${w} 30px Inter`, 'Aé'),
      document.fonts.load(`${w} 30px "IBM Plex Sans Arabic"`, '\u0623\u0628'),
    ]));
  }
  const [seal, faculty, photo] = await Promise.all(['/invite/seal.png', '/invite/faculty.png', data.photo].map(loadImage));
  return { seal, faculty, photo };
}

const FONT = 'Inter, "IBM Plex Sans Arabic", sans-serif';
const CYAN = '#3fc8ff';

/** نص يتقلّص ليلائم العرض، ثم يلتف على سطرين، ثم يُقصّ */
function text(ctx, value, x, y, max, size, { weight = 700, color = '#fff', min = size * 0.65, lines = 1 } = {}) {
  let s = size;
  const set = () => { ctx.font = `${weight} ${s}px ${FONT}`; };
  set();
  while (ctx.measureText(value).width > max && s > min) { s -= 1; set(); }
  ctx.fillStyle = color;
  const out = [''];
  for (const word of String(value).split(/\s+/)) {
    const i = out.length - 1;
    const next = out[i] ? `${out[i]} ${word}` : word;
    if (ctx.measureText(next).width > max && out[i] && out.length < lines) out.push(word);
    else out[i] = next;
  }
  out.forEach((line, i) => {
    let l = line;
    while (l.length > 1 && ctx.measureText(l).width > max) l = `${l.replace(/…$/, '').slice(0, -1)}…`;
    ctx.fillText(l, x, y + i * s * 1.15);
  });
}

function shape(ctx, points, { fill, stroke, width = 3 }) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}
const cut = (x, y, w, h, c) => [[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]];

export function drawBadge(canvas, data, lang, assets) {
  const rtl = lang === 'ar';
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const mx = (x, w = 0) => (rtl ? W - x - w : x); // انعكاس أفقي للتخطيط العربي
  ctx.textBaseline = 'alphabetic';

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#04122e');
  bg.addColorStop(0.55, '#061c45');
  bg.addColorStop(1, '#0a3a8c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // مسارات دائرية على الحواف
  ctx.strokeStyle = 'rgba(63,200,255,.45)';
  ctx.fillStyle = CYAN;
  ctx.lineWidth = 3;
  [[[0, 320], [180, 320], [230, 370], [300, 370]], [[1024, 300], [860, 300], [800, 360], [730, 360]],
    [[1024, 390], [950, 390], [890, 450]], [[0, 1060], [30, 1060], [50, 1040]]].forEach((p) => {
    ctx.beginPath();
    p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    const [x, y] = p[p.length - 1];
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  });
  shape(ctx, cut(22, 22, W - 44, H - 44, 46), { stroke: CYAN, width: 6 });

  // الشعارات: ختم النادي + (الكلية وجامعة ابن زهر)
  ctx.direction = 'ltr';
  if (assets.seal) ctx.drawImage(assets.seal, 70, 70, 190, 190);
  if (assets.faculty) ctx.drawImage(assets.faculty, 318, 91, 636, 636 * (assets.faculty.height / assets.faculty.width));

  ctx.textAlign = 'center';
  ctx.font = `italic 800 170px ${FONT}`;
  ctx.fillStyle = '#fff';
  ctx.fillText('IAE', 512, 438);
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(300, 452);
  ctx.quadraticCurveTo(470, 340, 730, 336);
  ctx.stroke();
  text(ctx, 'CLUB INTELLIGENCE ARTIFICIELLE EMBARQUÉE', 512, 505, 860, 32, { weight: 500 });
  ctx.direction = rtl ? 'rtl' : 'ltr';
  shape(ctx, cut(212, 535, 600, 68, 30), { fill: 'rgba(20,110,220,.35)', stroke: CYAN });
  text(ctx, badgeLabel('badge', lang), 512, 582, 540, 36);

  // الصورة
  const px = mx(70, 390);
  const frame = cut(px, 640, 390, 430, 36);
  shape(ctx, frame, { fill: '#dfe8f5' });
  ctx.save();
  shape(ctx, frame, {});
  ctx.clip();
  if (assets.photo) {
    const k = Math.max(390 / assets.photo.width, 430 / assets.photo.height);
    const w = assets.photo.width * k;
    const h = assets.photo.height * k;
    ctx.drawImage(assets.photo, px + (390 - w) / 2, 640 + (430 - h) * 0.25, w, h);
  } else {
    ctx.fillStyle = '#8ea3c4';
    ctx.beginPath();
    ctx.arc(px + 195, 800, 75, 0, Math.PI * 2);
    ctx.ellipse(px + 195, 1075, 160, 165, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  shape(ctx, frame, { stroke: CYAN, width: 8 });

  // الحقول
  ctx.textAlign = 'start';
  const fx = mx(500);
  [['name', data.name], ['position', data.position], ['memberId', data.memberId], ['year', data.year]].forEach(([key, value], i) => {
    const y = 672 + i * 108;
    ctx.direction = rtl ? 'rtl' : 'ltr';
    text(ctx, badgeLabel(key, lang), fx, y, 450, 27, { weight: 400, color: '#a9dcff' });
    // الرقم والسنة دائمًا من اليسار لليمين
    if (i > 1) { ctx.direction = 'ltr'; ctx.textAlign = rtl ? 'right' : 'left'; }
    text(ctx, value || '—', fx, y + 41, 454, 37, { min: 27, lines: i < 2 ? 2 : 1 });
    ctx.textAlign = 'start';
  });

  // QR
  const { side, y: qy } = QR_BOX;
  const qx = mx(QR_BOX.x, side);
  ctx.fillStyle = '#fff';
  ctx.fillRect(qx - 8, qy - 8, side + 16, side + 16);
  try {
    const qr = qrSvgPath(data.qrUrl);
    ctx.save();
    ctx.translate(qx, qy);
    ctx.scale(side / qr.size, side / qr.size);
    ctx.fillStyle = '#0b1220';
    ctx.fill(new Path2D(qr.d));
    ctx.restore();
  } catch { /* رابط أطول من سعة الرمز: تبقى الخانة فارغة */ }

  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  text(ctx, badgeLabel('scan', lang), mx(430), 1195, 230, 26, { weight: 500, lines: 2, min: 24 });
  shape(ctx, cut(mx(570, 390), 1110, 390, 150, 34), { fill: 'rgba(20,110,220,.35)', stroke: CYAN, width: 4 });
  text(ctx, badgeLabel('official', lang), mx(765), 1180, 350, 42);
  text(ctx, '— IAE Club —', mx(765), 1230, 320, 32, { weight: 400 });

  ctx.direction = 'ltr';
  text(ctx, 'Innover  ·  Collaborer  ·  Avancer', 512, 1388, 850, 34, { weight: 500 });
  ctx.fillStyle = CYAN;
  ctx.fillRect(70, 1418, 884, 3);
  text(ctx, 'UNIVERSITÉ IBN ZOHR – AGADIR', 512, 1466, 850, 30, { weight: 400 });
}
