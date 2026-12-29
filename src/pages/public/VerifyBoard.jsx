import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { fetchPublicBoardMember } from '../../services/supabase/boardVerify.service';
import { translatePosition } from '../../utils/personTranslations';

/** التحقق العام من شارة عضو المكتب: يعرض السجل الحالي كما في صفحة "المكتب" العامة. */
export default function VerifyBoard() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    fetchPublicBoardMember(id)
      .then((m) => setState(m ? { status: 'valid', m } : { status: 'invalid' }))
      .catch(() => setState({ status: 'error' }));
  }, [id]);

  const { m, status } = state;
  const lang = i18n.language?.slice(0, 2) || 'ar';
  const name = m && ((lang !== 'ar' && m.translations?.name_latin) || m.full_name);
  const position = m && (lang === 'ar' ? m.position : m.translations?.[lang]?.position || translatePosition(m.position, lang));

  return (
    <main style={{ maxWidth: 420, margin: '0 auto', padding: '48px 20px', textAlign: 'center' }} role="status">
      <img src="/invite/seal.png" alt="IAE" width="96" height="96" />
      <h1 style={{ fontSize: '1.4rem' }}>{t(`verifyBoard.${status}`)}</h1>
      {m && (
        <>
          {m.photo_url && <img src={m.photo_url} alt={name} width="180" height="200" style={{ objectFit: 'cover', borderRadius: 12 }} />}
          <h2>{name}</h2>
          <p>{position}</p>
        </>
      )}
    </main>
  );
}
