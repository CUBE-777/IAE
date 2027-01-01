import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AdminLayout from '../../layouts/AdminLayout';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import Modal from '../../components/admin/Modal';
import StateBox from '../../components/admin/StateBox';
import NumberField from '../../components/membershipCards/NumberField';
import CardCanvas from '../../components/membershipCards/CardCanvas';
import { makeJob, downloadCardsPdf } from '../../components/membershipCards/cardJobs';
import MembershipCardEditor from './MembershipCardEditor';
import { CARD_W, CARD_H, cardStatus, filterCards, memberName, membershipNumber } from '../../utils/membershipCard';
import { DEFAULT_PRINT, gridFor, planPages } from '../../utils/membershipCardLayout';
import { buildAlignmentTest } from '../../utils/membershipCardPdf';
import { fetchMembershipCards, fetchCardTokens, logCardExport, fetchCardExportHistory } from '../../services/supabase/membershipCards.service';
import '../../styles/membership-cards.css';

const PAGE = 24;
const PRINT_KEY = 'iae:card-print';
const LANGS = [['ar', 'العربية'], ['fr', 'Français'], ['en', 'English']];
const loadPrint = () => {
  try { return { ...DEFAULT_PRINT, ...JSON.parse(localStorage.getItem(PRINT_KEY) || '{}') }; } catch { return DEFAULT_PRINT; }
};

export default function MembershipCards() {
  const { t, i18n } = useTranslation();
  const uiLang = String(i18n.resolvedLanguage || 'ar').slice(0, 2);
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState('gallery');
  const [filters, setFilters] = useState({ query: '', status: '', role: '', year: '' });
  const [selected, setSelected] = useState(() => new Set());
  const [shown, setShown] = useState(PAGE);
  const [preview, setPreview] = useState(null);
  const [editing, setEditing] = useState(null); // member id | null = القالب العام
  const [lang, setLang] = useState(uiLang);
  const [print, setPrint] = useState(loadPrint);
  const [scope, setScope] = useState({ kind: 'all', value: '' });
  const [sides, setSides] = useState('both');
  const [pageNo, setPageNo] = useState(0);
  const [progress, setProgress] = useState('');
  const [notice, setNotice] = useState('');
  const [history, setHistory] = useState(null);
  const dirtyRef = useRef(false);
  const onDirty = useCallback((v) => { dirtyRef.current = v; }, []);

  const load = useCallback(async () => {
    try { setData(await fetchMembershipCards()); setFailed(false); } catch (err) { console.error(err); setFailed(true); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const warn = (e) => { if (dirtyRef.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  useEffect(() => { try { localStorage.setItem(PRINT_KEY, JSON.stringify(print)); } catch { /* اختياري */ } }, [print]);
  useEffect(() => { if (tab === 'history') fetchCardExportHistory().then(setHistory).catch(() => setHistory([])); }, [tab]);

  const members = useMemo(() => data?.members || [], [data]);
  const season = data?.season;
  const roles = useMemo(() => [...new Set(members.map((m) => m.board?.position || 'member'))], [members]);
  const years = useMemo(() => [...new Set(members.flatMap((m) => m.seasons || []))].sort().reverse(), [members]);
  const filtered = useMemo(() => filterCards(members, filters, season), [members, filters, season]);
  const jobs = useMemo(() => new Map(members.map((m) => [m.id, makeJob(m, { global: data?.global, season, lang })])), [members, data, season, lang]);

  const targets = useMemo(() => {
    if (scope.kind === 'selected') return members.filter((m) => selected.has(m.id));
    if (scope.kind === 'filtered') return filtered;
    if (scope.kind === 'active') return members.filter((m) => cardStatus(m, season) === 'active');
    if (scope.kind === 'role') return members.filter((m) => (m.board?.position || 'member') === scope.value);
    if (scope.kind === 'year') return members.filter((m) => (m.seasons || []).includes(scope.value));
    return members;
  }, [scope, members, selected, filtered, season]);

  const grid = gridFor(print);
  const pages = useMemo(() => (grid.perPage && targets.length ? planPages(targets.length, print, sides) : []), [grid.perPage, targets.length, print, sides]);
  const page = pages[Math.min(pageNo, pages.length - 1)];

  const go = (next, memberId = null) => {
    if (dirtyRef.current && !window.confirm(t('mcards.confirmLeave'))) return;
    dirtyRef.current = false;
    setEditing(memberId);
    setTab(next);
    setPreview(null);
  };
  const setFilter = (key, value) => { setFilters((f) => ({ ...f, [key]: value })); setShown(PAGE); };
  const toggle = (id) => setSelected((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const roleName = (r) => (r === 'member' ? t('mcards.card.member') : r);

  const openPreview = async (member) => {
    setPreview({ member });
    try {
      const tokens = await fetchCardTokens([member.id]);
      setPreview({ member, token: tokens[member.id] });
    } catch (err) { console.error(err); setPreview({ member, error: true }); }
  };
  const previewJob = useMemo(() => (preview ? makeJob(preview.member, { global: data?.global, season, lang, token: preview.token }) : null), [preview, data, season, lang]);

  const runExport = async (list, exportSides, scopeName) => {
    if (!list.length || progress) return;
    setNotice('');
    setProgress(t('mcards.generating'));
    try {
      const tokens = {};
      for (let i = 0; i < list.length; i += 500) Object.assign(tokens, await fetchCardTokens(list.slice(i, i + 500).map((m) => m.id)));
      const ready = list.map((m) => makeJob(m, { global: data.global, season, lang, token: tokens[m.id] }));
      if (ready.some((j) => !j.url)) throw new Error('missing token');
      const { missingImages } = await downloadCardsPdf(ready, print, exportSides, {
        onProgress: (done, total) => setProgress(t('mcards.progress', { done, total })),
        fileName: `iae-cards-${scopeName}-${exportSides}-${new Date().toISOString().slice(0, 10)}.pdf`,
      });
      setNotice(missingImages ? t('mcards.missingImages', { count: missingImages }) : t('mcards.exported', { count: list.length }));
      logCardExport(list.length, exportSides, scopeName).catch((err) => console.error('export log failed', err));
    } catch (err) {
      console.error(err);
      setNotice(t('mcards.exportFailed'));
    } finally {
      setProgress('');
    }
  };
  const testPrint = async () => {
    const { jsPDF } = await import('jspdf');
    buildAlignmentTest(jsPDF, print).save('iae-cards-alignment-test.pdf');
  };

  const select = (label, value, options, onChange) => (
    <label>{label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
  const setP = (key, value) => { setPrint((p) => ({ ...p, [key]: value })); setPageNo(0); };
  const numberP = (key, label, min, max, step) => (
    <NumberField label={label} min={min} max={max} step={step} value={print[key]} onCommit={(v) => setP(key, v)} />
  );
  const local = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const editingMember = members.find((m) => m.id === editing) || null;

  return (
    <AdminLayout>
      <AdminPageHeader title={t('mcards.title')} subtitle={t('mcards.subtitle')} />
      <div className="mc-toolbar" role="tablist">
        {['gallery', 'design', 'export', 'history'].map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={`admin-btn ${tab === k ? 'admin-btn-primary' : 'admin-btn-ghost'}`} onClick={() => go(k)}>{t(`mcards.tabs.${k}`)}</button>
        ))}
        {tab !== 'design' && tab !== 'history' && select(t('mcards.cardLanguage'), lang, LANGS, setLang)}
      </div>
      {notice && <p role="status" className="mc-notice">{notice}</p>}

      {!data && <StateBox>{t(failed ? 'mcards.loadFailed' : 'mcards.loading')}</StateBox>}

      {data && tab === 'gallery' && (
        <>
          <div className="mc-toolbar">
            <label>{t('mcards.search')}<input type="search" value={filters.query} onChange={(e) => setFilter('query', e.target.value)} /></label>
            {select(t('mcards.status'), filters.status, [['', t('mcards.all')], ...['active', 'unpaid', 'inactive'].map((s) => [s, t(`mcards.card.status_${s}`)])], (v) => setFilter('status', v))}
            {select(t('mcards.role'), filters.role, [['', t('mcards.all')], ...roles.map((r) => [r, roleName(r)])], (v) => setFilter('role', v))}
            {select(t('mcards.year'), filters.year, [['', t('mcards.all')], ...years.map((y) => [y, y])], (v) => setFilter('year', v))}
          </div>
          <div className="mc-toolbar">
            <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => setSelected(new Set([...selected, ...filtered.map((m) => m.id)]))}>{t('mcards.selectAll', { count: filtered.length })}</button>
            <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" disabled={!selected.size} onClick={() => setSelected(new Set())}>{t('mcards.clearSelection')}</button>
            <button type="button" className="admin-btn admin-btn-primary admin-btn-sm" disabled={!selected.size} onClick={() => { setScope({ kind: 'selected', value: '' }); go('export'); }}>{t('mcards.exportSelected', { count: selected.size })}</button>
          </div>
          {!filtered.length && <StateBox>{t('mcards.empty')}</StateBox>}
          <ul className="mc-gallery">
            {filtered.slice(0, shown).map((m) => (
              <li key={m.id}>
                <CardCanvas job={jobs.get(m.id)} width={300} label={memberName(m, lang)} />
                <label className="mc-check">
                  <input type="checkbox" checked={selected.has(m.id)} onChange={() => toggle(m.id)} />
                  <span><strong>{memberName(m, lang)}</strong> <bdi dir="ltr">{membershipNumber(m.id)}</bdi>{m.override ? ` · ${t('mcards.customized')}` : ''}</span>
                </label>
                <div className="mc-toolbar">
                  <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => openPreview(m)}>{t('mcards.preview')}</button>
                  <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => go('design', m.id)}>{t('mcards.customize')}</button>
                </div>
              </li>
            ))}
          </ul>
          {shown < filtered.length && <button type="button" className="admin-btn admin-btn-ghost" onClick={() => setShown(shown + PAGE)}>{t('mcards.more')}</button>}
        </>
      )}

      {data && tab === 'design' && (
        <>
          <p><strong>{editingMember ? t('mcards.individual', { name: editingMember.full_name }) : t('mcards.global')}</strong>
            {editingMember && <> <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => go('design')}>{t('mcards.global')}</button></>}
          </p>
          <MembershipCardEditor key={editing || 'global'} member={editingMember} sample={members[0]} globalDesign={data.global} season={season} onSaved={load} onDirty={onDirty} />
        </>
      )}

      {data && tab === 'export' && (
        <div className="mc-export">
          <div className="mc-panel">
            <fieldset>
              <legend>{t('mcards.what')}</legend>
              {select(t('mcards.scope'), scope.kind, ['all', 'selected', 'active', 'filtered', 'role', 'year'].map((k) => [k, t(`mcards.scopes.${k}`)]), (v) => { setScope({ kind: v, value: v === 'role' ? roles[0] || '' : v === 'year' ? years[0] || '' : '' }); setPageNo(0); })}
              {scope.kind === 'role' && select(t('mcards.role'), scope.value, roles.map((r) => [r, roleName(r)]), (v) => setScope({ kind: 'role', value: v }))}
              {scope.kind === 'year' && select(t('mcards.year'), scope.value, years.map((y) => [y, y]), (v) => setScope({ kind: 'year', value: v }))}
              {select(t('mcards.sides'), sides, ['both', 'front', 'back'].map((s) => [s, t(`mcards.sideOptions.${s}`)]), (v) => { setSides(v); setPageNo(0); })}
            </fieldset>
            <fieldset>
              <legend>{t('mcards.layout')}</legend>
              {select(t('documents.paper'), print.paper, [['a4', 'A4'], ['a3', 'A3']], (v) => setP('paper', v))}
              {select(t('mcards.orientation'), print.orientation, [['portrait', t('mcards.portrait')], ['landscape', t('mcards.landscape')]], (v) => setP('orientation', v))}
              {select(t('mcards.flip'), print.flip, [['long', t('mcards.flipLong')], ['short', t('mcards.flipShort')]], (v) => setP('flip', v))}
              <div className="mc-nums">
                {numberP('margin', t('mcards.margin'), 3, 30, 0.5)}{numberP('gap', t('mcards.gap'), 0, 20, 0.5)}
                {numberP('offsetX', t('mcards.offsetX'), -5, 5, 0.1)}{numberP('offsetY', t('mcards.offsetY'), -5, 5, 0.1)}
                {numberP('bleed', t('mcards.bleed'), 0, 3, 0.5)}
              </div>
              {select(t('mcards.quality'), print.dpi, [[300, '300 dpi'], [450, '450 dpi'], [600, '600 dpi']], (v) => setP('dpi', +v))}
              <label className="mc-check"><input type="checkbox" checked={print.cropMarks} onChange={(e) => setP('cropMarks', e.target.checked)} />{t('mcards.cropMarks')}</label>
              <button type="button" className="admin-btn admin-btn-ghost" disabled={!grid.perPage} onClick={testPrint}>{t('mcards.testPrint')}</button>
            </fieldset>
            <p className="mc-hint">{t(`mcards.printerHelp_${print.flip}`)}</p>
          </div>

          <div>
            <p>{t('mcards.summary', { cards: targets.length, pages: pages.length, perPage: grid.perPage })}</p>
            {local && <p className="mc-notice" role="alert">{t('mcards.localWarning')}</p>}
            <button type="button" className="admin-btn admin-btn-primary" disabled={!pages.length || !!progress} onClick={() => runExport(targets, sides, scope.kind)}>{progress || t('mcards.generate')}</button>
            {page && (
              <>
                <div className="mc-toolbar">
                  <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" disabled={pageNo <= 0} onClick={() => setPageNo(pageNo - 1)}>{t('mcards.previous')}</button>
                  <span>{t('mcards.pageOf', { page: Math.min(pageNo, pages.length - 1) + 1, total: pages.length })} — {t(`mcards.${page.side}`)}</span>
                  <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" disabled={pageNo >= pages.length - 1} onClick={() => setPageNo(pageNo + 1)}>{t('mcards.next')}</button>
                </div>
                <div className="mc-sheet" dir="ltr" style={{ aspectRatio: `${grid.page.w} / ${grid.page.h}` }}>
                  {page.cards.map((c) => (
                    <div key={c.index} className="mc-sheet-card" style={{ left: `${(c.x / grid.page.w) * 100}%`, top: `${(c.y / grid.page.h) * 100}%`, width: `${(CARD_W / grid.page.w) * 100}%`, height: `${(CARD_H / grid.page.h) * 100}%`, transform: `rotate(${c.rotate}deg)` }}>
                      <CardCanvas job={jobs.get(targets[c.index].id)} side={page.side} width={220} label={targets[c.index].full_name} style={{ width: '100%', height: '100%' }} />
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="mc-history">
          {history && !history.length && <StateBox>{t('mcards.noHistory')}</StateBox>}
          {!!history?.length && (
            <table>
              <thead><tr>{['date', 'by', 'count', 'sides', 'scope'].map((k) => <th key={k}>{t(`mcards.history.${k}`)}</th>)}</tr></thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td>{new Date(h.created_at).toLocaleString()}</td><td>{h.profiles?.full_name || '—'}</td><td>{h.metadata?.count}</td>
                    <td>{t(`mcards.sideOptions.${h.metadata?.sides || 'both'}`)}</td>
                    <td>{t(`mcards.scopes.${h.metadata?.scope}`, { defaultValue: h.metadata?.scope || '' })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {preview && (
        <Modal wide onClose={() => setPreview(null)}>
          <h3>{memberName(preview.member, lang)}</h3>
          {preview.error && <p role="alert">{t('mcards.exportFailed')}</p>}
          <div className="mc-faces" dir="ltr">
            <CardCanvas job={previewJob} side="front" width={360} label={t('mcards.front')} />
            <CardCanvas job={previewJob} side="back" width={360} label={t('mcards.back')} />
          </div>
          <div className="mc-toolbar">
            {['both', 'front', 'back'].map((s) => (
              <button key={s} type="button" className="admin-btn admin-btn-ghost" disabled={!!progress} onClick={() => runExport([preview.member], s, 'single')}>{t(`mcards.sideOptions.${s}`)} (PDF)</button>
            ))}
            <button type="button" className="admin-btn admin-btn-ghost" onClick={() => go('design', preview.member.id)}>{t('mcards.customize')}</button>
          </div>
          <p role="status">{progress || notice}</p>
        </Modal>
      )}
    </AdminLayout>
  );
}
