import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import CardCanvas from './CardCanvas';
import { makeJob, downloadCardsPdf } from './cardJobs';
import { DEFAULT_PRINT } from '../../utils/membershipCardLayout';
import { fetchMyMembershipCard } from '../../services/supabase/membershipCards.service';
import '../../styles/membership-cards.css';

/** بطاقة العضو نفسه: معاينة وتنزيل فقط (لا تعديل). */
export default function MyMembershipCard() {
  const { t, i18n } = useTranslation();
  const lang = String(i18n.resolvedLanguage || i18n.language || 'ar').slice(0, 2);
  const [job, setJob] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchMyMembershipCard().then((d) => alive && setData(d)).catch((err) => { console.error(err); if (alive) setError('mcards.my.unavailable'); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (data) setJob(makeJob(data.member, { global: data.global, season: data.season, lang, token: data.token }));
  }, [data, lang]);

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      // يُعاد الجلب لحظة التنزيل: قد يكون العضو غيّر رمزه من هذه الصفحة
      const d = await fetchMyMembershipCard();
      setData(d);
      await downloadCardsPdf([makeJob(d.member, { global: d.global, season: d.season, lang, token: d.token })], DEFAULT_PRINT, 'both', { fileName: 'iae-my-membership-card.pdf' });
    } catch (err) {
      console.error(err);
      setError('mcards.exportFailed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mc-my" aria-labelledby="mc-my-title">
      <h3 id="mc-my-title">{t('mcards.my.title')}</h3>
      {error && <p className="mf-hint" role="alert">{t(error)}</p>}
      {job && (
        <>
          <div className="mc-my-faces">
            <CardCanvas job={job} side="front" label={t('mcards.front')} />
            <CardCanvas job={job} side="back" label={t('mcards.back')} />
          </div>
          <button type="button" className="btn btn-gold member-id-btn" onClick={download} disabled={busy}>
            <Download size={18} aria-hidden="true" /> {busy ? t('mcards.generating') : t('mcards.my.download')}
          </button>
          <p className="mf-hint">{t('mcards.my.hint')}</p>
        </>
      )}
    </section>
  );
}
