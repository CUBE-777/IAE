# نظام الشهادات — قاعدة البيانات (المرحلة 1)

> الحالة: **ملفات أُنشئت واختبارات static فقط.** لم يُنفَّذ أي SQL على Supabase، ولم تُشغَّل `certificates_smoke.sql` (لا PostgreSQL في بيئة الإنشاء).
> الملفات: `supabase/migrations/0063…0065`، `supabase/rollback/0063…0065_*_down.sql`، `supabase/tests/certificates_smoke.sql`، `tests/certificates-sql.test.js`.
> آخر migration قبل المرحلة: `0062_games_maintenance_mode.sql`؛ بعدها: `0065_certificates_email_queue.sql`.
> تسلسل migrations الشهادات الحالي: `0063` (المخطط) ← `0064` (RPC الإدارة) ← `0065` (طابور البريد) ← `0066` (حارس هوية عامل البريد) ← `0067` (قالب Attestation PASS) ← **`0068` (الاسم اللاتيني)**. أحدث رقم في المشروع: `0068`.
> `0068`: ملف الرجوع `supabase/rollback/0068_certificate_latin_names_down.sql`. (لا ملف رجوع لـ `0067`: إدراج قالب فقط.)
> ⚠️ `0068` وملف رجوعه ومشاهد smoke الجديدة **لم تُنفَّذ على Supabase** (لا PostgreSQL في بيئة الإنشاء)؛ المتحقَّق منه فعليًا اختبارات Node الثابتة وبعض المنطق الخالص فقط (راجع القسم 12).

## 1. الجداول

| الجدول | الدور | وصول العميل |
|---|---|---|
| `certificate_templates` | 4 قوالب نظامية (academic/modern/premium/technology) + مخصّصة | SELECT لـ `can_manage_certificates()` |
| `certificate_campaigns` | الحملة (draft → issued → archived) | SELECT لـ manage |
| `certificates` | الشهادة + snapshots الاسم/البريد + `token_hash` | SELECT لـ manage، **بلا عمود `token_hash`** |
| `certificate_recipients` | المستفيدون + snapshots + مصدر الأهلية | SELECT لـ manage |
| `certificate_email_queue` | طابور البريد (مستقل عن حالة الشهادة) | SELECT لـ manage |
| `certificate_email_logs` | سجل أحداث البريد (إلحاق فقط، رموز بلا PII) | SELECT لـ manage |
| `certificate_token_secret` | سرّ HMAC (32 بايت) | **لا شيء لأي دور** |
| `certificate_number_counters` | عدّاد الأرقام لكل سنة | **لا شيء لأي دور** |

كل الكتابة عبر دوال `SECURITY DEFINER` فقط؛ لا INSERT/UPDATE/DELETE مباشر. Supabase يمنح الصلاحيات تلقائيًا للجداول الجديدة، لذا تُسحب صراحةً في 0063 قبل أي منح.

## 2. الصلاحيات (التسلسل `developer > super_admin` محفوظ)

| الدالة | الأدوار |
|---|---|
| `can_admin_certificates()` | developer, super_admin |
| `can_manage_certificates()` | developer, super_admin, secretary_general |
| `can_review_certificate_recipients()` | الأدوار السابقة + members_manager |
| تدوير السرّ | **developer فقط** (فحص `current_admin_role() = 'developer'` داخل الدالة) |

مبنية على `current_admin_role()` فيُفرض MFA كباقي النظام. لا أدوار جديدة، ولا تعديل على أي `can_*` قائمة.

**members_manager**: لا SELECT فعّال على أي جدول (RLS تُرجع صفرًا)، ويستعمل فقط `certificate_review_campaigns()` و`certificate_review_recipients(campaign_id)`. لا تُعيدان email ولا member_id ولا token ولا الطابور (تعيدان `has_email` منطقيًا فقط). الحملات المؤرشفة مخفية عنه.

## 3. الرمز (Token) — HMAC-SHA256

```
token      = Base64URL( HMAC-SHA256( secret, 'iae-cert:v1:' || certificate_id || ':' || token_epoch ) )   -- 43 حرفًا
token_hash = hex( sha256( token ) )                                                                         -- هو المخزَّن
```
- `HMAC` و`gen_random_bytes` من `pgcrypto`؛ مخطط الامتداد **يُكتشف** في 0063 ويُبنى به غلاف مؤهَّل (`certificate_hmac`, `certificate_random_bytes`). إن غاب `pgcrypto` يفشل الـ migration برسالة صريحة (لا بديل مخصّص).
- الرمز الخام لا يُخزَّن ولا يُسجَّل. يُشتقّ عند الطلب لمن له حق (`get_certificate_render_data`, `get_my_certificates`) أو لعامل البريد.
- **التحقق** يعتمد على `token_hash` فقط؛ السرّ لازم فقط لإعادة اشتقاق الرمز للعرض/QR/البريد.
- **أثر التدوير** (`certificate_rotate_token_secret`): في معاملة واحدة تحت `FOR UPDATE` على صف السرّ يُولَّد سرّ جديد وتُعاد اشتقاق `token_hash` لكل الشهادات (صالحة وملغاة). النتيجة: **كل QR/رابط طُبع أو أُرسل قبل التدوير يتوقف (not_found)**؛ الشهادات نفسها تبقى صالحة وتحصل على رمز جديد عبر RPC. يُنصح بالتدوير فقط عند اشتباه بتسرّب السرّ، وبعده يُعاد توليد/إرسال الـ QR.
- **إعادة إصدار شهادة واحدة**: `certificate_reissue_token` (admin) يزيد `token_epoch` فيُبطل رمزها القديم وحده.
- **النسخ الاحتياطي**: السرّ وجدول الشهادات في نفس قاعدة البيانات، فالاستعادة من نسخة واحدة متسقة. لا تستعد جدول السرّ وحده من نسخة أقدم، ولا تصدّره خارج النسخ المحمية. فقدان السرّ لا يكسر التحقق (hash فقط) لكنه يمنع إعادة اشتقاق الرموز.
- الحارس `certificates_guard` يمنع تعديل `token_hash/token_epoch` إلا داخل دالتي التدوير/إعادة الإصدار (عبر `set_config('iae.certificate_internal', …, true)` محلي للمعاملة).
- ملاحظة: `service_role` في Supabase يملك EXECUTE افتراضيًا على الدوال الجديدة (سلوك المنصة)؛ هو دور خادم موثوق لا يُستعمل في الواجهة.

## 4. الملكية وحذف العضو

- `certificates.member_id` و`certificate_recipients.member_id` → `members(id) ON DELETE SET NULL`. الشهادة والـsnapshots والسجل تبقى.
- لا نقل ملكية: الحارس يسمح بتصفير `member_id` فقط، ولا يسمح بإسناده.
- `get_my_certificates()` تستدعي `current_member_id()`؛ إن كانت null (لا حساب/حساب معطّل/عضو محذوف) ترفع `42501` (fail-closed). المطابقة `c.member_id is not null and c.member_id = v_me`، فـ null لا يطابق أحدًا.
- `get_certificate_render_data(id)`: المالك الحالي أو manage فقط؛ «غير موجودة» و«ليست لك» يعطيان الخطأ نفسه؛ الملغاة لا تُولَّد.
- الشهادة تبقى قابلة للتحقق العام بعد حذف العضو وفق `public_name_mode`.

## 5. التحقق العام `verify_certificate(token)` (anon + authenticated)

`valid | revoked | not_found`. غير الصالح الشكل أو غير الموجود → `not_found` بنفس الشكل. لا email/member_id/issued_by/سبب الإلغاء.
- `valid`: الرقم، النوع، اللغة، عنوان الحملة/النشاط، تاريخ الإصدار، و`holder_name` حسب الوضع (`full` / `masked` مثل `A**** A*****` / `none` = null). الافتراضي `masked`.
- `revoked`: الرقم والنوع والتواريخ فقط، **بلا اسم إطلاقًا**.
- بعد الإصدار: `certificate_set_public_name_mode` يقبل **التضييق فقط** (`full→masked→none`) ويرفض التوسيع؛ والمشغّل يمنعه حتى بالتعديل المباشر.
- لا throttle إضافي: الرمز 256 بت فلا يُخمَّن؛ يمكن إضافة rate-limit لاحقًا على طبقة الـ Edge/Netlify إن لزم.

## 6. دورة حياة الحملة

`draft` (قابلة للتحرير) → `issued` (إضافة مستفيدين وإصدار إضافي مسموح) → `archived` (لا مستفيدين ولا إصدار جديد؛ الإلغاء وإعادة البريد لشهادة صالحة مسموحان؛ التحقق يستمر). لا حذف للحملات (مشغّل). بعد `draft` تُقفل: العنوان، النوع، القالب، اللغة، الخصوصية، الإعدادات، snapshots النشاط. الانتقالات المسموحة فقط: draft→issued، draft→archived، issued→archived.

مصادر الأهلية: `attendance_based` (من `activity_attendance` مع snapshot وقت الإضافة) و`manual_selection` (عضو أو خارجي). **`registration_based` معطّل بمشغّل** حتى يوجد مصدر تسجيل حقيقي؛ لا يُستعمل `activity_invitations`/RSVP.

## 7. الترقيم `IAE-YYYY-NNNNNN`

السنة بتوقيت `Africa/Casablanca`. عدّاد في جدول (`INSERT … ON CONFLICT DO UPDATE last_value+1`) داخل **نفس معاملة** إنشاء الشهادة، وليس `sequence`.
- التزامن: صف العدّاد مقفول حتى نهاية المعاملة، فالإصدارات المتزامنة تتسلسل ولا يتكرر رقم (يضمنه أيضًا `UNIQUE`).
- الثغرات: معاملة ملغاة تُلغي زيادة العدّاد، والحذف محظور بمشغّل، فلا ثغرات **في التشغيل العادي**. هذا مثبت منطقيًا ويُفحص في smoke (أرقام متتالية)، لكنه **لا يُضمن** ضد تدخل يدوي بصلاحية superuser (تعطيل المشغّلات أو حذف مباشر). لا يُدَّعى gap-free أبعد من ذلك.
- ثمن التصميم: إصدار جماعي كبير يحتجز صف العدّاد طوال معاملته (مقبول بحجم النادي).

## 8. الإلغاء وطابور البريد (السباق)

- ترتيب الأقفال الموحّد في كل المسارات: **الشهادة ثم صف الطابور** (revoke/enqueue/retry/claim/complete) → لا deadlock.
- `revoke`: يقفل الشهادة `FOR UPDATE`، يضع `revoked`، يُلغي المهام `queued`، ويوثّق `revoked_during_send` للمهام `sending`.
- `enqueue/retry`: يرفضان الملغاة بعد قفلها. `claim`: `FOR SHARE SKIP LOCKED` على الشهادة ثم `FOR UPDATE SKIP LOCKED` على الطابور، ويُلغي مهمة شهادة ملغاة.
- مهمة نشطة واحدة لكل شهادة (فهرس فريد جزئي).
- **حدّ لا يُمكن إزالته**: إن أُلغيت الشهادة بعد `claim` وطلب HTTP قد وصل المزوّد، **قد يصل البريد**. نُقلّص النافذة بـ `certificate_email_recheck` قبل الإرسال مباشرة، ونوثّق (`revoked_during_send`)، ولا نضمن المنع. البريد يحمل رابطًا لا PDF، فالرابط يعرض «ملغاة» بعد الإلغاء.
- `complete(false)` يعيد الجدولة بتراجع تربيعي (`attempts²` دقيقة) حتى `max_attempts` ثم `failed`. المهمة العالقة `sending` تُحرَّر إلى `failed (stale_sending)` بلا إعادة تلقائية لتفادي التكرار؛ الإعادة يدوية.
- أخطاء الإرسال رموز `[a-z0-9_]{1,40}` فقط. لا مفاتيح مزوّد في الملفات؛ العامل (Edge Function، المرحلة 2) سيستعمل `service_role` على الخادم وحده.

## 9. Audit

عبر `audit_logs` القائم (لا تعديل على بنيته ولا مشغّل immutability): `certificate_campaign_created/updated/issued/archived`, `certificate_batch_issued`, `certificate_recipients_added/removed`, `certificate_revoked`, `certificate_privacy_changed`, `certificate_secret_rotated`, `certificate_token_reissued`, `certificate_template_saved`, `certificate_email_enqueued/retried/sent/failed`, `certificate_emails_enqueued`. المساعد `certificate_audit` يرفض مفاتيح metadata الحساسة (`email, name, token, secret, member_id, reason…`) ويُسجّل أعدادًا ومعرّفات فقط. ملاحظة: `revoke_reason` يُخزَّن في `certificates` (يراه manage فقط) ولا يُنسخ إلى audit.

## 10. RPCs (ملخّص)

إدارة: `certificate_create_campaign`, `certificate_update_campaign`, `certificate_add_attendance_recipients`, `certificate_add_member_recipient`, `certificate_add_external_recipient`, `certificate_remove_recipient`, `certificate_issue_campaign`, `certificate_revoke`, `certificate_archive_campaign`, `certificate_set_public_name_mode`, `certificate_enqueue_email`, `certificate_enqueue_campaign_emails`, `certificate_retry_email` (manage) — `certificate_save_template`, `certificate_reissue_token` (admin) — `certificate_rotate_token_secret` (developer).
مراجعة: `certificate_review_campaigns`, `certificate_review_recipients`. عضو/مدير: `get_my_certificates`, `get_certificate_render_data`. عام: `verify_certificate`. عامل (service_role): `certificate_email_claim_next/recheck/complete/release_stale`.

## 11. اختبار التزامن اليدوي (جلستان psql على بيئة تجريبية)

1. **ترقيم**: بحملتين فيهما مستفيدون معلّقون، شغّل `select certificate_issue_campaign('<A>')` في الجلسة 1 داخل `begin;` دون commit، ثم الثانية للحملة B → يجب أن تنتظر الثانية حتى commit/rollback الأولى؛ بعد الانتهاء تأكد من عدم تكرار الأرقام وتتابعها.
2. **إلغاء/claim**: الجلسة 1: `begin; select certificate_revoke('<cert>');` (دون commit). الجلسة 2: `select certificate_email_claim_next('t');` → يتخطّى المهمة (SKIP LOCKED) ولا يُرسل. بعد commit الأولى: claim يعيد null والمهمة `cancelled`.
3. **إلغاء أثناء sending**: claim ثم revoke → `email_was_sending = true` وحدث `revoked_during_send`؛ `certificate_email_recheck` ترجع false.
4. **تدوير/إصدار**: الجلسة 1 `certificate_issue_campaign` (دون commit)؛ الجلسة 2 `certificate_rotate_token_secret()` → تنتظر الإصدار (قفل السرّ).

## 12. الاسم اللاتيني للمستفيد (migration 0068)

**المشكلة:** كان snapshot الاسم واحدًا (`recipient_name`، عربي غالبًا)، فتظهر الشهادة الفرنسية/الإنجليزية بالحروف العربية.
**الحل:** snapshot ثانٍ **اختياري** للاسم اللاتيني، يُلتقط عند إضافة المستفيد ويُنسخ عند الإصدار، ويُختار عند العرض حسب **لغة الحملة/الشهادة** (لا لغة واجهة المستخدم). ليس ترجمة لمعنى الاسم ولا تحويلًا آليًا للحروف.

### 12.1 الأعمدة (NULL مسموح، 2..120 حرفًا عند وجودها)

| العمود | الجدول | الدور |
|---|---|---|
| `display_name_latin` | `certificate_recipients` | snapshot الاسم اللاتيني وقت الإضافة |
| `recipient_name_latin` | `certificates` | snapshot وقت الإصدار (يُنسخ من المستفيد) — **غير مُضاف لمنح SELECT** (محجوب عن العميل كـ `token_hash`؛ يُقرأ داخل دوال SECURITY DEFINER فقط) |

الأعمدة القديمة (`display_name`, `recipient_name`) لم تتغيّر ولم يُعَد تفسيرها. **لا backfill** للسجلات القديمة: تبقى `NULL`.

### 12.2 مصدر الاسم اللاتيني

| مسار الإضافة | المصدر |
|---|---|
| `certificate_add_attendance_recipients` | `members.translations->>'name_latin'` (داخل القاعدة، لا من الواجهة) |
| `certificate_add_member_recipient` | `name_latin` من سجل العضو نفسه |
| `certificate_add_external_recipient(p_campaign_id, p_name, p_email, p_name_latin)` | حقل اختياري في `AddExternalModal`؛ إن أُدخل ولم يكن صالحًا يُرفض بـ `certificate_latin_name_invalid` |

التوقيع الجديد دالة **واحدة** بلا overload؛ `p_name_latin DEFAULT NULL` فيعمل الاستدعاء القديم بثلاث معاملات (موضعيًا أو بالأسماء). الواجهة لا ترسل `p_name_latin` عند فراغه.

### 12.3 الصلاحية والتنظيف

`certificate_clean_latin_name(text)` (مساعد داخلي بلا منح): يطوي المسافات، ويقبل فقط 2..120 حرفًا تبدأ بحرف لاتيني (مع المشكّلة) وتحوي حروفًا لاتينية ومسافات و`'` و`’` و`.` و`-`. أي شيء آخر (فارغ، عربية، أرقام، رموز، طول خارج النطاق) يُعامل **كأنه غير موجود**. النسخة المطابقة في JS: `src/utils/certificateNames.js` (للتحقق في النماذج وللاختبارات؛ ويتحقق اختبار من تطابق التعبير النمطي بين النسختين).

### 12.4 قاعدة الاختيار والـ fallback (مصدر واحد: `certificate_pick_name(lang, name, latin)`)

| لغة الحملة | الاسم المعروض |
|---|---|
| `ar` | `recipient_name` |
| `fr` / `en` | `recipient_name_latin` إن كان موجودًا وصالحًا، وإلا `recipient_name` |

تستعملها: `get_certificate_render_data` (PDF وZIP) ← حقل `recipient_name` نفسه فلا يتغيّر Renderer ولا متغيّرات القوالب (`{{recipient_name}}` كما في 0067)؛ `verify_certificate` (يُختار الاسم أولًا ثم يُطبَّق `full / masked / none`؛ الملغاة بلا اسم)؛ `certificate_email_claim_next` (حقل `recipient_name` نفسه فلا يتغيّر عامل البريد). الشهادات القديمة (`recipient_name_latin = NULL`) تعرض الاسم الأصلي في كل اللغات دون أي تعديل في بياناتها.

### 12.5 الحماية

`certificates_guard()` و`certificate_recipients_guard()` أُضيف إليهما العمودان الجديدان ضمن الحقول الثابتة (باقي الحمايات مطابقة لـ 0063: الإلغاء نهائي، لا نقل ملكية، تضييق الخصوصية فقط، تصفير `member_id` عند حذف العضو). لم تُعطَّل مشغّلات ولم تُمسّ RLS ولا الأدوار ولا حمايات 0066.

### 12.6 النشر والرجوع

1. **النشر:** (أ) طبّق `0068` على Supabase (SQL Editor؛ جرّب بـ `rollback;` أولًا)، (ب) شغّل `supabase/tests/certificates_smoke.sql` على بيئة **تجريبية**، (ج) انشر الواجهة. **لا إعادة نشر لـ Edge Function** (لا تغيير في `certificate-email-worker`). الواجهة الجديدة تقرأ `display_name_latin` فلا تنشرها قبل تطبيق `0068`.
2. **الرجوع:** أرجِع الواجهة أولًا، ثم `0068_certificate_latin_names_down.sql`. يعيد الحمايات والدوال لتعريفاتها السابقة حرفيًا قبل حذف العمودين، ولا يُعيد توقيعات عامل البريد القديمة غير المحروسة، ويُرفض إن وُجدت أسماء لاتينية مخزّنة ما لم يُنفَّذ في الجلسة نفسها `set iae.rollback_0068_discard_latin = 'yes';` بعد تصدير نسخة.

### 12.7 ما اختُبر فعليًا وما لم يُختبر

- **اختُبر (Node، ثابت + منطق خالص):** `tests/certificate-latin-names.test.js` — قاعدة الاختيار بـ JS، تطابق regex بين JS وSQL، بنية SQL (الأعمدة، المشغّلات محفوظة حرفيًا ما عدا إضافة العمودين، التقاط الاسم، الإصدار، render/verify/claim، المنح، عدم وجود overload)، ملف الرجوع مطابق للتعريفات القديمة حرفيًا، نماذج PDF/ZIP، تطبيع نتيجة التحقق العام، مفاتيح الترجمة.
- **لم يُختبر (يحتاج Supabase تجريبي):** تشغيل `0068` والرجوع فعليًا، سلوك regex `\u` في PostgreSQL، المشغّلات والمنح والـ RLS فعليًا، `certificates_smoke.sql` (المشهد «2ب» الجديد + تحديث استدعاءات 0066 القديمة فيه)، وتوليد PDF فعليًا في المتصفح.
