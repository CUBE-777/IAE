-- رجوع 0070: يحذف دالة تسجيل الحضور ببطاقة العضوية فقط. سجلات الحضور المسجَّلة تبقى كما هي.
begin;
drop function if exists public.admin_card_attendance(uuid, text, boolean);
notify pgrst, 'reload schema';
commit;
