import { supabase } from './client';

/** أعمدة عامة فقط (المتاحة أصلًا للزائر)؛ عضو غير نشط أو محذوف أو معرّف غير صالح = null */
export async function fetchPublicBoardMember(id) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  const { data, error } = await supabase
    .from('board_members')
    .select('full_name, position, photo_url, translations')
    .eq('id', id)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw error;
  return data;
}
