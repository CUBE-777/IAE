/**
 * src/utils/certificateNames.js
 * قاعدة اختيار اسم المستفيد في الشهادة — نسخة JS مطابقة لـ public.certificate_clean_latin_name / certificate_pick_name (migration 0068).
 * المرجع الفعلي لعرض الشهادة (PDF/ZIP/التحقق العام/البريد) هو القاعدة: get_certificate_render_data وverify_certificate
 * وcertificate_email_claim_next تُرجع الاسم المختار جاهزًا. هذه الدوال للتحقق في النماذج وللاختبارات، لا لإعادة الاختيار في العرض.
 * الاختيار يتبع لغة الحملة/الشهادة، لا لغة واجهة المستخدم. لا ترجمة آلية ولا تحويل للحروف.
 */

export const LATIN_NAME_MIN = 2;
export const LATIN_NAME_MAX = 120;

// يبدأ بحرف لاتيني (مع المشكّلة)، ثم حروف لاتينية ومسافات و ' و ’ و . و - فقط (لا عربية ولا أرقام ولا رموز تحكم)
const LATIN_NAME_RE = /^[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F '.\u2019-]*$/;

/** يُرجع الاسم اللاتيني منظَّفًا (مسافات مطوية) أو null إن كان فارغًا/غير صالحًا. */
export function cleanLatinName(value) {
  if (typeof value !== 'string') return null;
  const v = value.trim().replace(/\s+/g, ' ');
  if (v.length < LATIN_NAME_MIN || v.length > LATIN_NAME_MAX) return null;
  return LATIN_NAME_RE.test(v) ? v : null;
}

/** true إن كان النص فارغًا (اختياري) أو اسمًا لاتينيًا صالحًا. */
export const isOptionalLatinNameValid = (value) => !String(value ?? '').trim() || cleanLatinName(value) !== null;

/** ar → الاسم الأصلي؛ fr/en → اللاتيني الصالح إن وُجد وإلا الأصلي. */
export function pickCertificateName(language, name, latin) {
  if (language === 'fr' || language === 'en') return cleanLatinName(latin) ?? name;
  return name;
}
