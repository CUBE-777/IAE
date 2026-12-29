import { useEffect, useRef, useState } from 'react';
import { CARD_W } from '../../utils/membershipCard';
import { drawSide, ensureFonts } from '../../utils/membershipCardRender';

/** معاينة وجه بطاقة. تُرسم عند ظهورها في الشاشة فقط (معرض الأعضاء الكبير). */
export default function CardCanvas({ job, side = 'front', width = 320, label, style }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!window.IntersectionObserver) { setVisible(true); return undefined; }
    const io = new IntersectionObserver((entries) => { if (entries[0].isIntersecting) { setVisible(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    let alive = true;
    (async () => {
      await ensureFonts();
      const off = document.createElement('canvas');
      await drawSide(off, job.design[side], job.data, (width * Math.min(window.devicePixelRatio || 1, 2)) / CARD_W);
      if (!alive || !ref.current) return;
      ref.current.width = off.width;
      ref.current.height = off.height;
      ref.current.getContext('2d').drawImage(off, 0, 0);
    })().catch((err) => console.error('card preview failed', err));
    return () => { alive = false; };
  }, [visible, job, side, width]);

  return <canvas ref={ref} className="mc-canvas" style={style} role="img" aria-label={label} />;
}
