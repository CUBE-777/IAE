import { BadgeCheck, GraduationCap, History, KeyRound, Pencil, Phone, RefreshCw, RotateCcw, Trash2, User } from 'lucide-react';
import Modal from '../../components/admin/Modal';
import MembershipDocs from '../../components/admin/MembershipDocs';
import { tr, dateLocale, currentLang } from '../../i18n/adminDict';
import { cleanLatinName } from '../../utils/certificateNames';
import { auditActionLabel } from '../../utils/auditActions';
import { memberTimeline } from '../../utils/memberTimeline';

const CARD_STATUS = { pending: 'قيد المراجعة', approved: 'معتمد', rejected: 'مرفوض', cancelled: 'ملغى' };
const EVENT_LABEL = {
  created: 'تاريخ التسجيل',
  rules: 'الموافقة على النظام الداخلي',
  membership: 'تسجيل انخراط',
  card: 'طلب تعديل البطاقة',
  deleted: 'حذف العضو',
};

const fmt = (v) => (v ? new Date(v).toLocaleDateString(dateLocale(), { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const isFilled = (v) => v !== null && v !== undefined && v !== '';
const isWebUrl = (v) => typeof v === 'string' && /^https?:\/\//i.test(v);

/** بطاقة حقول: تُعرض الحقول المسجلة فقط، والبطاقة الفارغة لا تُعرض */
function Section({ icon: Icon, title, fields = [], children }) {
  const shown = fields.filter(([, v]) => isFilled(v));
  if (!shown.length && !children) return null;
  return (
    <section className="admin-member-card-block">
      <h4><Icon size={17} aria-hidden="true" /> {title}</h4>
      {shown.length > 0 && (
        <dl>
          {shown.map(([label, value, dir]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd><bdi dir={dir || 'auto'}>{value}</bdi></dd>
            </div>
          ))}
        </dl>
      )}
      {children}
    </section>
  );
}

const Badge = ({ tone, children }) => <span className={`admin-badge admin-badge-${tone}`}>{children}</span>;

/** عرض فقط: البيانات والإجراءات (بصلاحياتها) تأتي من صفحة الأعضاء */
export default function MemberDetailsModal({
  member, detail, season, isPaid, activation, boardRole, canMemberSystem,
  onClose, onRetry, onEdit, onRenew, onActivation, onDelete, onRestore, onCancelMembership,
}) {
  const priv = detail?.priv;
  const form = priv?.form_data || {};
  const latin = cleanLatinName(member.translations?.name_latin);
  const deleted = !!member.deleted_at;
  const current = detail?.history?.find((h) => h.season === season);
  const links = Object.entries({ github: form.github, linkedin: form.linkedin, ...(member.socials || {}) }).filter(([, v]) => isWebUrl(v));
  const act = activation?.get(member.id);
  const activationBadge = !canMemberSystem || !activation ? null : {
    activated: <Badge tone="approved">{tr('حساب مفعّل')}</Badge>,
    sent: <Badge tone="sent">{tr('أُرسل رابط التفعيل')}</Badge>,
    expired: <Badge tone="rejected">{tr('انتهى رابط التفعيل')}</Badge>,
  }[act?.state] || <Badge tone="pending">{tr('لم يُرسَل لهم رابط')}</Badge>;
  const membershipText = isPaid ? tr('منخرط') : tr('غير منخرط');
  const timeline = detail ? memberTimeline(member, detail) : [];

  return (
    <Modal onClose={onClose} className="admin-member-modal">
      <div className="admin-member-modal-head">
        {member.photo_url
          ? <img className="admin-member-avatar" src={member.photo_url} alt={member.full_name} />
          : <span className="admin-member-avatar" aria-hidden="true">{member.full_name?.trim().charAt(0)}</span>}
        <div className="admin-member-modal-id">
          <h3 dir="auto">{currentLang() !== 'ar' && latin ? latin : member.full_name}</h3>
          <p className="admin-member-badges">
            <Badge tone={member.status === 'active' ? 'approved' : 'rejected'}>{member.status === 'active' ? tr('نشط') : tr('غير نشط')}</Badge>
            {season && <Badge tone={isPaid ? 'approved' : 'pending'}>{membershipText}</Badge>}
            {activationBadge}
            {boardRole && <Badge tone="sent">{tr('عضو مكتب')}</Badge>}
            {deleted && <Badge tone="rejected">{tr('محذوف')}</Badge>}
          </p>
          {member.created_at && <p>{tr('تاريخ الانضمام')}: {fmt(member.created_at)}</p>}
        </div>
      </div>

      <div className="admin-member-modal-body">
        {detail === undefined && <div className="admin-state-box" role="status">{tr('جارٍ التحميل…')}</div>}
        {detail === null && (
          <div className="admin-state-box" role="alert">
            {tr('تعذّر تحميل التفاصيل')} <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={onRetry}>{tr('إعادة المحاولة')}</button>
          </div>
        )}
        <div className="admin-member-grid">
          <Section
            icon={User}
            title={tr('المعلومات الشخصية')}
            fields={[
              [tr('الاسم الكامل'), member.full_name],
              [tr('الاسم بالحروف اللاتينية'), latin, 'ltr'],
              [tr('تاريخ الميلاد'), priv?.birth_date, 'ltr'],
              [tr('العمر'), member.age],
              [tr('المهنة'), member.profession],
              [tr('المهارات'), priv?.skills],
              [tr('الاهتمامات'), priv?.interests],
              [tr('سبب الانضمام'), form.motivation],
              [tr('نبذة عن العضو'), member.public_bio],
              [tr('ملاحظات داخلية'), member.bio],
            ]}
          />
          <Section
            icon={GraduationCap}
            title={tr('المعلومات الأكاديمية')}
            fields={[
              [tr('المؤسسة'), member.university],
              [tr('الشعبة'), member.track],
              [tr('المستوى الدراسي'), priv?.level],
              [tr('الدفعة'), member.promotion],
              [tr('رقم أبوجي / مسار'), form.apogee, 'ltr'],
              [tr('المسار الدراسي'), member.study_path],
            ]}
          />
          <Section
            icon={Phone}
            title={tr('معلومات الاتصال')}
            fields={[
              [tr('البريد الإلكتروني'), member.email && <a href={`mailto:${member.email}`}>{member.email}</a>, 'ltr'],
              [tr('الهاتف'), member.phone && <a href={`tel:${member.phone}`}>{member.phone}</a>, 'ltr'],
              [tr('المدينة'), member.city],
              [tr('جهة الاتصال الطارئة'), [priv?.emergency_name, priv?.emergency_relation].filter(Boolean).join(' — ')],
              [tr('هاتف الطوارئ'), priv?.emergency_phone, 'ltr'],
              ...links.map(([name, url]) => [name, <a key={name} href={url} target="_blank" rel="noopener noreferrer">{url}</a>, 'ltr']),
            ]}
          />
          <Section
            icon={BadgeCheck}
            title={tr('معلومات العضوية')}
            fields={[
              [tr('الموسم الدراسي'), season, 'ltr'],
              [tr('حالة الانخراط'), season && membershipText],
              [tr('حالة الأداء'), current && `${current.amount} MAD`, 'ltr'],
              [tr('تاريخ الانخراط'), fmt(current?.paid_at)],
              [tr('الموافقة على النظام الداخلي'), priv && (priv.rules_accepted_at ? tr('نعم') : tr('لا'))],
              [tr('الظهور للعامة'), typeof member.show_in_directory === 'boolean' ? tr(member.show_in_directory ? 'نعم' : 'لا') : ''],
            ]}
          >
            {detail?.history?.length > 0 && (
              <>
                <h5>{tr('سجل الانخراطات')}</h5>
                <ul className="admin-member-history">
                  {detail.history.map((h) => (
                    <li key={h.id || h.season}>
                      <span><bdi>{h.season}</bdi> · <bdi>{h.amount} MAD</bdi> · {fmt(h.paid_at)}</span>
                      {h.id && canMemberSystem && (
                        <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => onCancelMembership(h)}>{tr('إلغاء الانخراط')}</button>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {priv && <MembershipDocs data={form} />}
          </Section>
        </div>

        {detail && (
          <Section icon={History} title={tr('سجل العضو')}>
            {detail.logsFailed && <p className="admin-hint">{tr('تعذر تحميل سجل العمليات')}</p>}
            <ol className="admin-member-timeline">
              {timeline.map((e) => (
                <li key={e.key}>
                  <time dateTime={e.at}>{fmt(e.at)}</time>
                  <strong>
                    {e.type === 'audit' ? auditActionLabel(e.action, currentLang()) : tr(EVENT_LABEL[e.type])}
                    {e.season ? <> <bdi>{e.season}</bdi></> : null}
                    {e.status ? ` — ${tr(CARD_STATUS[e.status] || e.status)}` : ''}
                  </strong>
                  {(e.note || e.by) && <span dir="auto">{[e.note, e.by].filter(Boolean).join(' · ')}</span>}
                </li>
              ))}
            </ol>
          </Section>
        )}
      </div>

      <div className="admin-member-modal-foot">
        {deleted ? (
          <button type="button" className="admin-btn admin-btn-primary" onClick={onRestore}><RotateCcw size={16} aria-hidden="true" /> {tr('استرجاع')}</button>
        ) : (
          <>
            <button type="button" className="admin-btn admin-btn-primary" onClick={onEdit}><Pencil size={16} aria-hidden="true" /> {tr('تعديل')}</button>
            {season && !isPaid && <button type="button" className="admin-btn admin-btn-ghost" onClick={onRenew}><RefreshCw size={16} aria-hidden="true" /> {tr('تجديد')}</button>}
            {canMemberSystem && member.status === 'active' && <button type="button" className="admin-btn admin-btn-ghost" onClick={onActivation}><KeyRound size={16} aria-hidden="true" /> {tr('رابط التفعيل')}</button>}
            <button type="button" className="admin-btn admin-btn-danger" onClick={onDelete}><Trash2 size={16} aria-hidden="true" /> {tr('حذف')}</button>
          </>
        )}
        <button type="button" className="admin-btn admin-btn-ghost admin-member-close" onClick={onClose}>{tr('إغلاق')}</button>
      </div>
    </Modal>
  );
}
