import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AUDIT_ACTIONS, auditActionLabel } from '../src/utils/auditActions.js';
import { translateAuditDescription } from '../src/utils/auditDescription.js';

const root = new URL('../', import.meta.url).pathname;
const walk = (dir, exts, out = []) => {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) walk(p, exts, out);
    else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
};
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const sqlFiles = walk('supabase/migrations', ['.sql']);
const stripSql = (s) => s.replace(/--[^\n]*/g, '');

test('كل رمز عملية ADMIN_/MEMBER_ في الكود وSQL له تسمية بالعربية والفرنسية والإنجليزية', () => {
  const codes = new Set();
  for (const f of [...sqlFiles, ...walk('src', ['.js', '.jsx']), ...walk('supabase/functions', ['.ts'])]) {
    if (f.endsWith('auditActions.js')) continue;
    for (const m of read(f).matchAll(/'((?:ADMIN|MEMBER)_[A-Z_]+)'/g)) codes.add(m[1]);
  }
  assert.ok(codes.size > 50, `وُجد ${codes.size} رمزًا فقط — تغيّر نمط الفحص؟`);
  for (const c of codes) {
    const e = AUDIT_ACTIONS[c];
    assert.ok(e, `رمز بلا تسمية: ${c}`);
    for (const l of ['ar', 'fr', 'en']) assert.ok(e[l] && e[l].length > 3, `${c}.${l}`);
  }
});

test('رموز عمليات الشهادات المُسجَّلة من SQL لها تسمية', () => {
  const codes = new Set();
  for (const f of sqlFiles.filter((x) => /00(6[4-8])_/.test(x))) {
    const s = stripSql(read(f));
    for (const m of s.matchAll(/certificate_audit\(\s*(?:case when [^']*)?'([a-z_]+)'(?:\s*else\s*'([a-z_]+)')?/g)) { codes.add(m[1]); if (m[2]) codes.add(m[2]); }
    for (const m of s.matchAll(/then '(certificate_[a-z_]+)' else '(certificate_[a-z_]+)'/g)) { codes.add(m[1]); codes.add(m[2]); }
  }
  for (const c of [...codes].filter((x) => x.startsWith('certificate_') && !/(^certificate_(campaign|template|token_secret)$)/.test(x))) {
    if (!/_(created|updated|issued|archived|saved|revoked|removed|added|enqueued|retried|sent|failed|changed|reissued|rotated)$/.test(c)) continue;
    assert.ok(AUDIT_ACTIONS[c], `رمز شهادات بلا تسمية: ${c}`);
  }
});

test('أوصاف تدقيق الشهادات (SQL) تُترجم إلى الفرنسية والإنجليزية', () => {
  const descs = new Set();
  for (const f of sqlFiles.filter((x) => /00(6[4-8])_/.test(x))) {
    const s = stripSql(read(f));
    for (const m of s.matchAll(/certificate_audit\(((?:[^;]|\n)*?)\)\s*;/g)) {
      for (const a of m[1].matchAll(/'((?:[^']|'')*[\u0600-\u06FF](?:[^']|'')*)'/g)) descs.add(a[1]);
    }
  }
  assert.ok(descs.size >= 15);
  for (const d of descs) {
    for (const lang of ['fr', 'en']) {
      const out = translateAuditDescription(d, lang);
      assert.notEqual(out, d, `وصف غير مترجم (${lang}): ${d}`);
      assert.doesNotMatch(out, /[\u0600-\u06FF]/, `بقيت عربية (${lang}): ${d}`);
    }
    assert.equal(translateAuditDescription(d, 'ar'), d, 'العربية تبقى كما خُزّنت');
  }
});

test('auditActionLabel: لغة، مولَّد ديناميكي للألعاب، ورمز مجهول يرجع كما هو', () => {
  assert.equal(auditActionLabel('ADMIN_PUBLISHED_ATTENDANCE_CARD', 'fr'), 'Carte de présence publiée');
  assert.equal(auditActionLabel('certificate_emails_enqueued', 'en'), 'Campaign certificate e-mails queued');
  assert.equal(auditActionLabel('certificate_emails_enqueued', 'xx'), 'جدولة إرسال شهادات الحملة بالبريد');
  assert.equal(auditActionLabel('game_game_challenges_update', 'fr'), 'Défi — modification');
  assert.equal(auditActionLabel('game_solution_delete', 'ar'), 'حذف حلّ تحدٍّ');
  for (const t of ['game_games', 'game_x_insert', 'UNKNOWN_CODE', '']) assert.equal(auditActionLabel(t, 'fr'), t);
  assert.equal(auditActionLabel(null, 'fr'), null);
  assert.equal(auditActionLabel(undefined, 'fr'), undefined);
});

test('الواجهات: سجل العمليات ولوحة القيادة تعرضان التسمية مع الرمز الخام كتلميح', () => {
  for (const f of ['src/pages/admin/Audit.jsx', 'src/pages/admin/Dashboard.jsx']) {
    const s = read(f);
    assert.match(s, /auditActionLabel\(a\.action, /, f);
    assert.match(s, /title=\{a\.action\}/, f);
    assert.doesNotMatch(s, />\{a\.action\}</, `${f}: ما زال الرمز الخام يُعرض مباشرة`);
  }
});
