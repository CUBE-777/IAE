import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../app/providers/AuthProvider';
import { canExportDocument } from '../../constants/documents';
import { ROLES_CONTENT } from '../../constants/roles';
import {
  loadMembersData, loadBoardData, loadActivitiesList, loadAttendanceData, loadActivitiesData, loadFinanceData, logDocumentExport,
} from '../../services/supabase/documents.service';
import { fetchCategories } from '../../services/supabase/budget.service';
import { fetchMembershipCards, fetchCardTokens, logCardExport } from '../../services/supabase/membershipCards.service';
import { makeJob, downloadCardsPdf } from '../membershipCards/cardJobs';
import { DEFAULT_PRINT } from '../../utils/membershipCardLayout';
import { cardStatus } from '../../utils/membershipCard';
import {
  buildMembersModel, buildAttendanceModel, buildActivitiesModel, buildFinanceModel, buildBoardModel,
} from '../../utils/reportModels';
import { downloadReportPdf } from '../../utils/reportRender';
import '../../styles/documents.css';

const DEFAULTS = {
  members: { status: '', paid: '', email: false, phone: false, signature: false },
  attendance: { activityId: '', markAttendance: true, attendedOnly: false, blankRows: 5, signature: true },
  activities: { activityId: '', from: '', to: '', attendeeNames: false, signature: false },
  finance: { from: '', to: '', kind: '', categoryId: '', counterparty: false, signature: true },
  board: { signatureColumn: false, signature: true },
  cards: { scope: 'active', sides: 'both' },
};

async function exportReport(type, options, { role, t, lang, paper, orientation, onProgress }) {
  const ctx = { t, lang };
  let model;
  if (type === 'members') model = buildMembersModel(await loadMembersData(role, options), options, ctx);
  if (type === 'attendance') model = buildAttendanceModel(await loadAttendanceData(role, options.activityId), options, ctx);
  if (type === 'activities') model = buildActivitiesModel(await loadActivitiesData(role, options), options, ctx);
  if (type === 'finance') model = buildFinanceModel(await loadFinanceData(role), options, ctx);
  if (type === 'board') model = buildBoardModel(await loadBoardData(role), options, ctx);
  await downloadReportPdf(model, { paper, orientation, onProgress });
  await logDocumentExport(type, paper, lang).catch((err) => console.error('export log failed', err));
}

/** البطاقات: نظام البطاقات القائم نفسه (تصميم، رموز، PDF، سجل التصدير)، مع إعدادات الطباعة المحفوظة. */
async function exportCards({ scope, sides }, { lang, paper, orientation, onProgress }) {
  const data = await fetchMembershipCards();
  const list = scope === 'active' ? data.members.filter((m) => cardStatus(m, data.season) === 'active') : data.members;
  if (!list.length) throw new Error('documents_empty');
  const tokens = {};
  for (let i = 0; i < list.length; i += 500) Object.assign(tokens, await fetchCardTokens(list.slice(i, i + 500).map((m) => m.id)));
  const jobs = list.map((m) => makeJob(m, { global: data.global, season: data.season, lang, token: tokens[m.id] }));
  if (jobs.some((j) => !j.url)) throw new Error('missing token');
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('iae:card-print') || '{}'); } catch { /* الإعدادات الافتراضية */ }
  const result = await downloadCardsPdf(jobs, { ...DEFAULT_PRINT, ...saved, paper, orientation }, sides, {
    onProgress, fileName: `iae-cards-${scope}-${sides}-${new Date().toISOString().slice(0, 10)}.pdf`,
  });
  await logCardExport(list.length, sides, scope === 'active' ? 'active' : 'all').catch((err) => console.error('export log failed', err));
  return result;
}

const ERRORS = { documents_forbidden: 'forbidden', documents_publish_first: 'publishFirst', documents_not_found: 'notFound', documents_empty: 'empty' };

export default function DocumentExportForm({ type, initial }) {
  const { t, i18n } = useTranslation();
  const role = useAuth().profile?.role;
  const [options, setOptions] = useState(() => ({ ...DEFAULTS[type], ...initial }));
  const [lang, setLang] = useState(() => String(i18n.resolvedLanguage || 'ar').slice(0, 2));
  const [paper, setPaper] = useState('a3');
  const [orientation, setOrientation] = useState('portrait');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState(null);
  const [activities, setActivities] = useState(null);
  const [categories, setCategories] = useState([]);
  const allowed = canExportDocument(type, role);

  useEffect(() => {
    if (!allowed) return;
    const fail = (err) => { console.error(err); setMessage({ error: true, text: t('documents.errors.failed') }); };
    if (type === 'attendance' || type === 'activities') loadActivitiesList(role).then(setActivities).catch(fail);
    if (type === 'finance') fetchCategories().then(setCategories).catch(fail);
  }, [type, role, allowed, t]);

  if (!allowed) return <p role="alert">{t('documents.errors.forbidden')}</p>;

  const set = (key, value) => { setOptions((o) => ({ ...o, [key]: value })); setMessage(null); };
  const field = (label, control) => <label className="doc-field"><span>{label}</span>{control}</label>;
  const select = (label, value, list, onChange) => field(label, (
    <select className="admin-select" value={value} onChange={(e) => onChange(e.target.value)}>
      {list.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  ));
  const check = (key, label) => (
    <label className="doc-check"><input type="checkbox" checked={!!options[key]} onChange={(e) => set(key, e.target.checked)} />{label}</label>
  );
  const date = (key, label) => field(label, <input type="date" className="admin-input" value={options[key]} onChange={(e) => set(key, e.target.value)} />);
  const o = (k) => t(`documents.options.${k}`);

  const generate = async () => {
    setBusy(t('documents.generating'));
    setMessage(null);
    const onProgress = (done, total) => setBusy(t('documents.progress', { done, total }));
    try {
      let missing = 0;
      if (type === 'cards') ({ missingImages: missing } = await exportCards(options, { lang, paper, orientation, onProgress }));
      else await exportReport(type, options, { role, t: i18n.getFixedT(lang), lang, paper, orientation, onProgress });
      setMessage({ text: missing ? t('mcards.missingImages', { count: missing }) : t('documents.done') });
    } catch (err) {
      console.error('document export failed', err);
      setMessage({ error: true, text: t(`documents.errors.${ERRORS[err?.message] || 'failed'}`) });
    } finally {
      setBusy('');
    }
  };

  const activityOptions = (activities || []).map((a) => [a.id, [a.title, a.date].filter(Boolean).join(' — ')]);

  return (
    <div className="doc-form">
      <div className="doc-grid">
        {select(t('documents.language'), lang, [['ar', 'العربية'], ['fr', 'Français'], ['en', 'English']], setLang)}
        {select(t('documents.paper'), paper, [['a3', 'A3'], ['a4', 'A4']], setPaper)}
        {select(o('orientation'), orientation, [['portrait', o('portrait')], ['landscape', o('landscape')]], setOrientation)}

        {type === 'members' && (
          <>
            {select(o('status'), options.status, [['', o('all')], ['active', t('documents.pdf.memberStatus.active')], ['inactive', t('documents.pdf.memberStatus.inactive')]], (v) => set('status', v))}
            {select(o('membership'), options.paid, [['', o('all')], ['paid', t('documents.pdf.paid')], ['unpaid', t('documents.pdf.unpaid')]], (v) => set('paid', v))}
          </>
        )}
        {type === 'attendance' && (
          <>
            {select(o('activity'), options.activityId, [['', o('chooseActivity')], ...activityOptions], (v) => set('activityId', v))}
            {field(o('blankRows'), <input type="number" className="admin-input" min="0" max="100" value={options.blankRows} onChange={(e) => set('blankRows', Math.min(100, Math.max(0, Math.floor(+e.target.value || 0))))} />)}
          </>
        )}
        {type === 'activities' && select(o('activity'), options.activityId, [['', o('summary')], ...activityOptions], (v) => set('activityId', v))}
        {((type === 'activities' && !options.activityId) || type === 'finance') && (
          <>{date('from', o('from'))}{date('to', o('to'))}</>
        )}
        {type === 'finance' && (
          <>
            {select(o('kind'), options.kind, [['', o('all')], ['income', t('documents.pdf.kinds.income')], ['expense', t('documents.pdf.kinds.expense')]], (v) => set('kind', v))}
            {select(o('category'), options.categoryId, [['', o('all')], ...categories.map((c) => [c.id, c.name])], (v) => set('categoryId', v))}
          </>
        )}
        {type === 'cards' && (
          <>
            {select(t('mcards.scope'), options.scope, [['active', t('mcards.scopes.active')], ['all', t('mcards.scopes.all')]], (v) => set('scope', v))}
            {select(t('mcards.sides'), options.sides, ['both', 'front', 'back'].map((s) => [s, t(`mcards.sideOptions.${s}`)]), (v) => set('sides', v))}
          </>
        )}
      </div>

      <div className="doc-checks">
        {type === 'members' && <>{check('email', o('email'))}{check('phone', o('phone'))}</>}
        {type === 'attendance' && <>{check('markAttendance', o('markAttendance'))}{check('attendedOnly', o('attendedOnly'))}</>}
        {type === 'activities' && options.activityId && ROLES_CONTENT.includes(role) && check('attendeeNames', o('attendeeNames'))}
        {type === 'finance' && check('counterparty', o('counterparty'))}
        {type === 'board' && check('signatureColumn', o('signatureColumn'))}
        {type !== 'cards' && check('signature', o('signature'))}
      </div>

      {type === 'cards' && <p className="admin-hint">{t('documents.cardsHint')} <Link to="/admin/membership-cards">{t('documents.cardsOpen')}</Link></p>}
      {(options.email || options.phone || options.counterparty) && <p className="doc-warning" role="note">{t('documents.sensitive')}</p>}

      <button type="button" className="admin-btn admin-btn-primary" disabled={!!busy || (type === 'attendance' && !options.activityId)} onClick={generate}>
        {busy || t('documents.generate')}
      </button>
      {message && <p className={message.error ? 'doc-warning' : 'admin-hint'} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
    </div>
  );
}
