import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { canExportDocument, assertDocumentAccess } from '../src/constants/documents.js';
import { ALL_ROLES, ROLES_BUDGET, ROLES_MEMBERS } from '../src/constants/roles.js';
import { layoutReport, pageSize } from '../src/utils/reportLayout.js';
import { buildMembersModel, buildFinanceModel } from '../src/utils/reportModels.js';
import { gridFor, DEFAULT_PRINT } from '../src/utils/membershipCardLayout.js';

const measure = (text, size) => String(text).length * size * 0.5;
const t = (key, vars) => (vars?.defaultValue ?? key);
const ctx = { t, lang: 'fr', now: new Date('2027-01-01T10:00:00Z') };
const model = (n, dir = 'ltr') => ({
  dir, orgName: 'IAE', title: 'T', generated: 'd', pageLabel: (p, total) => `${p}/${total}`, signatures: ['S'],
  sections: [{ table: { columns: [{ key: 'a', label: 'HEAD', w: 1 }, { key: 'b', label: 'B', w: 2 }], rows: Array.from({ length: n }, (_, i) => ({ a: `row${i}`, b: 'word '.repeat(i % 40) })) } }],
});
const texts = (page) => page.filter((i) => i.t === 'text').map((i) => i.text);

test('الوثائق: المالية للمخولين بالميزانية فقط، والأعضاء لمن يديرهم', () => {
  for (const role of ALL_ROLES) {
    assert.equal(canExportDocument('finance', role), ROLES_BUDGET.includes(role), role);
    assert.equal(canExportDocument('members', role), ROLES_MEMBERS.includes(role), role);
  }
  assert.throws(() => assertDocumentAccess('finance', 'editor'), /documents_forbidden/);
  assert.equal(canExportDocument('unknown', 'developer'), false);
});

test('الوثائق: تعدد الصفحات مع تكرار الرأس، والصفوف داخل الصفحة، ولا صف يضيع أو يتكرر', () => {
  for (const paper of ['a3', 'a4']) {
    const { page, pages } = layoutReport(model(300), { paper }, measure);
    assert.ok(pages.length > 2);
    const all = pages.flatMap(texts);
    for (let i = 0; i < 300; i += 1) assert.equal(all.filter((x) => x === `row${i}`).length, 1, `row${i}`);
    pages.forEach((p, i) => {
      if (texts(p).some((x) => x.startsWith('row'))) assert.ok(texts(p).includes('HEAD'), `page ${i + 1} header`);
      assert.ok(texts(p).includes(`${i + 1}/${pages.length}`));
      for (const it of p.filter((x) => x.t === 'rect')) assert.ok(it.y + it.h <= page.h && it.x >= 0 && it.x + it.w <= page.w + 0.01);
    });
  }
  assert.deepEqual(pageSize(), { w: 297, h: 420 });
});

test('الوثائق: صف أطول من صفحة يُجزَّأ دون حذف نص', () => {
  const m = model(1);
  m.sections[0].table.rows = [{ a: 'x', b: Array.from({ length: 3000 }, (_, i) => `w${i}`).join(' ') }];
  const { pages } = layoutReport(m, { paper: 'a4' }, measure);
  const joined = pages.flatMap(texts).join(' ');
  assert.ok(pages.length > 1 && joined.includes('w0 ') && joined.includes('w2999'));
});

test('الوثائق: RTL يعكس ترتيب الأعمدة ومحاذاة النص', () => {
  const head = (dir) => layoutReport(model(1, dir), {}, measure).pages[0].filter((i) => i.text === 'HEAD' || i.text === 'B');
  const [a, b] = head('rtl');
  assert.ok(a.x > b.x && a.align === 'right');
  const [c, d] = head('ltr');
  assert.ok(c.x < d.x && c.align === 'left');
});

test('الوثائق: لا بريد ولا هاتف افتراضيًا، والمالية تستبعد الملغاة وتخفي الجهة', () => {
  const data = { season: '2026', paidIds: new Set(['1']), members: [{ id: '1', full_name: 'أ', translations: { name_latin: 'Ali' }, status: 'active', email: 'x@y.z', phone: '0600' }] };
  const plain = JSON.stringify(buildMembersModel(data, {}, ctx));
  assert.ok(!plain.includes('x@y.z') && !plain.includes('0600') && plain.includes('Ali'));
  assert.ok(JSON.stringify(buildMembersModel(data, { email: true }, ctx)).includes('x@y.z'));

  const tx = (kind, amount, tx_date, status = 'active') => ({ kind, amount, tx_date, status, counterparty: 'SECRET' });
  const fin = buildFinanceModel({ transactions: [tx('income', '100.10', '2026-01-01'), tx('income', '50.20', '2026-03-01'), tx('expense', '20.10', '2026-03-02'), tx('income', '999', '2026-03-03', 'voided')] }, { from: '2026-02-01' }, ctx);
  assert.deepEqual(fin.stats.map(([, v]) => v.replace(/[\u2066\u2069]/g, '')), ['100.10 MAD', '50.20 MAD', '20.10 MAD', '30.10 MAD', '130.20 MAD']);
  assert.ok(!JSON.stringify(fin).includes('SECRET'));
});

test('الوثائق: البطاقات تبقى A4 افتراضيًا، وA3 اختياري يتسع لأكثر؛ ولا توجد مكتبة PDF جديدة', () => {
  assert.equal(gridFor(DEFAULT_PRINT).perPage, 10);
  assert.ok(gridFor({ ...DEFAULT_PRINT, paper: 'a3' }).perPage > 10);
  assert.ok(!fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8').includes('pdfmake'));
});

test('الوثائق: التاريخ العربي بلا علامات اتجاه مدسوسة (يبقى يوم/شهر/سنة)', () => {
  const m = buildFinanceModel({ transactions: [{ kind: 'income', amount: 1, tx_date: '2026-01-15', status: 'active' }] }, {}, { ...ctx, lang: 'ar' });
  assert.equal(m.sections[1].table.rows[0].date, '\u206615/01/2026\u2069');
});
