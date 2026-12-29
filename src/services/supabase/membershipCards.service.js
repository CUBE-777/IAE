import { supabase } from './client';

async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

/** { season, global, members[] } — للإدارة (can_manage_member_system). */
export const fetchMembershipCards = () => rpc('admin_list_membership_cards');
export const fetchCardTokens = (ids) => rpc('admin_member_card_tokens', { p_ids: ids });
export const saveCardDesign = (memberId, design) => rpc('admin_save_member_card_design', { p_member: memberId, p_design: design });
export const logCardExport = (count, sides, scope) => rpc('admin_log_card_export', { p_count: count, p_sides: sides, p_scope: scope });
/** { season, global, member, token } — بطاقة العضو الحالي فقط. */
export const fetchMyMembershipCard = () => rpc('get_my_membership_card');

export async function fetchCardExportHistory() {
  const { data, error } = await supabase
    .from('audit_logs')
    .select('id, created_at, metadata, profiles(full_name)')
    .eq('action', 'ADMIN_EXPORTED_CARDS')
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw error;
  return data || [];
}
