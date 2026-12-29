/**
 * src/utils/membershipCard.js — نموذج بطاقة العضوية (منطق خالص، كل القياسات بالمليمتر).
 * التصميم = {mirrorRtl, front: {bg, elements[]}, back: {...}}. تخصيص العضو يُخزَّن كـ«فرق» عن القالب العام،
 * فتصل تعديلات القالب اللاحقة إلى العناصر التي لم يُغيّرها المسؤول لهذا العضو.
 */
export const CARD_W = 85.6;
export const CARD_H = 53.98;
export const SIDES = ['front', 'back'];
export const MIN_QR_MM = 14;
export const MAX_ELEMENTS = 60;
export const FIELDS = ['name', 'number', 'role', 'track', 'university', 'promotion', 'season', 'status', 'joined'];
export const ICONS = ['chip', 'nodes', 'circuit', 'star', 'bolt'];
export const FONTS = {
  sans: '"IBM Plex Sans Arabic", Inter, "Segoe UI", Tahoma, sans-serif',
  latin: 'Inter, "Segoe UI", "IBM Plex Sans Arabic", sans-serif',
  mono: 'ui-monospace, Consolas, "Courier New", monospace',
};

const NAVY = '#061a3a';
const BLUE = '#1e90ff';
const WHITE = '#ffffff';
const SOFT = '#9fc4f2';

const el = (id, type, x, y, w, h, extra = {}) => ({ id, type, x, y, w, h, ...extra });
const txt = (id, x, y, w, h, size, extra) => el(id, 'text', x, y, w, h, { size, color: WHITE, weight: 400, align: 'left', font: 'sans', ...extra });
const fld = (id, field, x, y, w, h, size, extra) => ({ ...txt(id, x, y, w, h, size, extra), type: 'field', field });

export const DEFAULT_DESIGN = Object.freeze({
  mirrorRtl: true,
  front: {
    bg: { color: NAVY, color2: '#0c3573', image: '' },
    elements: [
      el('circuit', 'icon', 50, -4, 40, 40, { icon: 'circuit', color: BLUE, opacity: 0.28 }),
      el('bar', 'rect', -2, 50.6, 89.6, 5.4, { fill: BLUE }),
      el('logo', 'image', 4, 3.6, 10, 10, { src: '/logo.jpg', fit: 'cover', radius: 5 }),
      txt('club', 16, 4, 40, 5, 4.2, { text: 'IAE Club', weight: 700, font: 'latin' }),
      txt('kind', 16, 9.4, 40, 4, 2.4, { key: 'cardTitle', color: SOFT }),
      fld('status', 'status', 60, 5, 21.6, 5, 2.4, { align: 'center', weight: 700, fill: '#0f4fa8', radius: 2.5 }),
      el('photo', 'photo', 4, 17, 20, 26, { radius: 2, stroke: BLUE, strokeW: 0.5 }),
      fld('name', 'name', 27, 17, 54.6, 10, 4.2, { weight: 700, lines: 2 }),
      fld('role', 'role', 27, 28, 54.6, 4.2, 2.8, { color: '#63b3ff', weight: 600 }),
      fld('track', 'track', 27, 33.6, 54.6, 7, 2.6, { showLabel: true }),
      fld('season', 'season', 27, 42.2, 22, 7, 2.6, { showLabel: true }),
      fld('number', 'number', 52, 42.2, 29.6, 7, 2.6, { showLabel: true, font: 'mono' }),
    ],
  },
  back: {
    bg: { color: '#0c3573', color2: NAVY, image: '' },
    elements: [
      el('nodes', 'icon', -6, 22, 38, 38, { icon: 'nodes', color: BLUE, opacity: 0.3 }),
      el('stripe', 'rect', -2, -2, 89.6, 4, { fill: BLUE }),
      el('chip', 'icon', 5, 7, 9, 9, { icon: 'chip', color: SOFT }),
      txt('club2', 16, 8.6, 34, 6, 4, { text: 'IAE Club', weight: 700, font: 'latin' }),
      txt('notice', 5, 20, 45, 14, 2.3, { key: 'notice', color: SOFT, lines: 5 }),
      fld('joined', 'joined', 5, 39, 24, 7, 2.6, { showLabel: true }),
      el('qr', 'qr', 55, 10, 26, 26),
      txt('scan', 52, 39, 32, 8, 2.3, { key: 'scan', align: 'center', lines: 2 }),
    ],
  },
});

const num = (v, min, max, dflt) => (Number.isFinite(+v) && v !== '' && v !== null ? Math.min(max, Math.max(min, Math.round(+v * 100) / 100)) : dflt);
const color = (v, dflt = '') => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : dflt);
/** رابط صورة آمن: https أو مسار داخل الموقع فقط. */
export const safeSrc = (v) => (typeof v === 'string' && v.length <= 600 && /^(https:\/\/|\/(?!\/))/i.test(v) ? v : '');
const TYPES = ['text', 'field', 'image', 'photo', 'qr', 'rect', 'ellipse', 'icon'];

export function sanitizeElement(raw) {
  if (!raw || typeof raw !== 'object' || !TYPES.includes(raw.type) || typeof raw.id !== 'string') return null;
  const e = {
    id: raw.id.slice(0, 40), type: raw.type,
    x: num(raw.x, -40, CARD_W, 0), y: num(raw.y, -40, CARD_H, 0),
    w: num(raw.w, 1, 120, 10), h: num(raw.h, 0.2, 90, 5),
    opacity: num(raw.opacity, 0.05, 1, 1),
  };
  if (raw.hidden) e.hidden = true;
  if (raw.radius !== undefined) e.radius = num(raw.radius, 0, 40, 0);
  if (color(raw.fill)) e.fill = raw.fill;
  if (color(raw.stroke)) { e.stroke = raw.stroke; e.strokeW = num(raw.strokeW, 0, 3, 0.4); }
  if (e.type === 'text' || e.type === 'field') {
    Object.assign(e, {
      size: num(raw.size, 1.4, 14, 3), color: color(raw.color, WHITE), weight: num(raw.weight, 100, 900, 400),
      align: ['left', 'center', 'right'].includes(raw.align) ? raw.align : 'left',
      font: FONTS[raw.font] ? raw.font : 'sans', lines: Math.round(num(raw.lines, 1, 6, 1)),
    });
    if (e.type === 'field') { e.field = FIELDS.includes(raw.field) ? raw.field : 'name'; if (raw.showLabel) e.showLabel = true; }
    else if (typeof raw.key === 'string' && !raw.text) e.key = raw.key.slice(0, 30);
    else e.text = String(raw.text ?? '').slice(0, 300);
  }
  if (e.type === 'image') { e.src = safeSrc(raw.src); e.fit = raw.fit === 'contain' ? 'contain' : 'cover'; }
  if (e.type === 'icon') { e.icon = ICONS.includes(raw.icon) ? raw.icon : 'star'; e.color = color(raw.color, BLUE); }
  if (e.type === 'qr') { const s = num(Math.min(raw.w, raw.h), MIN_QR_MM, 45, 24); e.w = s; e.h = s; e.x = num(e.x, 0, CARD_W - s, 0); e.y = num(e.y, 0, CARD_H - s, 0); e.opacity = 1; }
  return e;
}

function sanitizeSide(raw, fallback) {
  const s = raw && typeof raw === 'object' ? raw : fallback;
  const seen = new Set();
  const elements = (Array.isArray(s.elements) ? s.elements : fallback.elements)
    .map(sanitizeElement)
    .filter((e) => e && !seen.has(e.id) && seen.add(e.id))
    .slice(0, MAX_ELEMENTS);
  const bg = s.bg || fallback.bg;
  return { bg: { color: color(bg.color, NAVY), color2: color(bg.color2), image: safeSrc(bg.image) }, elements };
}

export function sanitizeDesign(raw) {
  const d = raw && typeof raw === 'object' ? raw : DEFAULT_DESIGN;
  return {
    mirrorRtl: d.mirrorRtl !== false,
    front: sanitizeSide(d.front, DEFAULT_DESIGN.front),
    back: sanitizeSide(d.back, DEFAULT_DESIGN.back),
  };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** فرق تصميم العضو عن القالب العام، أو null إن تطابقا. */
export function diffDesign(global, custom) {
  const g = sanitizeDesign(global);
  const c = sanitizeDesign(custom);
  const out = {};
  for (const side of SIDES) {
    const base = new Map(g[side].elements.map((e) => [e.id, e]));
    const set = c[side].elements.filter((e) => !same(base.get(e.id), e));
    const kept = new Set(c[side].elements.map((e) => e.id));
    const removed = [...base.keys()].filter((id) => !kept.has(id));
    const d = {};
    if (set.length) d.set = set;
    if (removed.length) d.removed = removed;
    if (!same(g[side].bg, c[side].bg)) d.bg = c[side].bg;
    if (Object.keys(d).length) out[side] = d;
  }
  return Object.keys(out).length ? out : null;
}

export function applyOverride(global, override) {
  const g = sanitizeDesign(global);
  if (!override) return g;
  for (const side of SIDES) {
    const d = override[side];
    if (!d) continue;
    const removed = new Set(d.removed || []);
    const set = new Map((d.set || []).map((e) => [e.id, e]));
    const merged = g[side].elements.filter((e) => !removed.has(e.id)).map((e) => {
      const next = set.get(e.id);
      set.delete(e.id);
      return next || e;
    });
    g[side] = { bg: d.bg || g[side].bg, elements: [...merged, ...set.values()] };
  }
  return sanitizeDesign(g);
}

/** رقم عضوية للعرض: ثابت ومشتق من معرّف العضو (لا يوجد في القاعدة عمود ترقيم رسمي). */
export const membershipNumber = (id) => `IAE-${String(id || '').replace(/-/g, '').slice(0, 8).toUpperCase()}`;

/** 'active' = عضو نشط وانخراطه للموسم الحالي مسجَّل (أو لم يُضبط الموسم). */
export function cardStatus(member, season) {
  if (member.status !== 'active') return 'inactive';
  return !season || (member.seasons || []).includes(season) ? 'active' : 'unpaid';
}

const clean = (v) => String(v ?? '').trim();
const localized = (obj, key, lang) => clean(obj?.translations?.[lang]?.[key]) || clean(obj?.[key]);

export function memberName(member, lang) {
  return (lang !== 'ar' && clean(member.translations?.name_latin)) || clean(member.full_name);
}

/** قيم الحقول لعضو بلغة البطاقة. labels: نصوص البطاقة من ملفات اللغة. */
export function cardValues(member, season, lang, labels) {
  const status = cardStatus(member, season);
  return {
    name: memberName(member, lang),
    number: membershipNumber(member.id),
    role: member.board ? localized(member.board, 'position', lang) : labels.member,
    track: localized(member, 'track', lang),
    university: localized(member, 'university', lang),
    promotion: clean(member.promotion),
    season: status === 'active' && season ? season : clean(member.seasons?.[0]),
    status: labels[`status_${status}`],
    joined: clean(member.joined).slice(0, 10).split('-').reverse().join('/'),
  };
}

/** موضع العنصر بعد العكس الأفقي للبطاقة العربية. */
export function placedBox(e, mirrored) {
  if (!mirrored) return e;
  const align = e.align === 'left' ? 'right' : e.align === 'right' ? 'left' : e.align;
  return { ...e, x: Math.round((CARD_W - e.x - e.w) * 100) / 100, align };
}

export const filterCards = (members, { query = '', status = '', role = '', year = '' }, season) => {
  const q = clean(query).toLocaleLowerCase();
  return members.filter((m) => {
    if (q && ![m.full_name, m.translations?.name_latin, membershipNumber(m.id), m.track].some((v) => clean(v).toLocaleLowerCase().includes(q))) return false;
    if (status && cardStatus(m, season) !== status) return false;
    if (role && (m.board?.position || 'member') !== role) return false;
    if (year && !(m.seasons || []).includes(year)) return false;
    return true;
  });
};
