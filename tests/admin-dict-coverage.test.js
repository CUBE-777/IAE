import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ADMIN_DICT } from '../src/i18n/adminDict.data.js';
import { SERVER_DICT } from '../src/i18n/adminDict.server.js';
import { translateAuditDescription as audit } from '../src/utils/auditDescription.js';

const root = new URL('../src/', import.meta.url).pathname;
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const AR = /[\u0600-\u06FF]/;

test('كل نص عربي حرفي داخل tr()/trStrong() له ترجمة في قاموس الإدارة', () => {
  const dict = { ...SERVER_DICT, ...ADMIN_DICT };
  const missing = [];
  for (const f of walk(root).filter((x) => /\.jsx?$/.test(x) && !x.includes('/i18n/'))) {
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(/\btr(?:Strong)?\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
      const txt = m[2].replace(/\\'/g, "'").replace(/\\"/g, '"');
      if (AR.test(txt) && !(dict[txt]?.fr && dict[txt]?.en)) missing.push(`${path.relative(root, f)}: ${txt}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('رسائل الخادم الخاصة بالدعوات مترجمة', () => {
  for (const k of ['حدّد تاريخ ووقت الحفل', 'احفظ إعدادات الدعوة أولًا', 'الحد الأقصى 500 دعوة للنشاط', 'قائمة الضيوف غير صالحة (من 1 إلى 200 في المرة الواحدة)']) {
    assert.ok(SERVER_DICT[k]?.fr && SERVER_DICT[k]?.en, k);
  }
});

test('وصف سجل العمليات: عمليات الدعوات والألعاب والميزانية تُترجم', () => {
  for (const d of ['حفظ إعدادات دعوات نشاط', 'إضافة 3 دعوة', 'إلغاء دعوة', 'إعادة تفعيل دعوة', 'حذف دعوة', 'إدارة الألعاب', 'تسوية نقاط ألعاب', 'إضافة فئة ميزانية: نقل']) {
    for (const l of ['fr', 'en']) assert.notEqual(audit(d, l), d, `${d} (${l})`);
  }
  assert.equal(audit('إضافة 3 دعوة', 'en'), 'Added 3 invitation(s)');
  assert.equal(audit('إضافة فئة ميزانية: نقل', 'fr'), 'Ajout d\'une catégorie budgétaire : نقل');
});
