import { supabase } from './client';

/**
 * مسح بطاقة العضوية المطبوعة (0070). confirm=false: معاينة العضو فقط؛ confirm=true: تسجيل حضوره في هذا النشاط.
 * { result: 'ready'|'recorded'|'already'|'invalid'|'closed', member?, checked_in_at? }
 */
export async function cardAttendance(activityId, cardToken, confirm = false) {
  const { data, error } = await supabase.rpc('admin_card_attendance', {
    p_activity_id: activityId, p_card_token: String(cardToken || ''), p_confirm: !!confirm,
  });
  if (error) throw error;
  return data || { result: 'invalid' };
}
