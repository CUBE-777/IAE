/**
 * src/utils/reportModels.js
 * يحوّل بيانات الخدمات إلى نموذج وثيقة (reportLayout). منطق خالص: يستقبل t (بلغة الوثيقة) و lang.
 * الخصوصية الافتراضية هنا: لا بريد ولا هاتف ولا «الجهة» المالية إلا باختيار صريح.
 */
import { localizeActivity } from './i18nContent.js';
import { translatePosition, translateLevel } from './personTranslations.js';
import { cleanLatinName } from './certificateNames.js';

/** عزل الأرقام/البريد داخل نص RTL حتى لا ينعكس ترتيبها. */
export const ltr = (v) => (v ? `\u2066${v}\u2069` : '');

// dd/mm/yyyy يدويًا: تنسيق ar-MA يُدخل علامات اتجاه (U+200F) تعكس أجزاء التاريخ على canvas
const day = (v) => (v ? ltr(String(v).slice(0, 10).split('-').reverse().join('/')) : '—');
const cents = (v) => Math.round(Number(v) * 100);
export const money = (c) => ltr(`${(c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MAD`);

export function personName(row, lang) {
  if (lang === 'ar') return row.full_name || '';
  return cleanLatinName(row.translations?.name_latin) || row.full_name || '';
}

const periodText = (from, to, t) => (!from && !to
  ? t('documents.pdf.allPeriods')
  : `${from ? day(from) : '…'} – ${to ? day(to) : '…'}`);

const inPeriod = (date, from, to) => {
  const d = String(date || '').slice(0, 10);
  if ((from || to) && !d) return false;
  return (!from || d >= from) && (!to || d <= to);
};

const col = (key, label, w, align) => ({ key, label, w, align });
const numbered = (rows) => rows.map((r, i) => ({ n: String(i + 1), ...r }));
const numberCol = (t) => col('n', t('documents.pdf.no'), 0.5, 'center');

function base(type, { t, lang, now = new Date() }, extra) {
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`; // يوم المستخدم المحلي
  return {
    dir: lang === 'ar' ? 'rtl' : 'ltr',
    orgName: t('documents.pdf.org'),
    title: t(`documents.types.${type}.title`),
    generated: `${t('documents.pdf.generated')}: ${day(stamp)}`,
    pageLabel: (p, n) => t('documents.pdf.page', { page: p, pages: n }),
    fileName: `iae-${type}-${lang}-${stamp}.pdf`,
    ...extra,
  };
}

const signatures = (t, options, keys) => (options.signature ? keys.map((k) => t(`documents.pdf.sign.${k}`)) : []);

export function buildMembersModel({ members, paidIds, season }, options, ctx) {
  const { t, lang } = ctx;
  let list = members;
  if (options.status) list = list.filter((m) => m.status === options.status);
  if (season && options.paid) list = list.filter((m) => paidIds.has(m.id) === (options.paid === 'paid'));
  list = [...list].sort((a, b) => personName(a, lang).localeCompare(personName(b, lang), lang));

  const columns = [numberCol(t), col('name', t('documents.pdf.name'), 3), col('university', t('documents.pdf.university'), 2.2),
    col('promotion', t('documents.pdf.promotion'), 1.1, 'center'), col('city', t('documents.pdf.city'), 1.2),
    col('status', t('documents.pdf.status'), 1.1, 'center')];
  if (season) columns.push(col('membership', t('documents.pdf.membership'), 1.2, 'center'));
  if (options.email) columns.push(col('email', t('documents.pdf.email'), 2.6));
  if (options.phone) columns.push(col('phone', t('documents.pdf.phone'), 1.5));

  const stats = [[t('documents.pdf.total'), String(list.length)],
    [t('documents.pdf.memberStatus.active'), String(list.filter((m) => m.status === 'active').length)]];
  if (season) stats.push([t('documents.pdf.paidSeason', { season: ltr(season) }), String(list.filter((m) => paidIds.has(m.id)).length)]);

  return base('members', ctx, {
    stats,
    signatures: signatures(t, options, ['secretary', 'president']),
    sections: [{ table: { columns, emptyText: t('documents.pdf.empty'), rows: numbered(list.map((m) => ({
      name: personName(m, lang),
      university: m.university || '—',
      promotion: ltr(m.promotion) || '—',
      city: m.city || '—',
      status: t(`documents.pdf.memberStatus.${m.status}`, { defaultValue: m.status }),
      membership: t(paidIds?.has(m.id) ? 'documents.pdf.paid' : 'documents.pdf.unpaid'),
      ...(options.email ? { email: ltr(m.email) || '—' } : {}),
      ...(options.phone ? { phone: ltr(m.phone) || '—' } : {}),
    }))) } }],
  });
}

export function buildAttendanceModel({ activity, members }, options, ctx) {
  const { t, lang } = ctx;
  const act = localizeActivity(activity, lang);
  const attended = members.filter((m) => m.attended_at).length;
  const list = options.attendedOnly ? members.filter((m) => m.attended_at) : members;
  const columns = [numberCol(t), col('name', t('documents.pdf.name'), 3), col('promotion', t('documents.pdf.promotion'), 1.2, 'center')];
  if (options.markAttendance) columns.push(col('mark', t('documents.pdf.recorded'), 1.2, 'center'));
  columns.push(col('signature', t('documents.pdf.signature'), 2.6));

  const rows = list.map((m) => ({
    name: personName(m, lang),
    promotion: ltr(m.promotion) || '—',
    mark: m.attended_at ? '✓' : '',
  }));
  for (let i = 0; i < (options.blankRows || 0); i += 1) rows.push({});

  return base('attendance', ctx, {
    subtitle: act.title,
    meta: [[t('documents.pdf.date'), day(activity.date)], [t('documents.pdf.location'), act.location || '—']],
    stats: [[t('documents.pdf.listed'), String(list.length)], ...(options.markAttendance ? [[t('documents.pdf.recorded'), String(attended)]] : [])],
    signatures: signatures(t, options, ['organizer', 'president']),
    sections: [{ table: { columns, rows: numbered(rows), rowMinH: 11, emptyText: t('documents.pdf.empty') } }],
  });
}

/** HTML الوصف → نص عادي (يُرسم على canvas فلا يُنفَّذ أي محتوى). */
export function plainText(html) {
  return String(html || '')
    .replace(/<(br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .split('\n').map((s) => s.trim()).filter(Boolean).join('\n');
}

/** attendance: Map(activity_id → عدد الحاضرين) أو null إن لم يكن للدور حق الاطلاع. */
export function buildActivitiesModel({ activities, attendance, attendees }, options, ctx) {
  const { t, lang } = ctx;
  const status = (a) => t(`documents.pdf.activityStatus.${a.status}`, { defaultValue: a.status });
  const count = (a) => (attendance?.has(a.id) ? String(attendance.get(a.id)) : '—');

  if (options.activityId) {
    const raw = activities.find((a) => a.id === options.activityId);
    if (!raw) throw new Error('documents_not_found');
    const a = localizeActivity(raw, lang);
    const sections = [{ heading: t('documents.pdf.description'), paragraphs: [plainText(a.description) || '—'] }];
    if (Array.isArray(a.sub_activities) && a.sub_activities.length) {
      sections.push({ heading: t('documents.pdf.subActivities'), table: {
        columns: [numberCol(t), col('title', t('documents.pdf.titleCol'), 2), col('desc', t('documents.pdf.description'), 4)],
        rows: numbered(a.sub_activities.map((s) => ({ title: s.title || '', desc: plainText(s.desc) }))),
      } });
    }
    if (attendees) {
      const present = attendees.filter((m) => m.attended_at);
      sections.push({ heading: t('documents.pdf.attendees'), table: {
        columns: [numberCol(t), col('name', t('documents.pdf.name'), 3), col('promotion', t('documents.pdf.promotion'), 1, 'center')],
        rows: numbered(present.map((m) => ({ name: personName(m, lang), promotion: ltr(m.promotion) || '—' }))),
        emptyText: t('documents.pdf.empty'),
      } });
    }
    return base('activities', ctx, {
      subtitle: a.title,
      meta: [[t('documents.pdf.date'), day(raw.date)], [t('documents.pdf.location'), a.location || '—'],
        [t('documents.pdf.category'), a.category || '—'], [t('documents.pdf.audience'), a.target_audience || '—'], [t('documents.pdf.status'), status(a)]],
      stats: attendance ? [[t('documents.pdf.attendanceCount'), count(a)]] : [],
      signatures: signatures(t, options, ['organizer', 'president']),
      sections,
    });
  }

  const list = activities.filter((a) => inPeriod(a.date, options.from, options.to))
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const columns = [numberCol(t), col('title', t('documents.pdf.titleCol'), 3.2), col('date', t('documents.pdf.date'), 1.3, 'center'),
    col('category', t('documents.pdf.category'), 1.4), col('location', t('documents.pdf.location'), 1.6), col('status', t('documents.pdf.status'), 1.1, 'center')];
  if (attendance) columns.push(col('count', t('documents.pdf.attendanceCount'), 1, 'center'));
  const stats = [[t('documents.pdf.total'), String(list.length)],
    [t('documents.pdf.activityStatus.published'), String(list.filter((a) => a.status === 'published').length)]];
  if (attendance) stats.push([t('documents.pdf.totalAttendance'), String(list.reduce((s, a) => s + (attendance.get(a.id) || 0), 0))]);

  return base('activities', ctx, {
    meta: [[t('documents.pdf.period'), periodText(options.from, options.to, t)]],
    stats,
    signatures: signatures(t, options, ['secretary', 'president']),
    sections: [{ table: { columns, emptyText: t('documents.pdf.empty'), rows: numbered(list.map((raw) => {
      const a = localizeActivity(raw, lang);
      return { title: a.title, date: day(raw.date), category: a.category || '—', location: a.location || '—', status: status(a), count: count(a) };
    })) } }],
  });
}

export function buildFinanceModel({ transactions }, options, ctx) {
  const { t, lang } = ctx;
  const { from, to, kind, categoryId } = options;
  const active = transactions.filter((r) => r.status === 'active'); // الملغاة لا تدخل أي مجموع
  const signed = (r) => (r.kind === 'income' ? 1 : -1) * cents(r.amount);
  const list = active
    .filter((r) => inPeriod(r.tx_date, from, to) && (!kind || r.kind === kind) && (!categoryId || r.category_id === categoryId))
    .sort((a, b) => String(a.tx_date).localeCompare(String(b.tx_date)) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
  const sum = (k) => list.filter((r) => r.kind === k).reduce((s, r) => s + cents(r.amount), 0);
  const income = sum('income');
  const expense = sum('expense');

  const stats = [[t('documents.pdf.income'), money(income)], [t('documents.pdf.expense'), money(expense)], [t('documents.pdf.net'), money(income - expense)]];
  // الرصيد لا معنى له مع تصفية النوع/الفئة
  if (!kind && !categoryId) {
    const opening = from ? active.filter((r) => String(r.tx_date) < from).reduce((s, r) => s + signed(r), 0) : 0;
    stats.unshift([t('documents.pdf.opening'), money(opening)]);
    stats.push([t('documents.pdf.closing'), money(opening + income - expense)]);
  }

  const category = (r) => r.budget_categories?.name || t('documents.pdf.noCategory');
  const byCategory = new Map();
  for (const r of list) {
    const key = `${r.kind}|${category(r)}`;
    byCategory.set(key, (byCategory.get(key) || 0) + cents(r.amount));
  }

  const columns = [numberCol(t), col('date', t('documents.pdf.date'), 1.3, 'center'), col('kind', t('documents.pdf.kind'), 1, 'center'),
    col('category', t('documents.pdf.category'), 1.6), col('description', t('documents.pdf.description'), 3)];
  if (options.counterparty) columns.push(col('party', t('documents.pdf.counterparty'), 1.6));
  columns.push(col('amount', t('documents.pdf.amount'), 1.7, 'end'));

  return base('finance', ctx, {
    meta: [[t('documents.pdf.period'), periodText(from, to, t)]],
    stats,
    footerNote: t('documents.pdf.confidential'),
    signatures: signatures(t, options, ['treasurer', 'president']),
    sections: [
      { heading: t('documents.pdf.byCategory'), table: {
        columns: [col('kind', t('documents.pdf.kind'), 1), col('category', t('documents.pdf.category'), 3), col('amount', t('documents.pdf.amount'), 1.5, 'end')],
        rows: [...byCategory].sort((a, b) => b[1] - a[1]).map(([key, c]) => {
          const [k, ...name] = key.split('|');
          return { kind: t(`documents.pdf.kinds.${k}`), category: name.join('|'), amount: money(c) };
        }),
        emptyText: t('documents.pdf.empty'),
      } },
      { heading: t('documents.pdf.transactions'), table: { columns, emptyText: t('documents.pdf.empty'), rows: numbered(list.map((r) => ({
        date: day(r.tx_date),
        kind: t(`documents.pdf.kinds.${r.kind}`),
        category: category(r),
        description: r.description || '—',
        ...(options.counterparty ? { party: r.counterparty || '—' } : {}),
        amount: money(cents(r.amount)),
      }))) } },
    ],
  });
}

export function buildBoardModel({ board }, options, ctx) {
  const { t, lang } = ctx;
  const list = board.filter((b) => b.is_active !== false).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const columns = [numberCol(t), col('name', t('documents.pdf.name'), 3), col('position', t('documents.pdf.position'), 2.5),
    col('university', t('documents.pdf.university'), 2), col('promotion', t('documents.pdf.promotion'), 1, 'center'), col('track', t('documents.pdf.track'), 1.6)];
  if (options.signatureColumn) columns.push(col('signature', t('documents.pdf.signature'), 2));
  return base('board', ctx, {
    stats: [[t('documents.pdf.total'), String(list.length)]],
    signatures: signatures(t, options, ['president']),
    sections: [{ table: { columns, rowMinH: options.signatureColumn ? 11 : 7, emptyText: t('documents.pdf.empty'), rows: numbered(list.map((b) => {
      const tr = (lang !== 'ar' && b.translations?.[lang]) || {};
      return {
        name: personName(b, lang),
        position: tr.position?.trim() || translatePosition(b.position, lang) || '—',
        university: b.university || '—',
        promotion: ltr(b.promotion) || '—',
        track: tr.track?.trim() || translateLevel(b.track, lang) || '—',
      };
    })) } }],
  });
}
