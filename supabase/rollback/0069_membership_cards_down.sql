-- يحذف نظام البطاقات المطبوعة (تصاميم البطاقات تُفقد). رموز QR وصفحة التحقق (0040/0042) لا تتأثر.
begin;
drop function if exists public.get_my_membership_card();
drop function if exists public.admin_log_card_export(integer, text, text);
drop function if exists public.admin_save_member_card_design(uuid, jsonb);
drop function if exists public.admin_member_card_tokens(uuid[]);
drop function if exists public.admin_list_membership_cards();
drop function if exists public.member_card_ensure_token(uuid);
drop function if exists public.member_card_fields(uuid);
drop table if exists public.member_card_designs;
notify pgrst, 'reload schema';
commit;
