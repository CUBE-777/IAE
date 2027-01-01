/**
 * src/services/supabase/documents.service.js
 * جمع بيانات الوثائق عبر الخدمات القائمة وبعميل الجلسة نفسه، فتسري RLS ودوال SQL الأمنية كما هي.
 * الأعمدة المطلوبة فقط؛ البريد والهاتف لا يُجلبان أصلًا إلا عند طلبهما.
 */
import { supabase } from './client';
import { logAction } from './auth.service';
import { fetchBoardMembers } from './adminBoard.service';
import { fetchActivitiesAdmin } from './adminActivities.service';
import { getAttendanceRoster, getAttendanceCardsOverview } from './adminAttendance.service';
import { fetchMembershipSettings, fetchPaidMemberIds } from './membershipFlow.service';
import { assertDocumentAccess, canExportDocument } from '../../constants/documents';
import { ROLES_CONTENT } from '../../constants/roles';

const BATCH = 1000; // حدّ الصفوف الافتراضي في PostgREST: نقرأ على دفعات حتى لا تُقتطع المجاميع

async function fetchAll(makeQuery) {
  const out = [];
  for (let from = 0; ; from += BATCH) {
    const { data, error } = await makeQuery().range(from, from + BATCH - 1);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < BATCH) return out;
  }
}

const fetchMembers = (columns) => fetchAll(() => supabase.from('members').select(columns).is('deleted_at', null).order('id'));

export async function loadMembersData(role, { email, phone } = {}) {
  assertDocumentAccess('members', role);
  const columns = ['id,full_name,university,promotion,city,status,translations', email && 'email', phone && 'phone'].filter(Boolean).join(',');
  const [members, settings] = await Promise.all([fetchMembers(columns), fetchMembershipSettings()]);
  return { members, season: settings.season, paidIds: await fetchPaidMemberIds(settings.season) };
}

export async function loadBoardData(role) {
  assertDocumentAccess('board', role);
  return { board: await fetchBoardMembers() };
}

export async function loadActivitiesList(role) {
  if (!canExportDocument('activities', role) && !canExportDocument('attendance', role)) throw new Error('documents_forbidden');
  return fetchActivitiesAdmin();
}

/** قائمة الحضور من دالة 0041. إن لم تُنشر البطاقة: قائمة الأعضاء النشطين لمن يملك قراءتها فقط. */
async function rosterMembers(activityId, role) {
  const roster = await getAttendanceRoster(activityId);
  const canReadMembers = canExportDocument('members', role);
  if (!roster) {
    if (!canReadMembers) throw new Error('documents_publish_first');
    const members = await fetchMembers('id,full_name,promotion,status,translations');
    return members.filter((m) => m.status === 'active').sort((a, b) => a.full_name.localeCompare(b.full_name));
  }
  if (!canReadMembers) return roster.members;
  const latin = new Map((await fetchMembers('id,translations')).map((m) => [m.id, m.translations]));
  return roster.members.map((m) => ({ ...m, translations: latin.get(m.member_id) }));
}

export async function loadAttendanceData(role, activityId) {
  assertDocumentAccess('attendance', role);
  const activity = (await fetchActivitiesAdmin()).find((a) => a.id === activityId);
  if (!activity) throw new Error('documents_not_found');
  return { activity, members: await rosterMembers(activityId, role) };
}

export async function loadActivitiesData(role, { activityId, attendeeNames } = {}) {
  assertDocumentAccess('activities', role);
  const seesAttendance = ROLES_CONTENT.includes(role); // كما في صفحة الأنشطة: المستشار لا يرى الحضور
  const [activities, overview] = await Promise.all([fetchActivitiesAdmin(), seesAttendance ? getAttendanceCardsOverview() : null]);
  const attendees = seesAttendance && activityId && attendeeNames ? (await getAttendanceRoster(activityId))?.members || [] : null;
  return { activities, attendance: overview && new Map(overview.map((r) => [r.activity_id, r.attended])), attendees };
}

export async function loadFinanceData(role) {
  assertDocumentAccess('finance', role);
  const transactions = await fetchAll(() => supabase
    .from('budget_transactions')
    .select('id,kind,amount,tx_date,created_at,category_id,description,counterparty,status,budget_categories(name)')
    .order('tx_date')
    .order('id'));
  return { transactions };
}

export const logDocumentExport = (type, paper, lang) => logAction('ADMIN_EXPORTED_DOCUMENT', 'documents', null, `${type} / ${paper.toUpperCase()} / ${lang}`, { type, paper, lang });
