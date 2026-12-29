import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Brain, Cpu, Code2, Bot, Lightbulb, MonitorSmartphone, Volume2, VolumeX } from 'lucide-react';
import { SUPPORTED_LANGUAGES, applyDocumentDirection, persistLanguage } from '../../i18n';
import { useAmbientSound } from '../../hooks/useAmbientSound';
import '../../styles/about-club.css';

const ICONS = [Brain, Cpu, Code2, Bot, Lightbulb, MonitorSmartphone];
const SECTIONS = ['hero', 'identity', 'domains', 'program', 'projects', 'vision'];
// املأ الفترة واليوم الدولي لكل نشاط (بنفس الترتيب) عند تأكيدها: { period: {ar,fr,en}, day: {ar,fr,en} }
const SCHEDULE = Array.from({ length: 12 }, () => ({}));

export default function AboutClub() {
  const { t, i18n } = useTranslation();
  const tr = (k, o) => t(`aboutClub.${k}`, o);
  const list = (k) => t(`aboutClub.${k}`, { returnObjects: true });
  const lang = i18n.language.slice(0, 2);
  const [active, setActive] = useState(0);
  const root = useRef(null);
  const sound = useAmbientSound();
  const acts = list('acts');

  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => { document.title = `${tr('nav')} | IAE`; }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const els = root.current.querySelectorAll('.ac-reveal');
    if (!('IntersectionObserver' in window)) return undefined;
    root.current.classList.add('ac-anim');
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { threshold: 0.08 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const go = (id) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(`ac-${id}`)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  };
  const titles = [tr('name'), tr('idT'), tr('domT'), tr('progT'), tr('projT'), tr('endT')];
  const info = SCHEDULE[active];
  const Sound = sound.playing ? Volume2 : VolumeX;

  return (
    <div className="ac" ref={root}>
      <header className="ac-bar">
        <Link to="/" className="ac-btn">{tr('back')}</Link>
        <div className="ac-tools">
          {SUPPORTED_LANGUAGES.map((l) => (
            <button type="button" key={l.code} className="ac-btn" aria-pressed={lang === l.code} onClick={() => { i18n.changeLanguage(l.code); applyDocumentDirection(l.code); persistLanguage(l.code); }}>{l.code.toUpperCase()}</button>
          ))}
          <button type="button" className="ac-btn" aria-pressed={sound.playing} aria-label={tr(sound.playing ? 'mute' : 'sound')} title={tr(sound.playing ? 'mute' : 'sound')} onClick={sound.toggle}><Sound size={16} /></button>
          {sound.playing && (
            <>
              <input type="range" min="0" max="1" step="0.05" value={sound.volume} aria-label={tr('vol')} onChange={(e) => sound.setVolume(Number(e.target.value))} />
              <label><input type="checkbox" checked={sound.fx} onChange={(e) => sound.setFx(e.target.checked)} /> {tr('fx')}</label>
            </>
          )}
        </div>
      </header>

      <nav className="ac-dots" aria-label={tr('hello')}>
        {SECTIONS.map((id, i) => <button type="button" key={id} aria-label={titles[i]} title={titles[i]} onClick={() => go(id)} />)}
      </nav>

      <section id="ac-hero" className="ac-hero">
        <img src="/logo.jpg" alt="IAE" />
        <h1>{tr('name')}</h1>
        <p>{tr('line')}</p>
        <button type="button" className="ac-btn ac-cta" onClick={() => go('identity')}>{tr('start')}</button>
      </section>

      <section id="ac-identity" className="ac-reveal">
        <h2>{tr('idT')}</h2>
        <div className="ac-rows">
          {['vision', 'mission', 'values'].map((k) => <div key={k}><h3>{tr(k)}</h3><p>{tr(`${k}D`)}</p></div>)}
        </div>
      </section>

      <section id="ac-domains" className="ac-reveal">
        <h2>{tr('domT')}</h2>
        <ul className="ac-grid">
          {list('doms').map((d, i) => { const Icon = ICONS[i]; return <li key={d.n}><Icon aria-hidden="true" /><h3>{d.n}</h3><p>{d.d}</p></li>; })}
        </ul>
      </section>

      <section id="ac-program" className="ac-reveal">
        <h2>{tr('progT')}</h2>
        <div className="ac-program">
          <ol>
            {acts.map((a, i) => (
              <li key={a.n} className={[i === 8 || i === 9 ? 'atlas' : '', i === 11 ? 'future' : ''].join(' ')}>
                <button type="button" aria-pressed={active === i} onClick={() => { setActive(i); sound.blip(); }}><b>{i + 1}</b><span>{a.n}</span></button>
              </li>
            ))}
          </ol>
          <article className="ac-detail" aria-live="polite" key={active}>
            <span className="ac-num" aria-hidden="true">{active + 1}</span>
            <h3>{acts[active].n}</h3>
            {(active === 8 || active === 9) && <p className="ac-tag">{tr('phase', { n: active - 7 })}</p>}
            {active === 11 && <p className="ac-tag">{tr('future')}</p>}
            <dl>
              <dt>{tr('goal')}</dt><dd>{acts[active].g}</dd>
              <dt>{tr('period')}</dt><dd>{info.period?.[lang] || (active === 11 ? tr('future') : tr('tba'))}</dd>
              {info.day && <><dt>{tr('day')}</dt><dd>{info.day[lang]}</dd></>}
            </dl>
          </article>
        </div>
      </section>

      <section id="ac-projects" className="ac-reveal">
        <h2>{tr('projT')}</h2>
        <p>{tr('projD')}</p>
        <div className="ac-atlas"><span aria-hidden="true">ⴰⵟⵍⴰⵙ</span><h3>{tr('atlasT')}</h3><p>{tr('atlasD')}</p></div>
      </section>

      <section id="ac-vision" className="ac-reveal">
        <h2>{tr('endT')}</h2>
        <ul className="ac-aims">{list('aims').map((a) => <li key={a}>{a}</li>)}</ul>
        <Link to="/#join" className="ac-btn ac-cta">{t('nav.join')}</Link>
      </section>
    </div>
  );
}
