import { useLayoutEffect, useMemo, useRef } from 'react';
import { PAGE_W, PAGE_H, FONTS, dirOf, textOf, fontFamilyFor, variableParts, prefersOneLine } from '../../pages/admin/certificateDesign';
import { qrSvgPath } from '../../utils/qr';
import { QR_DARK, QR_LIGHT } from '../member/QrImage';
import '../../styles/certificate-designer.css';

const PT_MM = 0.3528; // 1pt بالمليمتر

function QrSvg({ text }) {
  const qr = useMemo(() => {
    try { return qrSvgPath(text); } catch { return null; }
  }, [text]);
  if (!qr) return null;
  return (
    <svg viewBox={qr.viewBox} width="100%" height="100%" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <rect width={qr.size} height={qr.size} fill={QR_LIGHT} />
      <path d={qr.d} fill={QR_DARK} />
    </svg>
  );
}

/**
 * رسم عنصر واحد من التصميم — المصدر الوحيد للمعاينة (المصمّم) وللـ PDF، فيتطابقان.
 * vars: قيم المتغيّرات ({} = عرض {{var}} خامًا في التحرير؛ SAMPLE في المعاينة؛ قيم الشهادة الحقيقية في PDF).
 * qr: undefined = مساحة محجوزة (المصمّم) | { text } = QR حقيقي | { blank: true } = مربع أبيض (يُرسم QR المتجهي فوقه في PDF).
 */
/** أقل نسبة لتصغير النص عند الازدحام (لا نصغّر أكثر من ذلك حتى لا تضيع القراءة) */
const FIT_MIN_RATIO = 0.5;
const ONE_LINE_MIN_RATIO = 0.5;

/**
 * نص يتكيّف مع مربعه: لا يتغيّر شيء إن كان النص يتّسع (التصاميم الحالية كما هي)، وإلا يُصغَّر تدريجيًا.
 * الاسم (وكل نص يحوي {{recipient_name}}) يفضّل سطرًا واحدًا: يُصغَّر حتى 50% قبل أن يُسمح له بالالتفاف إلى سطرين (وتبقى 50% حدًّا أدنى).
 * القياس مباشر على عنصر DOM (بلا state) ويُعاد بعد تحميل الخطوط، فيطابق ما يلتقطه PDF.
 */
function FitText({ className, dir, lang, style, sizePx, oneLine, boxKey, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || !(sizePx > 0)) return undefined;
    let alive = true;
    const over = (slack) => node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight * slack + 1;
    const fit = () => {
      if (!alive) return;
      node.style.whiteSpace = '';
      node.style.fontSize = `${sizePx}px`;
      // الاسم الملتفّ إلى سطرين يُعتبر «لا يتّسع» حتى لو دخل الهامش الرأسي، فيُجرَّب سطر واحد أصغر أولًا
      const wraps = oneLine && node.scrollHeight > sizePx * 1.25 * 1.5;
      if (!over(1.2) && !wraps) return; // يتّسع: لا تغيير
      let size = sizePx;
      if (oneLine) {
        node.style.whiteSpace = 'nowrap';
        while (size > sizePx * ONE_LINE_MIN_RATIO && node.scrollWidth > node.clientWidth + 1) {
          size = Math.max(sizePx * ONE_LINE_MIN_RATIO, size * 0.97);
          node.style.fontSize = `${size}px`;
        }
        if (node.scrollWidth <= node.clientWidth + 1) return; // سطر واحد بعد التصغير
        node.style.whiteSpace = ''; // لا يتّسع في سطر: التفاف إلى سطرين، ونبدأ من الحجم الأصلي
        size = sizePx;
        node.style.fontSize = `${size}px`;
      }
      while (size > sizePx * FIT_MIN_RATIO && over(1.2)) {
        size = Math.max(sizePx * FIT_MIN_RATIO, size * 0.97);
        node.style.fontSize = `${size}px`;
      }
    };
    fit();
    const ready = document.fonts?.ready;
    if (ready && typeof ready.then === 'function') ready.then(fit, () => {});
    return () => { alive = false; };
  }, [sizePx, oneLine, boxKey, lang, children]);
  // .cd-text حاوية flex عمودية: كل ابن مباشر يصير عنصرًا مستقلًا، فنلفّ النص والـ <bdi> في عنصر واحد ليبقى في سطر واحد
  return <div ref={ref} className={className} dir={dir} lang={lang} style={style}><span style={{ display: 'block' }}>{children}</span></div>;
}

/** يستبدل {{var}} بقيمها داخل <bdi> فيُعزل اتجاه كل قيمة (اسم لاتيني داخل جملة عربية وبالعكس) فلا تتبعثر علامات الترقيم والأرقام */
function renderVars(text, vars) {
  return variableParts(text, vars || {}).map((part, i) => (part.isVar ? <bdi key={i}>{part.value}</bdi> : part.value));
}

export function ElementBody({ el, lang, vars, scale, qr }) {
  if (el.type === 'text') {
    const raw = textOf(el, lang);
    return (
      <FitText
        className="cd-text"
        dir={dirOf(lang)}
        lang={lang}
        sizePx={el.size * PT_MM * scale}
        oneLine={prefersOneLine(raw)}
        boxKey={`${el.w}x${el.h}x${raw}x${scale}`}
        style={{
          fontFamily: fontFamilyFor(el.font, lang),
          fontSize: `${el.size * PT_MM * scale}px`,
          color: el.color,
          textAlign: el.align,
          fontWeight: el.bold ? 700 : 400,
          // الخط المائل لا يصحّ للعربية (يشوّه الاتصال بين الحروف)
          fontStyle: el.italic && lang !== 'ar' ? 'italic' : 'normal',
          // توازن السطرين فلا تبقى كلمة يتيمة (يتجاهله المتصفح القديم دون ضرر)
          ...(prefersOneLine(raw) ? { textWrap: 'balance' } : {}),
        }}
      >
        {renderVars(raw, vars)}
      </FitText>
    );
  }
  if (el.type === 'image') {
    return <img src={el.src} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: el.fit, opacity: el.opacity }} />;
  }
  if (el.type === 'shape') {
    const sw = el.strokeWidth * scale;
    const style = { width: '100%', height: '100%', boxSizing: 'border-box', opacity: el.opacity, background: el.fill };
    if (el.shape !== 'line' && sw > 0) style.border = `${sw}px solid ${el.stroke}`;
    if (el.shape === 'ellipse') style.borderRadius = '50%';
    return <div style={style} />;
  }
  if (qr?.text) return <QrSvg text={qr.text} />;
  if (qr?.blank) return <div style={{ width: '100%', height: '100%', background: QR_LIGHT }} />;
  return <div className="cd-qr" aria-hidden="true" />;
}

/** صفحة شهادة ثابتة (بلا تفاعل) بمقياس px/mm. تُستعمل لتصوير PDF بقيم حقيقية. */
export default function CertificatePage({ design, lang, vars, qr, scale }) {
  return (
    <div
      className="cd-page is-preview"
      style={{ width: PAGE_W * scale, height: PAGE_H * scale, background: design.background.color, boxShadow: 'none' }}
    >
      {design.elements.map((el) => (el.hidden ? null : (
        <div
          key={el.id}
          className={`cd-el cd-el-${el.type}`}
          style={{ left: el.x * scale, top: el.y * scale, width: el.w * scale, height: el.h * scale, pointerEvents: 'none' }}
        >
          <ElementBody el={el} lang={lang} vars={vars} scale={scale} qr={qr} />
        </div>
      )))}
    </div>
  );
}
