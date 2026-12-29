import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { variableParts, prefersOneLine, fontFamilyFor, presetDesign, FONTS, interpolate } from '../src/pages/admin/certificateDesign.js';

// ملاءمة الاسم الفعلية (القياس في المتصفح) لا تُختبر بـ Node: جُرّبت في Chromium على أسماء قصيرة/طويلة/طويلة جدًا بالعربية والفرنسية والإنجليزية
// وعلى القوالب الخمسة (academic/modern/premium/technology/PASS). هنا اختبارات المنطق الخالص والبنية.
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('variableParts: يطابق interpolate في النتيجة النصية ويعزل القيم', () => {
  const vars = { recipient_name: 'Sara', activity_date: '14 mars 2026', empty: '' };
  const text = 'Pour {{recipient_name}} le {{activity_date}} {{unknown}} {{empty}}fin';
  const parts = variableParts(text, vars);
  assert.equal(parts.map((p) => p.value).join(''), interpolate(text, vars));
  assert.deepEqual(parts.filter((p) => p.isVar).map((p) => p.value), ['Sara', '14 mars 2026']);
  assert.ok(parts.some((p) => !p.isVar && p.value === '{{unknown}}'), 'المتغيّر المجهول يبقى كما هو');
  assert.deepEqual(variableParts('', {}), []);
  assert.deepEqual(variableParts(undefined, {}), []);
});
test('الاسم فقط يفضّل سطرًا واحدًا', () => {
  assert.equal(prefersOneLine('{{recipient_name}}'), true);
  assert.equal(prefersOneLine('Pour {{recipient_name}}'), true);
  assert.equal(prefersOneLine('{{campaign_title}}'), false);
  assert.equal(prefersOneLine(''), false);
});
test('الخطوط: العربية تبدأ بخط الموقع المحمَّل؛ الفرنسية والإنجليزية بلا تغيير؛ مفتاح مجهول آمن', () => {
  assert.equal(fontFamilyFor('serif', 'ar'), FONTS.arabic);
  assert.equal(fontFamilyFor('sans', 'ar'), FONTS.arabic);
  assert.equal(fontFamilyFor('mono', 'ar'), FONTS.mono);
  for (const l of ['fr', 'en']) for (const k of Object.keys(FONTS)) assert.equal(fontFamilyFor(k, l), FONTS[k]);
  assert.equal(fontFamilyFor('__proto__', 'fr'), FONTS.sans);
  assert.equal(fontFamilyFor(undefined, 'ar'), FONTS.arabic);
  assert.match(FONTS.arabic, /^'IBM Plex Sans Arabic'/);
});
test('القوالب الابتدائية: صياغة عربية محايدة للجنس، وإطارا premium بلا تعبئة فاتحة', () => {
  for (const style of ['academic', 'modern', 'premium', 'technology']) {
    const d = presetDesign(style);
    const body = d.elements.find((e) => e.type === 'text' && /activity_title/.test(e.text.ar));
    assert.ok(body, style);
    assert.doesNotMatch(body.text.ar, /لمشاركته|لمشاركتها/);
    assert.match(body.text.ar, /^تقديرًا للمشاركة في «\{\{activity_title\}\}» بتاريخ \{\{activity_date\}\}\.$/);
    assert.equal(d.elements.filter((e) => e.type === 'text' && /recipient_name/.test(e.text.fr)).length, 1);
  }
  const premium = presetDesign('premium');
  const frames = premium.elements.filter((e) => e.type === 'shape' && e.shape === 'rect');
  assert.equal(frames.length, 2);
  for (const f of frames) assert.equal(f.fill, 'transparent');
});
test('CertificatePage: نص يتكيّف مع مربعه، قيم معزولة بـ <bdi>، لا مائل للعربية، وكل نص في عنصر واحد داخل الحاوية', () => {
  const s = read('src/components/certificates/CertificatePage.jsx');
  assert.match(s, /function FitText\(/);
  assert.match(s, /<bdi key=\{i\}>\{part\.value\}<\/bdi>/);
  assert.match(s, /el\.italic && lang !== 'ar'/);
  assert.match(s, /<span style=\{\{ display: 'block' \}\}>\{children\}<\/span>/); // .cd-text فلكس عمودي: بدون لفّ تتراصّ الأجزاء رأسيًا
  assert.match(s, /fontFamily: fontFamilyFor\(el\.font, lang\)/);
  assert.match(s, /document\.fonts\?\.ready/); // إعادة القياس بعد تحميل الخطوط (PDF ينتظرها أيضًا)
  assert.doesNotMatch(s, /\binterpolate\b/);
  // لا يُصغَّر شيء إن اتّسع: الفحص يخرج مبكرًا
  assert.match(s, /if \(!over\(1\.2\) && !wraps\) return;/);
});
test('لا تغيير في بيانات الشهادة ولا في قوالب القاعدة (تعديلات عرض فقط)', () => {
  assert.doesNotMatch(read('src/utils/certificateRender.js'), /FitText|bdi/);
  const mig = fs.readdirSync(new URL('../supabase/migrations/', import.meta.url)).filter((f) => /^\d{4}_/.test(f) && f < '0069').sort(); // 0069+ لا تخص الشهادات
  assert.equal(mig[mig.length - 1], '0068_certificate_latin_names.sql');
});
