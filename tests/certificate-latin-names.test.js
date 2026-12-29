import './helpers/esm-mocks.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as N from '../src/utils/certificateNames.js';
import * as C from '../src/utils/certificateRender.js';

// اختبارات static على SQL/JS + منطق JS الفعلي. السلوك الفعلي لـ SQL (الدوال والمشغّلات): supabase/tests/certificates_smoke.sql على Supabase تجريبي.
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const stripSql = (s) => s.replace(/--.*$/gm, '');
const norm = (s) => stripSql(s).replace(/\s+/g, ' ').trim();
const f63 = stripSql(read('supabase/migrations/0063_certificates_schema.sql'));
const f64 = stripSql(read('supabase/migrations/0064_certificates_admin_functions.sql'));
const f65 = stripSql(read('supabase/migrations/0065_certificates_email_queue.sql'));
const f66 = stripSql(read('supabase/migrations/0066_certificate_email_worker_guard.sql'));
const up = stripSql(read('supabase/migrations/0068_certificate_latin_names.sql'));
const down = stripSql(read('supabase/rollback/0068_certificate_latin_names_down.sql'));

// خارج أجسام الدوال/كتل DO ($$ … $$): لا يبقى إلا DDL والمنح (فيُفحص أنه لا DML على البيانات القائمة)
const topLevel = (src) => src.replace(/\$\$[\s\S]*?\$\$/g, '$$$$');
const fnDef = (src, name) => {
  const m = src.match(new RegExp(`create or replace function public\\.${name}\\(`));
  assert.ok(m, `الدالة ${name} غير معرّفة`);
  const end = src.indexOf('\n$$;', m.index);
  assert.ok(end > -1);
  return src.slice(m.index, end + 4);
};
const TOKEN = 'A'.repeat(43);
const render = (o = {}) => ({
  certificate_id: 'c1', certificate_number: 'IAE-2026-000123', certificate_type: 'participation', language: 'fr',
  recipient_name: 'Abdennour', campaign_title: 'Atelier', activity_title: 'Atelier', activity_date: '2026-05-09',
  issued_at: '2026-05-20T10:00:00Z', template_style: 'academic', template_design: {}, token: TOKEN, verification_path: `/verify-certificate/${TOKEN}`, ...o,
});

// ------------------------------------------------------------------ قاعدة الاختيار (1-6)
test('قاعدة الاختيار: ar تعرض الأصلي حتى مع وجود اسم لاتيني', () => {
  assert.equal(N.pickCertificateName('ar', 'عبدالنور', 'Abdennour'), 'عبدالنور');
});
test('قاعدة الاختيار: fr وen تعرضان اللاتيني', () => {
  assert.equal(N.pickCertificateName('fr', 'عبدالنور', 'Abdennour'), 'Abdennour');
  assert.equal(N.pickCertificateName('en', 'عبدالنور', 'Abdennour'), 'Abdennour');
});
test('قاعدة الاختيار: fr وen بلا اسم لاتيني ترجعان إلى الأصلي', () => {
  for (const lang of ['fr', 'en']) {
    assert.equal(N.pickCertificateName(lang, 'عبدالنور', null), 'عبدالنور');
    assert.equal(N.pickCertificateName(lang, 'عبدالنور', undefined), 'عبدالنور');
  }
});
test('قاعدة الاختيار: قيمة فارغة أو غير صالحة = غير موجودة (fallback آمن)', () => {
  for (const bad of ['', '   ', 'x', 'عبدالنور', 'Abd3nnour', '<b>Abd</b>', 'Abd\u0000nnour', 'A'.repeat(121), 42, {}, [], true, '12345', '- Abdennour']) {
    assert.equal(N.cleanLatinName(bad), null, JSON.stringify(bad));
    assert.equal(N.pickCertificateName('fr', 'عبدالنور', bad), 'عبدالنور', JSON.stringify(bad));
    assert.equal(N.pickCertificateName('en', 'عبدالنور', bad), 'عبدالنور', JSON.stringify(bad));
  }
});
test('الاسم اللاتيني الصالح: مسافات مطوية، مشكّلة، شرطة، فاصلة عليا', () => {
  assert.equal(N.cleanLatinName('  Mohamed   El  Alaoui '), 'Mohamed El Alaoui');
  for (const ok of ['Jean-Luc', 'M\'hamed', 'O’Neil', 'Hélène Bénis', 'Ab', 'A.B. Tazi', 'Ünal']) assert.equal(N.cleanLatinName(ok), ok);
});
test('لغة غير معروفة تُعامل كالعربية (الأصلي)', () => {
  assert.equal(N.pickCertificateName('xx', 'عبدالنور', 'Abdennour'), 'عبدالنور');
  assert.equal(N.pickCertificateName(undefined, 'عبدالنور', 'Abdennour'), 'عبدالنور');
});
test('تطابق JS مع SQL: التعبير النمطي ونطاق الطول والقاعدة', () => {
  const sqlRe = up.match(/s\.v ~ '([^\n]*?)' and char_length\(s\.v\) between (\d+) and (\d+)/);
  assert.ok(sqlRe, 'تعريف certificate_clean_latin_name غير موجود');
  const re = sqlRe[1].replace(/''/g, "'");
  // المصدر نفسه (بعد توحيد الهروب) — يمنع انحراف نسختي JS وSQL
  const jsSrc = read('src/utils/certificateNames.js').match(/const LATIN_NAME_RE = \/(.*)\/;/)[1];
  assert.equal(jsSrc, re);
  assert.equal(Number(sqlRe[2]), N.LATIN_NAME_MIN);
  assert.equal(Number(sqlRe[3]), N.LATIN_NAME_MAX);
  assert.match(fnDef(up, 'certificate_pick_name'), /p_language in \('fr', 'en'\)[\s\S]*coalesce\(public\.certificate_clean_latin_name\(p_latin\), p_name\)[\s\S]*else p_name/);
});

// ------------------------------------------------------------------ الترقيم والملفات
test('الترقيم: 0068 هي الأحدث، بلا تكرار، ومعها ملف الرجوع', () => {
  const nums = fs.readdirSync(new URL('../supabase/migrations/', import.meta.url)).filter((x) => /^\d{4}_.*\.sql$/.test(x)).map((x) => x.slice(0, 4)).sort();
  assert.equal(new Set(nums).size, nums.length, 'أرقام مكرّرة');
  assert.equal(nums.filter((n) => n < '0069').pop(), '0068'); // 0069 = بطاقات العضوية، مستقلة عن الشهادات
  assert.ok(fs.existsSync(new URL('../supabase/rollback/0068_certificate_latin_names_down.sql', import.meta.url)));
});

// ------------------------------------------------------------------ المخطط
test('العمودان: اختياريان (NULL) بقيد طول، بلا backfill ولا تعديل للأعمدة القديمة', () => {
  assert.match(up, /alter table public\.certificate_recipients add column if not exists display_name_latin text;/);
  assert.match(up, /alter table public\.certificates\s+add column if not exists recipient_name_latin text;/);
  assert.doesNotMatch(up, /display_name_latin text not null|recipient_name_latin text not null/i);
  assert.doesNotMatch(up, /add column[^;]*\bdefault\b/i);
  assert.match(up, /check \(display_name_latin is null or char_length\(btrim\(display_name_latin\)\) between 2 and 120\)/);
  assert.match(up, /check \(recipient_name_latin is null or char_length\(btrim\(recipient_name_latin\)\) between 2 and 120\)/);
  // لا backfill ولا تعديل بيانات قائمة ولا تعديل للأعمدة القديمة
  assert.doesNotMatch(topLevel(up), /\bupdate\b|\bdelete from\b|\btruncate\b|\binsert into\b/i);
  assert.doesNotMatch(up, /alter column|rename (column|to)|drop column/i);
  assert.doesNotMatch(up, /full_name[\s\S]{0,60}(translate|unaccent|transliterat)/i, 'لا تحويل آلي للحروف');
});

test('المشغّلات لا تُعطَّل ولا تُتجاوز، والحمايات القديمة باقية حرفيًا', () => {
  assert.doesNotMatch(up, /disable trigger|session_replication_role|drop trigger|create trigger|alter table[^;]*(disable|no force) row level/i);
  const g = fnDef(up, 'certificates_guard');
  const g0 = fnDef(f63, 'certificates_guard');
  assert.match(g, /new\.recipient_name, new\.recipient_name_latin,/);
  assert.match(g, /old\.recipient_name, old\.recipient_name_latin,/);
  // كل ما عدا إضافة العمود الجديد مطابق لـ 0063 (يشمل: ملكية، إلغاء نهائي، تضييق الخصوصية، رمز، حذف ممنوع)
  assert.equal(norm(g).replace(/ new\.recipient_name_latin,/, '').replace(/ old\.recipient_name_latin,/, ''), norm(g0));
  for (const code of ['certificate_delete_forbidden', 'certificate_snapshot_immutable', 'certificate_owner_immutable', 'certificate_revoked_is_final',
    'certificate_name_mode_widening_forbidden', 'certificate_token_immutable', 'certificate_actor_immutable']) assert.ok(g.includes(code), code);
  const r = fnDef(up, 'certificate_recipients_guard');
  const r0 = fnDef(f63, 'certificate_recipients_guard');
  assert.match(r, /new\.display_name, new\.display_name_latin, new\.email,/);
  assert.match(r, /old\.display_name, old\.display_name_latin, old\.email,/);
  assert.equal(norm(r).replace(/ new\.display_name_latin,/, '').replace(/ old\.display_name_latin,/, ''), norm(r0));
  // تصفير member_id (حذف العضو) ما زال مسموحًا: الشرط «is not null» محفوظ
  assert.match(g, /new\.member_id is distinct from old\.member_id and new\.member_id is not null/);
  assert.match(r, /new\.member_id is distinct from old\.member_id and new\.member_id is not null/);
});

// ------------------------------------------------------------------ التقاط الاسم (7-9)
test('الإضافة من الحضور: الاسم اللاتيني من members.translations داخل القاعدة', () => {
  const f = fnDef(up, 'certificate_add_attendance_recipients');
  assert.match(f, /display_name, display_name_latin, email/);
  assert.match(f, /btrim\(m\.full_name\),\s*public\.certificate_clean_latin_name\(m\.translations ->> 'name_latin'\)/);
  assert.match(f, /on conflict do nothing/);
  assert.match(f, /m\.deleted_at is null and char_length\(btrim\(m\.full_name\)\) >= 2/);
});
test('الإضافة اليدوية للعضو: الاسمان من سجل العضو، والشروط القديمة باقية', () => {
  const f = fnDef(up, 'certificate_add_member_recipient');
  assert.match(f, /public\.certificate_clean_latin_name\(m\.translations ->> 'name_latin'\) as name_latin/);
  assert.match(f, /values \(v_c\.id, v_m\.id, 'member', v_m\.name, v_m\.name_latin, v_m\.email, 'manual_selection', auth\.uid\(\)\)/);
  assert.match(f, /m\.deleted_at is null/);
  assert.match(f, /certificate_recipient_duplicate/);
  assert.match(f, /certificate_wrong_eligibility/);
});
test('المستفيد الخارجي: دالة واحدة بلا overload، التوقيع القديم يعمل بالقيمة الافتراضية', () => {
  assert.match(up, /drop function if exists public\.certificate_add_external_recipient\(uuid, text, text\);/);
  const defs = up.match(/create or replace function public\.certificate_add_external_recipient\(/g) || [];
  assert.equal(defs.length, 1);
  const f = fnDef(up, 'certificate_add_external_recipient');
  assert.match(f, /\(p_campaign_id uuid, p_name text, p_email text default null, p_name_latin text default null\)/);
  assert.match(f, /certificate_latin_name_invalid/);
  assert.match(f, /btrim\(p_name\), v_latin, v_email/);
  assert.match(f, /can_manage_certificates\(\)/);
  assert.match(f, /security definer/);
  assert.match(up, /revoke all on function public\.certificate_add_external_recipient\(uuid, text, text, text\) from public, anon, authenticated;\s*grant execute on function public\.certificate_add_external_recipient\(uuid, text, text, text\) to authenticated;/);
  assert.doesNotMatch(up, /grant execute on function public\.certificate_add_external_recipient[^;]*\bto anon\b/);
});

// ------------------------------------------------------------------ الإصدار والـ snapshot (10)
test('الإصدار: ينسخ الاسمين من المستفيد ولا يقرأ members', () => {
  const f = fnDef(up, 'certificate_issue_campaign');
  assert.match(f, /recipient_name, recipient_name_latin, recipient_email/);
  assert.match(f, /v_r\.display_name, v_r\.display_name_latin, v_r\.email/);
  assert.doesNotMatch(f, /m\.full_name|translations/);
  // باقي الدالة مطابق لـ 0064 (أرقام، رموز، قفل، حالة الحملة)
  const f0 = fnDef(f64, 'certificate_issue_campaign');
  const strip = (s) => norm(s).replace(' recipient_name_latin,', '').replace(' v_r.display_name_latin,', '');
  assert.equal(strip(f), norm(f0));
});

// ------------------------------------------------------------------ مسارات العرض (14, 11, 12, 15)
test('PDF: get_certificate_render_data يعيد الاسم المختار في recipient_name، وبقية الشكل كما هو', () => {
  const f = fnDef(up, 'get_certificate_render_data');
  assert.match(f, /'recipient_name', public\.certificate_pick_name\(v_k\.language, v_c\.recipient_name, v_c\.recipient_name_latin\)/);
  assert.doesNotMatch(f, /recipient_name_latin'|'recipient_name_latin|member_id'|'recipient_email/);
  const f0 = fnDef(f64, 'get_certificate_render_data');
  assert.equal(norm(f).replace('public.certificate_pick_name(v_k.language, v_c.recipient_name, v_c.recipient_name_latin)', 'v_c.recipient_name'), norm(f0));
  assert.match(f, /certificate_revoked/);
});
test('التحقق العام: الاسم يُختار حسب لغة الحملة ثم يُطبَّق عليه full/masked/none، والملغاة بلا اسم', () => {
  const f = fnDef(up, 'verify_certificate');
  assert.match(f, /v_name := public\.certificate_pick_name\(v_k\.language, v_c\.recipient_name, v_c\.recipient_name_latin\);/);
  assert.match(f, /when 'full'\s+then v_name\s+when 'masked' then public\.certificate_mask_name\(v_name\)\s+else null end/);
  const revoked = f.slice(f.indexOf("if v_c.status = 'revoked' then"), f.indexOf('end if;', f.indexOf("if v_c.status = 'revoked' then")));
  assert.ok(revoked.includes("'status', 'revoked'"), 'فرع الملغاة غير موجود');
  assert.doesNotMatch(revoked, /holder_name|v_name|recipient_name/);
  assert.match(f, /p_token !~ '\^\[A-Za-z0-9_-\]\{43\}\$'/);
  assert.doesNotMatch(f, /member_id|recipient_email|email/);
  assert.match(f, /set search_path = public, pg_temp/);
});
test('البريد: claim_next يعيد الاسم المختار في الحقل نفسه ودون المساس بحمايات 0066', () => {
  const f = fnDef(up, 'certificate_email_claim_next');
  assert.match(f, /'recipient_name', public\.certificate_pick_name\(v_k\.language, v_c\.recipient_name, v_c\.recipient_name_latin\)/);
  assert.equal(norm(f).replace('public.certificate_pick_name(v_k.language, v_c.recipient_name, v_c.recipient_name_latin)', 'v_c.recipient_name'), norm(fnDef(f65, 'certificate_email_claim_next')));
  // 0068 لا تعيد تعريف recheck/complete/release_stale ولا تُعيد التوقيعات القديمة
  assert.doesNotMatch(up, /create or replace function public\.certificate_email_(recheck|complete|release_stale)/);
  assert.doesNotMatch(up, /certificate_email_recheck\(uuid\)\s*(returns|from|to)|certificate_email_complete\(uuid, boolean, text\)\s*(returns|from|to)/);
  assert.match(up, /grant execute on function public\.certificate_email_claim_next\(text\)\s+to service_role;/);
  // 0066 نفسها لم تُعدَّل: ما زالت تحوي حارس الهوية
  assert.match(f66, /certificate_email_worker_mismatch/);
  assert.match(f66, /drop function if exists public\.certificate_email_recheck\(uuid\);/);
});
test('عامل البريد (core.ts/template.ts) لا يحتاج تعديلًا: يقرأ recipient_name ويستعمله في التحية', async () => {
  const core = read('supabase/functions/certificate-email-worker/core.ts');
  assert.match(core, /name: s\(r\.recipient_name, 200\)/);
  assert.doesNotMatch(core, /name_latin/);
  const { buildCertificateEmail } = await import('../supabase/functions/certificate-email-worker/template.ts');
  const mail = (language, recipientName) => buildCertificateEmail({ language, recipientName, certificateNumber: 'IAE-2026-000001', certificateType: 'training', campaignTitle: 'T', verifyUrl: `https://x.org/verify-certificate/${TOKEN}` });
  assert.match(mail('fr', 'Abdennour').html, /Bonjour Abdennour,/);
  assert.match(mail('en', 'Abdennour').text, /Hello Abdennour,/);
  assert.match(mail('ar', 'عبدالنور').html, /مرحبًا عبدالنور،/);
});

// ------------------------------------------------------------------ PDF/ZIP عبر المنطق الفعلي (14)
test('PDF: النموذج يستعمل الاسم الذي أرجعته القاعدة، ومتغيّر القالب recipient_name كما هو', () => {
  const origin = 'https://fsa-iae.netlify.app';
  const fr = C.certificatePdfModel(render({ language: 'fr', recipient_name: 'Abdennour' }), origin);
  assert.equal(fr.vars.recipient_name, 'Abdennour');
  assert.match(fr.fileName, /^IAE-2026-000123_Abdennour\.pdf$/);
  const ar = C.certificatePdfModel(render({ language: 'ar', recipient_name: 'عبدالنور' }), origin);
  assert.equal(ar.vars.recipient_name, 'عبدالنور');
  assert.match(ar.fileName, /^IAE-2026-000123_عبدالنور\.pdf$/);
  assert.deepEqual(Object.keys(C.certificateVariables(render())).sort(), ['activity_date', 'activity_title', 'campaign_title', 'certificate_number', 'issued_at', 'recipient_name'].sort());
});
test('شهادة قديمة (بلا اسم لاتيني) تعمل دون تعديل: الاسم الأصلي في fr/en', () => {
  const origin = 'https://fsa-iae.netlify.app';
  for (const language of ['fr', 'en']) assert.equal(C.certificatePdfModel(render({ language, recipient_name: 'سارة العمراني' }), origin).vars.recipient_name, 'سارة العمراني');
});
test('ZIP: كل شهادة تأخذ اسمها حسب لغة حملتها عبر مسار PDF نفسه، بلا استعلام إضافي', async () => {
  const origin = 'https://fsa-iae.netlify.app';
  const serverRows = {
    a: render({ certificate_number: 'IAE-2026-000001', language: 'fr', recipient_name: 'Abdennour' }),
    b: render({ certificate_number: 'IAE-2026-000002', language: 'fr', recipient_name: 'سارة العمراني' }), // بلا لاتيني
    c: render({ certificate_number: 'IAE-2026-000003', language: 'ar', recipient_name: 'عبدالنور' }),
  };
  let fetches = 0;
  const res = await C.buildCertificatesZip({
    items: [{ id: 'a', name: 'x' }, { id: 'b', name: 'y' }, { id: 'c', name: 'z' }],
    renderPdf: async (id) => { fetches += 1; const m = C.certificatePdfModel(serverRows[id], origin); return { bytes: new Uint8Array([1, 2, 3]), fileName: m.fileName }; },
  });
  assert.equal(fetches, 3, 'استدعاء واحد لكل شهادة');
  assert.equal(res.ok, 3);
  const names = Buffer.from(await res.blob.arrayBuffer()).toString('utf8');
  for (const n of ['IAE-2026-000001_Abdennour.pdf', 'IAE-2026-000002_', 'IAE-2026-000003_']) assert.ok(names.includes(n), n);
});

// ------------------------------------------------------------------ التحقق العام في الواجهة (11-13)
test('التحقق العام: full/masked/none تُعرض كما أرجعها الخادم، والملغاة وغير الموجودة بلا أي اسم حتى لو أُعيد', () => {
  const base = { certificate_number: 'IAE-2026-000007', certificate_type: 'training', language: 'fr' };
  assert.equal(C.normalizeVerifyResult({ ...base, status: 'valid', holder_name: 'Abdennour' }).holder_name, 'Abdennour');
  assert.equal(C.normalizeVerifyResult({ ...base, status: 'valid', holder_name: 'A******' }).holder_name, 'A******');
  assert.equal(C.normalizeVerifyResult({ ...base, status: 'valid', holder_name: null }).holder_name, null);
  const revoked = C.normalizeVerifyResult({ ...base, status: 'revoked', holder_name: 'Abdennour', recipient_name: 'x', recipient_name_latin: 'y', email: 'a@b.c', member_id: 'm' });
  assert.deepEqual(Object.keys(revoked).sort(), ['certificate_number', 'certificate_type', 'issued_at', 'revoked_at', 'status']);
  assert.deepEqual(C.normalizeVerifyResult({ status: 'not_found', holder_name: 'Abdennour' }), { status: 'not_found' });
  const valid = C.normalizeVerifyResult({ ...base, status: 'valid', holder_name: 'Abdennour', recipient_name_latin: 'Abdennour', email: 'a@b.c', member_id: 'm', token_hash: 'h' });
  for (const k of ['email', 'member_id', 'recipient_name_latin', 'recipient_name', 'token_hash']) assert.ok(!(k in valid), k);
});

// ------------------------------------------------------------------ الصلاحيات والأمان (8)
test('الأمان: لا منح جديد لـ anon، لا SELECT على العمود الجديد، SECURITY DEFINER بمسار ثابت، RLS/سياسات لم تُمسّ', () => {
  assert.doesNotMatch(up, /grant select/i);
  assert.doesNotMatch(up, /to anon\b/i);
  assert.doesNotMatch(up, /create policy|drop policy|alter policy|enable row level|disable row level/i);
  assert.match(up, /has_column_privilege\(v_role, 'public\.certificates', 'recipient_name_latin', 'SELECT'\)/);
  // منح SELECT على certificates في 0063 بلا العمود الجديد (ولا يعدّله 0068)
  const colGrant = f63.match(/grant select \(([^)]*)\)\s+on public\.certificates/)[1];
  assert.doesNotMatch(colGrant, /recipient_name_latin|token_hash/);
  const defs = up.match(/create or replace function public\.\w+\([\s\S]*?\n\$\$;/g) || [];
  assert.ok(defs.length >= 11);
  for (const d of defs) {
    const name = d.match(/function public\.(\w+)/)[1];
    assert.match(d, /set search_path = public, pg_temp/, name);
  }
  for (const n of ['certificate_clean_latin_name', 'certificate_pick_name']) {
    assert.match(up, new RegExp(`revoke all on function public\\.${n}\\([^)]*\\)\\s+from public, anon, authenticated;`));
    assert.doesNotMatch(up, new RegExp(`grant execute on function public\\.${n}`));
  }
  for (const n of ['certificate_add_attendance_recipients', 'certificate_add_member_recipient', 'certificate_issue_campaign', 'get_certificate_render_data']) {
    assert.match(fnDef(up, n), /security definer/, n);
  }
});
test('0063–0067 لم تُعدَّل لإضافة الاسم اللاتيني', () => {
  for (const f of ['0063_certificates_schema.sql', '0064_certificates_admin_functions.sql', '0065_certificates_email_queue.sql', '0066_certificate_email_worker_guard.sql', '0067_certificate_pass_template.sql']) {
    assert.doesNotMatch(read(`supabase/migrations/${f}`), /name_latin|display_name_latin|0068/, f);
  }
});
test('قالب Attestation PASS لم يتأثر: متغيّر {{recipient_name}} كما هو ولا تعديل على القوالب في 0068', () => {
  const t = read('supabase/migrations/0067_certificate_pass_template.sql');
  assert.match(t, /\{\{recipient_name\}\}/);
  assert.doesNotMatch(topLevel(up), /certificate_templates/);
  assert.doesNotMatch(up, /(insert into|update|delete from|alter table|drop table) public\.certificate_templates/i);
});

// ------------------------------------------------------------------ Rollback
test('Rollback: يعيد التعريفات السابقة حرفيًا قبل حذف العمودين، ولا يُرجع دوال عامل البريد القديمة', () => {
  const sameAs = (name, src) => assert.equal(norm(fnDef(down, name)), norm(fnDef(src, name)), name);
  sameAs('certificates_guard', f63);
  sameAs('certificate_recipients_guard', f63);
  for (const n of ['certificate_add_attendance_recipients', 'certificate_add_member_recipient', 'certificate_add_external_recipient', 'certificate_issue_campaign', 'get_certificate_render_data', 'verify_certificate']) sameAs(n, f64);
  sameAs('certificate_email_claim_next', f65);
  // الترتيب: الدوال أولًا ثم حذف المساعدين ثم العمودين
  const iFn = down.indexOf('create or replace function public.certificate_issue_campaign');
  const iHelp = down.indexOf('drop function if exists public.certificate_pick_name');
  const iCol = down.indexOf('drop column if exists recipient_name_latin');
  assert.ok(iFn > -1 && iFn < iHelp && iHelp < iCol);
  assert.match(down, /drop function if exists public\.certificate_add_external_recipient\(uuid, text, text, text\);/);
  assert.match(down, /grant execute on function public\.certificate_add_external_recipient\(uuid, text, text\) to authenticated;/);
  assert.match(down, /grant execute on function public\.certificate_email_claim_next\(text\) to service_role;/);
  assert.doesNotMatch(down, /create or replace function public\.certificate_email_(recheck|complete|release_stale)/);
  assert.doesNotMatch(down, /disable trigger|drop trigger/i);
  assert.doesNotMatch(topLevel(down), /\bupdate\b|\bdelete from\b|\btruncate\b|\binsert into\b/i);
  // حماية فقدان البيانات
  assert.match(down, /iae\.rollback_0068_discard_latin/);
  assert.match(down, /to_regprocedure\('public\.certificate_email_recheck\(uuid\)'\) is not null/);
});

// ------------------------------------------------------------------ الواجهة والترجمات
test('الخدمة: p_name_latin يُرسل عند وجوده فقط (توافق مع التوقيع القديم)', () => {
  const svc = read('src/services/supabase/adminCertificates.service.js');
  assert.match(svc, /\.\.\.\(latin \? \{ p_name_latin: latin \} : \{\}\)/);
  assert.match(svc, /display_name_latin/);
  assert.doesNotMatch(svc, /recipient_name_latin/);
  assert.doesNotMatch(svc, /select\('\*'\)/);
});
test('النموذج: الاسم الأصلي مطلوب، اللاتيني والبريد اختياريان مع تحقق', () => {
  const m = read('src/pages/admin/CertificateRecipientModals.jsx');
  assert.match(m, /if \(n\.length < 2 \|\| n\.length > 200\) er\.name/);
  assert.match(m, /if \(l && cleanLatinName\(l\) === null\) er\.nameLatin/);
  assert.match(m, /addExternalRecipient\(campaignId, n, m \|\| null, l \|\| null\)/);
  assert.match(m, /id="cert_ext_name_latin"[^>]*dir="ltr"/);
  assert.doesNotMatch(m, /cert_ext_name_latin[^>]*required/);
});
test('الترجمات: مفاتيح الاسم اللاتيني موجودة في AR/FR/EN بمفاتيح متطابقة', () => {
  const get = (l) => JSON.parse(read(`src/i18n/locales/${l}.json`)).admin.certificates;
  for (const l of ['ar', 'fr', 'en']) {
    const c = get(l);
    for (const k of ['externalNameLatin', 'externalNameLatinHint', 'errNameLatin']) assert.ok(c.add[k] && c.add[k].length > 3, `${l}.add.${k}`);
    assert.ok(c.errors.certificate_latin_name_invalid, `${l}.errors.certificate_latin_name_invalid`);
  }
  const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
  const ref = keys(JSON.parse(read('src/i18n/locales/ar.json'))).sort();
  for (const l of ['fr', 'en']) assert.deepEqual(keys(JSON.parse(read(`src/i18n/locales/${l}.json`))).sort(), ref, `مفاتيح ${l} ≠ ar`);
});

// ------------------------------------------------------------------ إدخال الاسم اللاتيني للأعضاء (إدارة)
test('نموذج تعديل العضو: حقل الاسم اللاتيني اختياري، يحفظ في translations.name_latin ويُبقي بقية المفاتيح', () => {
  const m = read('src/pages/admin/MemberFormModal.jsx');
  assert.match(m, /name="name_latin"[^>]*dir="ltr"/);
  assert.doesNotMatch(m, /name="name_latin"[^>]*required/);
  assert.match(m, /cleanLatinName\(latinRaw\)/);
  assert.match(m, /const nextTr = \{ \.\.\.prevTr \};/);            // لا نمسح fr/en ولا غيرها
  assert.match(m, /if \(latinClean\) nextTr\.name_latin = latinClean; else delete nextTr\.name_latin;/);
  assert.match(m, /\(isEdit \? 'translations' in member : !!latinClean\)/); // لا إرسال إن لم يوجد العمود/لا تغيير
  assert.match(read('src/services/supabase/adminMembers.service.js'), /PROFILE_COLS = \[[^\]]*'translations'\]/);
});
test('حملة fr/en: تنبيه للمستفيدين بلا اسم لاتيني (للمدير وفي المسودة فقط)، بمفتاح في اللغات الثلاث', () => {
  const s = read('src/pages/admin/CertificateCampaignDetail.jsx');
  assert.match(s, /campaign\.language !== 'ar' \? pending\.filter\(\(r\) => !r\.display_name_latin\)\.length : 0/);
  assert.match(s, /canManage && isDraft && missingLatin > 0/);
  for (const l of ['ar', 'fr', 'en']) assert.match(JSON.parse(read(`src/i18n/locales/${l}.json`)).admin.certificates.recipients.missingLatin, /\{\{count\}\}/);
});
