import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  CARD_W, CARD_H, DEFAULT_DESIGN, sanitizeDesign, diffDesign, applyOverride, membershipNumber, cardStatus, cardValues, filterCards, safeSrc, MIN_QR_MM,
} from '../src/utils/membershipCard.js';
import { DEFAULT_PRINT, gridFor, frontSlots, backSlot, planPages, cropLines } from '../src/utils/membershipCardLayout.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
const labels = { member: 'Member', status_active: 'Active', status_unpaid: 'Unpaid', status_inactive: 'Inactive' };
const m = { id: 'abcdef12-0000-0000-0000-000000000000', full_name: 'اسم', translations: { name_latin: 'Nom' }, status: 'active', seasons: ['2026/2027'], joined: '2026-09-15' };

test('البطاقة ID-1 وكل عناصر التصميم الافتراضي تبقى صالحة بعد التنقية', () => {
  assert.deepEqual([CARD_W, CARD_H], [85.6, 53.98]);
  const d = sanitizeDesign(DEFAULT_DESIGN);
  assert.equal(d.front.elements.length, DEFAULT_DESIGN.front.elements.length);
  assert.equal(d.back.elements.length, DEFAULT_DESIGN.back.elements.length);
});

test('التنقية: لا مخططات خطرة، وQR لا يصغر عن الحد', () => {
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', '//evil.test/a.png', 'http://x/a.png']) assert.equal(safeSrc(bad), '');
  const d = sanitizeDesign({ front: { bg: {}, elements: [{ id: 'q', type: 'qr', x: 80, y: 50, w: 2, h: 2 }] } });
  const q = d.front.elements[0];
  assert.equal(q.w, MIN_QR_MM);
  assert.ok(q.x + q.w <= CARD_W && q.y + q.h <= CARD_H);
});

test('تخصيص العضو: يُخزَّن الفرق فقط، وتعديلات القالب اللاحقة تصل لبقية العناصر', () => {
  const global = sanitizeDesign(DEFAULT_DESIGN);
  assert.equal(diffDesign(global, global), null);
  const custom = structuredClone(global);
  custom.front.elements.find((e) => e.id === 'name').x = 30;
  custom.front.elements = custom.front.elements.filter((e) => e.id !== 'bar');
  const diff = diffDesign(global, custom);
  assert.deepEqual(diff.front.set.map((e) => e.id), ['name']);
  assert.deepEqual(diff.front.removed, ['bar']);
  const newer = structuredClone(global);
  newer.front.elements.find((e) => e.id === 'club').text = 'IAE 2';
  const merged = applyOverride(newer, diff);
  assert.equal(merged.front.elements.find((e) => e.id === 'name').x, 30);
  assert.equal(merged.front.elements.find((e) => e.id === 'club').text, 'IAE 2');
  assert.ok(!merged.front.elements.some((e) => e.id === 'bar'));
});

test('البيانات: الرقم ثابت، والحالة حسب الموسم، والاسم حسب لغة البطاقة', () => {
  assert.equal(membershipNumber(m.id), 'IAE-ABCDEF12');
  assert.equal(cardStatus(m, '2026/2027'), 'active');
  assert.equal(cardStatus(m, '2027/2028'), 'unpaid');
  assert.equal(cardStatus({ ...m, status: 'inactive' }, '2026/2027'), 'inactive');
  assert.equal(cardValues(m, '2026/2027', 'fr', labels).name, 'Nom');
  assert.equal(cardValues(m, '2026/2027', 'ar', labels).name, 'اسم');
  assert.equal(cardValues(m, '2026/2027', 'fr', labels).joined, '15/09/2026');
  assert.equal(filterCards([m], { year: '2025/2026' }, '2026/2027').length, 0);
});

for (const orientation of ['portrait', 'landscape']) {
  for (const flip of ['long', 'short']) {
    test(`تطابق الوجهين فيزيائيًا: ${orientation} / ${flip}`, () => {
      const opts = { ...DEFAULT_PRINT, orientation, flip };
      const { page } = gridFor(opts);
      const verticalAxis = (flip === 'long') === (orientation === 'portrait');
      for (const s of frontSlots(opts)) {
        const b = backSlot(s, opts);
        assert.ok(s.x >= opts.margin - 1e-6 && s.y >= opts.margin - 1e-6 && s.x + CARD_W <= page.w - opts.margin + 1e-6 && s.y + CARD_H <= page.h - opts.margin + 1e-6);
        if (verticalAxis) { near(b.x + CARD_W / 2, page.w - (s.x + CARD_W / 2)); near(b.y, s.y); assert.equal(b.rotate, 0); }
        else { near(b.y + CARD_H / 2, page.h - (s.y + CARD_H / 2)); near(b.x, s.x); assert.equal(b.rotate, 180); }
      }
    });
  }
}

test('الترقيم: وجوه ثم ظهورها المقابلة، مع صفحة أخيرة ناقصة وقوائم كبيرة', () => {
  assert.equal(gridFor(DEFAULT_PRINT).perPage, 10);
  const pages = planPages(23, DEFAULT_PRINT);
  assert.deepEqual(pages.map((p) => [p.side, p.cards.length]), [['front', 10], ['back', 10], ['front', 10], ['back', 10], ['front', 3], ['back', 3]]);
  for (let i = 0; i < pages.length; i += 2) assert.deepEqual(pages[i].cards.map((c) => c.index), pages[i + 1].cards.map((c) => c.index));
  assert.equal(planPages(23, DEFAULT_PRINT, 'front').length, 3);
  assert.equal(planPages(1000, DEFAULT_PRINT).length, 200);
});

test('علامات القص خارج البطاقات', () => {
  const cards = planPages(10, DEFAULT_PRINT)[0].cards;
  const { page } = gridFor(DEFAULT_PRINT);
  for (const [x1, y1, x2, y2] of cropLines(cards, page, 1)) {
    for (const c of cards) for (const [x, y] of [[x1, y1], [x2, y2]]) assert.ok(!(x > c.x && x < c.x + CARD_W && y > c.y && y < c.y + CARD_H));
  }
});

test('0069: جدول مغلق، دوال الإدارة تتحقق من الصلاحية، ولا بيانات خاصة، وبطاقتي بلا معامل', () => {
  const sql = fs.readFileSync(new URL('../supabase/migrations/0069_membership_cards.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '');
  assert.match(sql, /revoke all on table public\.member_card_designs from public, anon, authenticated/);
  for (const f of ['admin_list_membership_cards', 'admin_member_card_tokens', 'admin_save_member_card_design', 'admin_log_card_export']) {
    const body = sql.slice(sql.indexOf(`function public.${f}`)).split('$$')[1];
    assert.match(body, /can_manage_member_system\(\)/, f);
  }
  assert.match(sql, /function public\.get_my_membership_card\(\)/);
  assert.doesNotMatch(sql, /'(email|phone|city|age)'/);
  assert.doesNotMatch(sql, /grant execute[^;]*anon/);
});
