# تسجيل الحضور ببطاقة العضوية + شعار النادي مكان الصورة

## التطبيق (بهذا الترتيب)
1. في Supabase → SQL Editor نفّذ `supabase/migrations/0070_card_attendance.sql` (يتطلب 0041 و0042، وبطاقات العضوية 0069).
2. فك الضغط فوق جذر المشروع (استبدال بنفس المسارات)، ثم انشر الموقع.

الرجوع: `supabase/rollback/0070_card_attendance_down.sql` (لا يحذف أي سجل حضور).

## الاستعمال
الأنشطة ← «بطاقة الحضور» ← (نشر بطاقة الحضور إن لم تُنشر) ← تشغيل الكاميرا ← مسح البطاقة المطبوعة ← «تأكيد الحضور».

## الملفات
جديدة:
- supabase/migrations/0070_card_attendance.sql
- supabase/rollback/0070_card_attendance_down.sql
- src/services/supabase/cardAttendance.service.js

معدّلة:
- src/pages/admin/ActivityAttendanceModal.jsx
- src/pages/admin/AttendanceScanner.jsx
- src/utils/memberCardToken.js
- src/utils/membershipCardRender.js
- src/i18n/adminDict.data.js
