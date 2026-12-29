import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import NumberField from '../../components/membershipCards/NumberField';
import CardCanvas from '../../components/membershipCards/CardCanvas';
import { makeJob } from '../../components/membershipCards/cardJobs';
import {
  CARD_W, CARD_H, FIELDS, ICONS, MAX_ELEMENTS, MIN_QR_MM, SIDES, DEFAULT_DESIGN,
  sanitizeDesign, sanitizeElement, applyOverride, diffDesign, placedBox,
} from '../../utils/membershipCard';
import { saveCardDesign } from '../../services/supabase/membershipCards.service';
import { uploadImage } from '../../services/supabase/storage.service';

const NEW = {
  text: { type: 'text', w: 30, h: 6, size: 3, text: 'IAE' },
  field: { type: 'field', w: 30, h: 7, size: 2.8, field: 'name', showLabel: true },
  rect: { type: 'rect', w: 20, h: 6, fill: '#1e90ff', radius: 1 },
  ellipse: { type: 'ellipse', w: 10, h: 10, fill: '#1e90ff' },
  icon: { type: 'icon', w: 10, h: 10, icon: 'star', color: '#1e90ff' },
  image: { type: 'image', w: 14, h: 14 },
  photo: { type: 'photo', w: 20, h: 26, radius: 2 },
  qr: { type: 'qr', w: 22, h: 22 },
};

/** محرر القالب العام (member = null) أو تخصيص عضو واحد. */
export default function MembershipCardEditor({ member, sample, globalDesign, season, onSaved, onDirty }) {
  const { t, i18n } = useTranslation();
  const initial = useMemo(() => (member ? applyOverride(globalDesign, member.override) : sanitizeDesign(globalDesign || DEFAULT_DESIGN)), [member, globalDesign]);
  const [design, setDesign] = useState(initial);
  const [side, setSide] = useState('front');
  const [selected, setSelected] = useState('');
  const [lang, setLang] = useState(String(i18n.resolvedLanguage || 'ar').slice(0, 2));
  const [zoom, setZoom] = useState(2);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState([]);
  const stageRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => { setDesign(initial); setHistory([]); setSelected(''); }, [initial]);
  const dirty = JSON.stringify(design) !== JSON.stringify(initial);
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty, onDirty]);

  const who = member || sample;
  const job = useMemo(() => {
    if (who) return makeJob(who, { season, lang, design });
    const blank = { id: '', full_name: '', status: 'active', seasons: [], translations: {} };
    const j = makeJob(blank, { season, lang, design });
    j.data.values = Object.fromEntries(FIELDS.map((f) => [f, j.data.labels[`field_${f}`]]));
    return j;
  }, [who, season, lang, design]);

  const face = design[side];
  const current = face.elements.find((e) => e.id === selected);
  const mirrored = job.data.mirrored;
  const sizeMm = CARD_W * zoom; // zoom=1 ⇒ الحجم الفيزيائي (مم CSS)
  const pct = (v, total) => `${(v / total) * 100}%`;

  const change = (next) => { setHistory((h) => [...h.slice(-30), design]); setDesign(next); setMessage(''); };
  const setFace = (patch) => change({ ...design, [side]: { ...face, ...patch } });
  const update = (id, patch) => setFace({ elements: face.elements.map((e) => (e.id === id ? sanitizeElement({ ...e, ...patch }) : e)) });
  const patch = (p) => update(current.id, p);
  const add = (kind) => {
    if (face.elements.length >= MAX_ELEMENTS) return;
    const e = sanitizeElement({ ...NEW[kind], id: `${kind}-${Date.now().toString(36)}`, x: 30, y: 20 });
    setFace({ elements: [...face.elements, e] });
    setSelected(e.id);
  };
  const reorder = (step) => {
    const list = [...face.elements];
    const i = list.findIndex((e) => e.id === selected);
    const j = Math.max(0, Math.min(list.length - 1, i + step));
    [list[i], list[j]] = [list[j], list[i]];
    setFace({ elements: list });
  };
  const remove = () => { setFace({ elements: face.elements.filter((e) => e.id !== selected) }); setSelected(''); };

  // السحب وتغيير الحجم (بالمليمتر). في البطاقة العربية المعكوسة يُعكس اتجاه x عند الحفظ
  const startDrag = (ev, e, resize) => {
    ev.preventDefault();
    ev.stopPropagation();
    ev.currentTarget.setPointerCapture(ev.pointerId);
    ev.currentTarget.focus();
    setSelected(e.id);
    dragRef.current = { px: ev.clientX, py: ev.clientY, e, resize, before: design, side };
  };
  const onMove = (ev) => {
    const d = dragRef.current;
    if (!d) return;
    const k = stageRef.current.getBoundingClientRect().width / CARD_W;
    const dx = Math.round(((ev.clientX - d.px) / k) * 2) / 2;
    const dy = Math.round(((ev.clientY - d.py) / k) * 2) / 2;
    const flip = mirrored ? -1 : 1;
    let p;
    if (!d.resize) p = { x: d.e.x + dx * flip, y: d.e.y + dy };
    else if (d.e.type === 'qr') p = { w: d.e.w + Math.max(dx, dy), h: d.e.w + Math.max(dx, dy) };
    else p = { w: d.e.w + dx, h: d.e.h + dy, x: mirrored ? d.e.x - dx : d.e.x };
    d.moved = dx !== 0 || dy !== 0;
    setDesign({ ...d.before, [d.side]: { ...d.before[d.side], elements: d.before[d.side].elements.map((x) => (x.id === d.e.id ? sanitizeElement({ ...x, ...p }) : x)) } });
  };
  const endDrag = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (d?.moved) setHistory((h) => [...h.slice(-30), d.before]);
  };
  const onKey = (ev, e) => {
    const step = ev.shiftKey ? 2 : 0.5;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key];
    if (move) { ev.preventDefault(); update(e.id, { x: e.x + move[0] * (mirrored ? -1 : 1), y: e.y + move[1] }); }
    if (ev.key === 'Delete') remove();
  };

  const upload = async (file, apply) => {
    if (!file) return;
    setBusy(true);
    try { apply(await uploadImage(file, 'site/member-cards')); } catch (err) { setMessage(err.message); } finally { setBusy(false); }
  };

  const persist = async (value, done) => {
    setBusy(true);
    try {
      await saveCardDesign(member?.id || null, value);
      await onSaved();
      setMessage(t(done));
    } catch (err) {
      console.error(err);
      setMessage(t('mcards.saveFailed'));
    } finally {
      setBusy(false);
    }
  };
  const save = () => persist(member ? diffDesign(globalDesign, design) : sanitizeDesign(design), 'mcards.saved');
  const reset = () => { if (window.confirm(t(member ? 'mcards.confirmResetMember' : 'mcards.confirmResetGlobal'))) persist(null, 'mcards.saved'); };

  const num = (key, label, step = 0.5) => (
    <NumberField key={`${current.id}-${key}`} label={label} step={step} value={current[key] ?? 0}
      onCommit={(v) => patch(current.type === 'qr' && key === 'w' ? { w: v, h: v } : { [key]: v })} />
  );
  const colorInput = (label, value, onChange, clearable) => (
    <label>{label}
      <span className="mc-color">
        <input type="color" value={value || '#000000'} onChange={(e) => onChange(e.target.value)} />
        {clearable && value && <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => onChange('')}>{t('mcards.none')}</button>}
      </span>
    </label>
  );
  const choose = (label, value, options, onChange) => (
    <label>{label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
  const typeName = (e) => (e.type === 'field' ? t(`mcards.card.field_${e.field}`) : t(`mcards.types.${e.type}`));
  const isText = current && (current.type === 'text' || current.type === 'field');

  return (
    <div className="mc-editor">
      <div className="mc-toolbar">
        {SIDES.map((s) => (
          <button key={s} type="button" className={`admin-btn ${side === s ? 'admin-btn-primary' : 'admin-btn-ghost'}`} aria-pressed={side === s} onClick={() => { setSide(s); setSelected(''); }}>{t(`mcards.${s}`)}</button>
        ))}
        {choose(t('mcards.cardLanguage'), lang, [['ar', 'العربية'], ['fr', 'Français'], ['en', 'English']], setLang)}
        {choose(t('mcards.zoom'), zoom, [[1, t('mcards.actualSize')], [1.5, '150%'], [2, '200%'], [3, '300%']], (v) => setZoom(+v))}
        <button type="button" className="admin-btn admin-btn-ghost" disabled={!history.length} onClick={() => { setDesign(history[history.length - 1]); setHistory(history.slice(0, -1)); }}>{t('mcards.undo')}</button>
        <button type="button" className="admin-btn admin-btn-primary" disabled={busy || !dirty} onClick={save}>{t('mcards.save')}</button>
        <button type="button" className="admin-btn admin-btn-ghost" disabled={busy || (member ? !member.override : !globalDesign)} onClick={reset}>{t(member ? 'mcards.useGlobal' : 'mcards.useDefault')}</button>
      </div>
      {message && <p role="status">{message}</p>}

      <div className="mc-editor-grid">
        <div>
          <div className="mc-stage-scroll">
            <div ref={stageRef} className="mc-stage" dir="ltr" style={{ width: `${sizeMm}mm`, height: `${CARD_H * zoom}mm` }} onPointerDown={() => setSelected('')}>
              <CardCanvas job={job} side={side} width={(sizeMm / 25.4) * 96} label={t(`mcards.${side}`)} style={{ width: '100%', height: '100%' }} />
              {face.elements.filter((e) => !e.hidden).map((e) => {
                const b = placedBox(e, mirrored);
                return (
                  <div
                    key={e.id} role="button" tabIndex={0} aria-label={typeName(e)}
                    className={`mc-handle${selected === e.id ? ' selected' : ''}`}
                    style={{ left: pct(b.x, CARD_W), top: pct(b.y, CARD_H), width: pct(b.w, CARD_W), height: pct(b.h, CARD_H) }}
                    onPointerDown={(ev) => startDrag(ev, e, false)} onPointerMove={onMove} onPointerUp={endDrag} onPointerCancel={endDrag}
                    onKeyDown={(ev) => onKey(ev, e)} onFocus={() => setSelected(e.id)}
                  >
                    {selected === e.id && <span className="mc-resize" onPointerDown={(ev) => startDrag(ev, e, true)} onPointerMove={onMove} onPointerUp={(ev) => { ev.stopPropagation(); endDrag(); }} />}
                  </div>
                );
              })}
            </div>
          </div>
          <p className="mc-hint">{t('mcards.editorHint', { min: MIN_QR_MM })}</p>
          <div className="mc-toolbar">
            {Object.keys(NEW).map((k) => <button key={k} type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => add(k)}>+ {t(`mcards.types.${k}`)}</button>)}
          </div>
        </div>

        <div className="mc-panel">
          <fieldset>
            <legend>{t('mcards.background')}</legend>
            {colorInput(t('mcards.color'), face.bg.color, (v) => setFace({ bg: { ...face.bg, color: v } }))}
            {colorInput(t('mcards.color2'), face.bg.color2, (v) => setFace({ bg: { ...face.bg, color2: v } }), true)}
            <label>{t('mcards.image')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => upload(e.target.files[0], (url) => setFace({ bg: { ...face.bg, image: url } }))} /></label>
            {face.bg.image && <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => setFace({ bg: { ...face.bg, image: '' } })}>{t('mcards.removeImage')}</button>}
            <label className="mc-check"><input type="checkbox" checked={design.mirrorRtl} onChange={(e) => change({ ...design, mirrorRtl: e.target.checked })} />{t('mcards.mirrorRtl')}</label>
          </fieldset>

          <fieldset>
            <legend>{t('mcards.elements')}</legend>
            <ul className="mc-list">
              {face.elements.map((e) => (
                <li key={e.id}>
                  <input type="checkbox" checked={!e.hidden} aria-label={t('mcards.visible')} onChange={(ev) => update(e.id, { hidden: !ev.target.checked })} />
                  <button type="button" aria-pressed={selected === e.id} onClick={() => setSelected(e.id)}>{typeName(e)}{e.text ? `: ${e.text.slice(0, 18)}` : ''}</button>
                </li>
              ))}
            </ul>
          </fieldset>

          {current && (
            <fieldset>
              <legend>{typeName(current)}</legend>
              <div className="mc-nums">
                {num('x', 'X (mm)')}{num('y', 'Y (mm)')}{num('w', t('mcards.width'))}{current.type !== 'qr' && num('h', t('mcards.height'))}
              </div>
              {current.type === 'text' && (
                <label>{t('mcards.text')}<textarea rows={2} maxLength={300} value={current.text ?? job.data.labels[current.key] ?? ''} onChange={(e) => patch({ text: e.target.value, key: undefined })} /></label>
              )}
              {current.type === 'field' && (
                <>
                  {choose(t('mcards.field'), current.field, FIELDS.map((f) => [f, t(`mcards.card.field_${f}`)]), (v) => patch({ field: v }))}
                  <label className="mc-check"><input type="checkbox" checked={!!current.showLabel} onChange={(e) => patch({ showLabel: e.target.checked })} />{t('mcards.showLabel')}</label>
                </>
              )}
              {isText && (
                <>
                  <div className="mc-nums">{num('size', t('mcards.fontSize'), 0.1)}{num('lines', t('mcards.maxLines'), 1)}</div>
                  {choose(t('mcards.font'), current.font, [['sans', 'IBM Plex Sans Arabic'], ['latin', 'Inter'], ['mono', 'Monospace']], (v) => patch({ font: v }))}
                  {choose(t('mcards.weight'), current.weight, [400, 500, 600, 700].map((w) => [w, String(w)]), (v) => patch({ weight: +v }))}
                  {choose(t('mcards.align'), current.align, ['left', 'center', 'right'].map((a) => [a, t(`mcards.aligns.${a}`)]), (v) => patch({ align: v }))}
                </>
              )}
              {(isText || current.type === 'icon') && colorInput(t('mcards.color'), current.color, (v) => patch({ color: v }))}
              {current.type === 'icon' && choose(t('mcards.types.icon'), current.icon, ICONS.map((i) => [i, t(`mcards.icons.${i}`)]), (v) => patch({ icon: v }))}
              {current.type === 'image' && (
                <label>{t('mcards.image')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => upload(e.target.files[0], (url) => patch({ src: url }))} /></label>
              )}
              {current.type !== 'qr' && (
                <>
                  {colorInput(t('mcards.fill'), current.fill, (v) => patch({ fill: v }), true)}
                  {colorInput(t('mcards.border'), current.stroke, (v) => patch({ stroke: v }), true)}
                  <div className="mc-nums">{num('radius', t('mcards.radius'))}{num('opacity', t('mcards.opacity'), 0.05)}</div>
                </>
              )}
              <div className="mc-toolbar">
                <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => reorder(1)}>{t('mcards.forward')}</button>
                <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => reorder(-1)}>{t('mcards.backward')}</button>
                <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={remove}>{t('mcards.delete')}</button>
              </div>
            </fieldset>
          )}
        </div>
      </div>
    </div>
  );
}
