import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ADMIN_DICT } from '../src/i18n/adminDict.data.js';
import { SERVER_DICT } from '../src/i18n/adminDict.server.js';

/**
 * حارس ترجمة: يمنع إدخال نص عربي جديد ثابت في الكود (خارج t() وtr() وملفات اللغات) دون قصد.
 * ما هو موجود اليوم مسجَّل في tests/fixtures/i18n-arabic-baseline.json (عدد لكل ملف: رسائل console للمطوّر،
 * أوصاف تدقيق تُترجم عبر auditDescription، بيانات نموذجية، إلخ). الجديد يفشل الاختبار؛ الحل الصحيح:
 *   - نص يراه المستخدم  → t('مفتاح') في ar/fr/en.json أو tr('نص') مع إضافة ترجمته إلى adminDict.data.js.
 *   - نص للمطوّر/بيانات → ارفع الرقم في ملف baseline بعد مراجعة ضرورة ذلك:  UPDATE_I18N_BASELINE=1 node --test tests/i18n-hardcoded-arabic.test.js
 */
const root = new URL('../', import.meta.url).pathname;
const AR = /[\u0600-\u06FF]/;
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) { if (e.name !== 'locales') walk(p, out); } else if (/\.(js|jsx)$/.test(e.name) && !/^adminDict\./.test(e.name)) out.push(p);
  }
  return out;
};
function stripComments(s) {
  s = s.replace(/\/\*[\s\S]*?\*\//g, '');
  return s.split('\n').map((line) => {
    let q = null;
    for (let i = 0; i < line.length; i += 1) {
      const c = line[i];
      if (q) { if (c === '\\') { i += 1; continue; } if (c === q) q = null; } else if (c === '\'' || c === '"' || c === '`') q = c;
      else if (c === '/' && line[i + 1] === '/' && (i === 0 || line[i - 1] !== ':')) return line.slice(0, i);
    }
    return line;
  }).join('\n');
}
const dictKeys = new Set([...Object.keys(ADMIN_DICT), ...Object.keys(SERVER_DICT)]);
const arValues = new Set();
(function collect(o) { for (const v of Object.values(o)) { if (v && typeof v === 'object') collect(v); else if (typeof v === 'string') arValues.add(v); } })(JSON.parse(fs.readFileSync(path.join(root, 'src/i18n/locales/ar.json'), 'utf8')));
const STR = /(['"`])((?:(?!\1)[^\\\n]|\\.)*?)\1/g;
const JSXTXT = />([^<>{}\n]*[\u0600-\u06FF][^<>{}\n]*)</g;

function scan() {
  const res = {};
  for (const f of walk('src')) {
    const s = stripComments(fs.readFileSync(path.join(root, f), 'utf8'));
    const found = [];
    for (const m of s.matchAll(STR)) { const t = m[2].replace(/\\'/g, '\''); if (AR.test(t) && !dictKeys.has(t) && !arValues.has(t)) found.push(t); }
    for (const m of s.matchAll(JSXTXT)) { const t = m[1].trim(); if (t && !dictKeys.has(t) && !arValues.has(t)) found.push(t); }
    if (found.length) res[f] = found;
  }
  return res;
}

const BASELINE = path.join(root, 'tests/fixtures/i18n-arabic-baseline.json');
test('لا نص عربي ثابت جديد خارج t()/tr()/القواميس', () => {
  const cur = scan();
  const counts = Object.fromEntries(Object.entries(cur).map(([f, v]) => [f, v.length]));
  if (process.env.UPDATE_I18N_BASELINE) { fs.writeFileSync(BASELINE, `${JSON.stringify(counts, null, 1)}\n`); return; }
  const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
  const bad = [];
  for (const [f, n] of Object.entries(counts)) {
    if (n > (base[f] || 0)) bad.push(`${f}: ${n} نصًا عربيًا غير مترجم (المسموح ${base[f] || 0}) مثل «${cur[f][0].slice(0, 60)}»`);
  }
  assert.deepEqual(bad, [], `نصوص عربية جديدة خارج نظام الترجمة:\n${bad.join('\n')}`);
});

test('الفحص نفسه يعمل: يلتقط نصًا عربيًا غير مترجم ويتجاهل التعليقات والمترجَم', () => {
  const sample = stripComments("const a = 'نص جديد'; // تعليق عربي\n/* كتلة عربية */ const b = tr('الأعضاء');");
  assert.ok(AR.test(sample.match(STR).find((x) => x.includes('نص جديد'))));
  assert.ok(!sample.includes('تعليق'));
  assert.ok(!sample.includes('كتلة'));
});
