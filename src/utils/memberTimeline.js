/** سجل العضو الزمني من البيانات الموثقة فقط (لا أحداث مستنتجة). الأحدث أولًا. */
export function memberTimeline(member, detail) {
  const logs = detail?.logs || [];
  const history = detail?.history || [];
  const day = (v) => String(v || '').slice(0, 10);
  const paidDays = new Set(history.map((h) => day(h.paid_at)));
  const has = (action) => logs.some((l) => l.action === action);
  const events = [
    { key: 'created', at: member.created_at, type: 'created' },
    { key: 'rules', at: detail?.priv?.rules_accepted_at, type: 'rules' },
    ...history.map((h) => ({ key: `m-${h.id || h.season}`, at: h.paid_at, type: 'membership', season: h.season })),
    ...(detail?.cardRequests || []).map((r) => ({ key: `c-${r.id}`, at: r.created_at, type: 'card', status: r.status, note: r.status === 'rejected' ? r.review_note : '' })),
    // تسجيل الانخراط يظهر من جدول الانخراطات؛ لا نكرره من سجل التدقيق
    ...logs
      .filter((l) => !(l.action === 'ADMIN_RECORDED_MEMBERSHIP' && paidDays.has(day(l.created_at))))
      .map((l) => ({ key: `a-${l.id}`, at: l.created_at, type: 'audit', action: l.action, note: l.description, by: l.profiles?.full_name })),
  ];
  if (member.deleted_at && !has('ADMIN_DELETED_MEMBER')) events.push({ key: 'deleted', at: member.deleted_at, type: 'deleted' });
  return events.filter((e) => e.at).sort((a, b) => new Date(b.at) - new Date(a.at));
}
