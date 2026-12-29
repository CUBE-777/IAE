import i18n from '../../i18n';
import { applyOverride, cardValues, CARD_W, CARD_H } from '../../utils/membershipCard';
import { drawSide, ensureFonts } from '../../utils/membershipCardRender';
import { buildCardsPdf } from '../../utils/membershipCardPdf';
import { verifyUrl } from '../../utils/memberCardToken';

const LABEL_KEYS = ['cardTitle', 'notice', 'scan', 'member', 'status_active', 'status_unpaid', 'status_inactive',
  'field_name', 'field_number', 'field_role', 'field_track', 'field_university', 'field_promotion', 'field_season', 'field_status', 'field_joined'];

export function cardLabels(lang) {
  const t = i18n.getFixedT(lang);
  return Object.fromEntries(LABEL_KEYS.map((k) => [k, t(`mcards.card.${k}`)]));
}

/** «مهمة» بطاقة: تصميم العضو + بياناته بلغة البطاقة + رابط التحقق. */
export function makeJob(member, { global, season, lang, token, design }) {
  const d = design || applyOverride(global, member.override);
  const labels = cardLabels(lang);
  return {
    key: member.id,
    design: d,
    url: token ? verifyUrl(window.location.origin, token) : '',
    data: {
      labels,
      values: cardValues(member, season, lang, labels),
      photoUrl: member.photo_url || '',
      url: token ? verifyUrl(window.location.origin, token) : `${window.location.origin}/verify/preview-only`,
      mirrored: lang === 'ar' && d.mirrorRtl,
    },
  };
}

const rotate180 = (src) => {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d');
  ctx.translate(out.width, out.height);
  ctx.rotate(Math.PI);
  ctx.drawImage(src, 0, 0);
  return out;
};

/** يولّد PDF وينزّله. يُرجع { missingImages }. */
export async function downloadCardsPdf(jobs, options, sides, { onProgress, fileName } = {}) {
  const [{ jsPDF }] = await Promise.all([import('jspdf'), ensureFonts()]);
  const k = (options.dpi || 450) / 25.4;
  const canvas = document.createElement('canvas');
  const cache = new Map();
  let missingImages = 0;

  const renderImage = async (job, side, rotate, bleed) => {
    const s = job.design[side];
    // الأوجه المتطابقة (الظهر الموحّد مثلًا) تُرسم مرة واحدة ويُعاد استعمالها في الملف
    const used = s.elements.map((e) => (e.type === 'field' ? job.data.values[e.field] : e.type === 'photo' ? [job.data.photoUrl, job.data.values.name] : ''));
    const key = JSON.stringify([s, used, job.data.mirrored, job.data.labels.cardTitle, rotate, bleed]);
    if (!cache.has(key)) {
      missingImages += await drawSide(canvas, s, job.data, k, { bleed, skipQr: true });
      const source = rotate === 180 ? rotate180(canvas) : canvas;
      cache.set(key, { data: source.toDataURL('image/jpeg', 0.93), format: 'JPEG', alias: `card${cache.size}` });
      await new Promise((r) => setTimeout(r, 0)); // إبقاء الواجهة متجاوبة مع القوائم الكبيرة
    }
    return cache.get(key);
  };

  const pdf = await buildCardsPdf({ jsPDF, cards: jobs, options, sides, renderImage, onProgress });
  pdf.setProperties({ title: `IAE membership cards ${CARD_W}x${CARD_H}mm` });
  pdf.viewerPreferences({ PrintScaling: 'None' });
  pdf.save(fileName || 'iae-membership-cards.pdf');
  return { missingImages };
}
