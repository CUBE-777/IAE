import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../layouts/AdminLayout';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import StateBox from '../../components/admin/StateBox';
import { fetchBoardMembers } from '../../services/supabase/adminBoard.service';
import { fetchMembershipSettings } from '../../services/supabase/membershipFlow.service';
import { badgeData, drawBadge, loadBadgeAssets } from '../../utils/boardBadge';
import { buildBadgesPdf } from '../../utils/boardBadgePdf';
import { compressImage } from '../../utils/imageCompress';
import { tr } from '../../i18n/adminDict';

const STORE = 'iae-board-badge-edits';
const readEdits = () => {
  try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
};
const toDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = reject;
  reader.readAsDataURL(blob);
});

/** مولّد شارات المكتب: التعديلات تخص الشارة فقط ولا تكتب في قاعدة البيانات. */
export default function BoardBadges() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(false);
  const [season, setSeason] = useState(null);
  const [selected, setSelected] = useState(null);
  const [included, setIncluded] = useState({});
  const [lang, setLang] = useState('fr');
  const [edits, setEdits] = useState(readEdits);
  const [photos, setPhotos] = useState({});
  const [progress, setProgress] = useState(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const canvasRef = useRef(null);

  const load = () => {
    setRows(null);
    setError(false);
    Promise.all([fetchBoardMembers(), fetchMembershipSettings().catch(() => ({}))])
      .then(([list, settings]) => {
        setSeason(settings.season || null);
        setRows(list);
        setSelected(list[0]?.id || null);
        setIncluded(Object.fromEntries(list.map((r) => [r.id, r.is_active !== false])));
      })
      .catch((err) => {
        console.error('board badges load failed', err);
        setError(true);
      });
  };
  useEffect(() => {
    document.title = tr('شارات أعضاء المكتب');
    load();
  }, []);

  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify(edits)); } catch { /* التخزين معطّل */ }
  }, [edits]);

  const dataFor = (row) => {
    const data = badgeData(row, lang, season, edits[row.id], window.location.origin);
    return photos[row.id] ? { ...data, photo: photos[row.id] } : data;
  };
  const row = rows?.find((r) => r.id === selected);
  const data = useMemo(() => (row ? dataFor(row) : null), [row, lang, season, edits, photos]);

  useEffect(() => {
    if (!data) return undefined;
    let stale = false;
    loadBadgeAssets(data).then((assets) => {
      if (stale || !canvasRef.current) return;
      drawBadge(canvasRef.current, data, lang, assets);
      setPhotoFailed(!!data.photo && !assets.photo);
    });
    return () => { stale = true; };
  }, [data, lang]);

  const edit = (key, value) => setEdits((e) => ({ ...e, [selected]: { ...e[selected], [key]: value } }));
  const reset = () => {
    setEdits(({ [selected]: _removed, ...rest }) => rest);
    setPhotos(({ [selected]: _removed, ...rest }) => rest);
  };
  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const id = selected;
    try {
      const url = await toDataUrl(await compressImage(file));
      setPhotos((p) => ({ ...p, [id]: url }));
    } catch (err) {
      console.error('badge photo failed', err);
      window.notify?.error(tr('تعذر قراءة الصورة'));
    }
  };

  const chosen = (rows || []).filter((r) => included[r.id]);

  const exportPdf = async (list, sheet, fileName) => {
    setProgress(0);
    try {
      const { pdf, missingPhotos } = await buildBadgesPdf(list.map((r) => ({ data: dataFor(r) })), lang, { sheet, onProgress: setProgress });
      pdf.save(fileName);
      if (missingPhotos.length) window.notify?.info(tr('تعذر تحميل صورة') + ': ' + missingPhotos.join(', '));
    } catch (err) {
      console.error('badge export failed', err);
      window.notify?.error(tr('تعذر إنشاء ملف PDF'));
    } finally {
      setProgress(null);
    }
  };
  const busy = progress !== null;

  const field = (key, label, value) => (
    <div className="admin-form-group">
      <label htmlFor={`badge_${key}`}>{label}</label>
      <input id={`badge_${key}`} className="admin-input" dir="auto" value={value} onChange={(e) => edit(key, e.target.value)} />
    </div>
  );

  return (
    <AdminLayout>
      <AdminPageHeader
        title={tr('شارات أعضاء المكتب')}
        subtitle={tr('التعديلات تخص الشارة فقط وتُحفظ في هذا المتصفح، ولا تغيّر بيانات الأعضاء')}
        actions={<Link className="admin-btn admin-btn-ghost" to="/admin/board">{tr('أعضاء المكتب')}</Link>}
      />
      <div className="admin-panel">
        <StateBox
          state={error ? 'error' : rows === null ? 'loading' : rows.length === 0 ? 'empty' : ''}
          emptyText={tr('لا يوجد أعضاء مكتب بعد.')}
          errorText={tr('تعذر تحميل أعضاء المكتب.')}
          onRetry={load}
        />
        {row && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'flex-start' }}>
            <div style={{ flex: '1 1 220px', minWidth: 0 }}>
              {rows.map((r) => (
                <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <input type="checkbox" aria-label={tr('تضمين في ملف A4') + ': ' + r.full_name} checked={!!included[r.id]} onChange={(e) => setIncluded((v) => ({ ...v, [r.id]: e.target.checked }))} />
                  <button type="button" className={`admin-btn admin-btn-sm ${r.id === selected ? 'admin-btn-primary' : 'admin-btn-ghost'}`} aria-pressed={r.id === selected} onClick={() => setSelected(r.id)}>{r.full_name}</button>
                </div>
              ))}
            </div>

            <div style={{ flex: '1 1 260px', minWidth: 0 }}>
              <div className="admin-form-group">
                <label htmlFor="badge_lang">{tr('لغة الشارة')}</label>
                <select id="badge_lang" className="admin-input" value={lang} onChange={(e) => setLang(e.target.value)}>
                  <option value="ar">{tr('العربية')}</option>
                  <option value="fr">Français</option>
                  <option value="en">English</option>
                </select>
              </div>
              {field(`name_${lang}`, tr('الاسم الكامل'), data.name)}
              {field(`position_${lang}`, tr('المنصب'), data.position)}
              {field('memberId', tr('رقم العضوية'), data.memberId)}
              {field('year', tr('السنة الجامعية'), data.year)}
              {field('qrUrl', tr('رابط التحقق (QR)'), data.qrUrl)}
              <div className="admin-form-group">
                <label htmlFor="badge_photo">{tr('الصورة الشخصية')}</label>
                <input id="badge_photo" type="file" accept="image/jpeg,image/png,image/webp" className="admin-input" onChange={pickPhoto} />
                {photoFailed && <p role="alert">{tr('تعذر تحميل صورة')}</p>}
              </div>
              <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={reset}>{tr('استرجاع البيانات الأصلية')}</button>
            </div>

            <div style={{ flex: '1 1 280px', maxWidth: 400 }}>
              <canvas ref={canvasRef} role="img" aria-label={tr('معاينة الشارة') + ': ' + data.name} style={{ width: '100%', height: 'auto', borderRadius: 12 }} />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                <button type="button" className="admin-btn admin-btn-primary" disabled={busy} onClick={() => exportPdf([row], false, `badge-${data.memberId.replace(/[^\w-]+/g, '_') || 'iae'}.pdf`)}>{tr('تنزيل هذه الشارة PDF')}</button>
                <button type="button" className="admin-btn admin-btn-ghost" disabled={busy || chosen.length === 0} onClick={() => exportPdf(chosen, true, 'iae-board-badges-A4.pdf')}>{tr('تنزيل المحدَّدين A4')} ({chosen.length})</button>
              </div>
              {busy && <p role="status">{tr('جاري إنشاء الملف...')} {progress}</p>}
              <p>{tr('عند الطباعة اختر الحجم الفعلي (100%).')}</p>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
