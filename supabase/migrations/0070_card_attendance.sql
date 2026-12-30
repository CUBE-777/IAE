-- ============================================================
-- 0070_card_attendance.sql — تسجيل الحضور بمسح بطاقة العضوية المطبوعة
--
-- يضيف دالة واحدة فقط: admin_card_attendance(نشاط، رمز البطاقة، تأكيد). لا جداول ولا أعمدة جديدة، ولا يعدّل أي دالة أو
--   سياسة RLS قائمة. الرمز هو رمز البطاقة الدائم نفسه (0042/0069) المشفَّر في رابط /verify/:token؛ صفحة التحقق العامة كما هي.
--   الحضور يُكتب في activity_attendance (0041): حضور واحد لكل عضو في النشاط (المفتاح الأساسي).
-- الأمان: can_manage_content() فقط (كما في record_attendance)، والتحقق من الرمز داخل القاعدة عند المعاينة وعند التأكيد.
--   يشترط أن تكون بطاقة حضور النشاط منشورة ومفتوحة (48 ساعة). يشارك حدّ المسح 600/10 دقائق مع 0041.
-- يتطلب: 0041 و0042.   آمن لإعادة التشغيل.   الرجوع: supabase/rollback/0070_card_attendance_down.sql
-- ============================================================

begin;

do $$
begin
  if to_regprocedure('public.record_attendance(text)') is null then
    raise exception 'شغّل 0041_activity_attendance.sql أولاً';
  end if;
  if to_regprocedure('public.member_card_token_for(uuid,integer)') is null then
    raise exception 'شغّل 0042_member_card_permanent_token.sql أولاً';
  end if;
end $$;

create or replace function public.admin_card_attendance(p_activity_id uuid, p_card_token text, p_confirm boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_salt   text;
  v_hash   text;
  v_cnt    integer;
  v_m      public.members%rowtype;
  v_season text;
  v_at     timestamptz;
  v_result text := 'ready';
begin
  if auth.uid() is null or not coalesce(public.can_manage_content(), false) then
    raise exception 'غير مصرّح لك بهذه العملية';
  end if;

  select salt into v_salt from public.membership_throttle_secret where id = 1;
  v_hash := encode(sha256(convert_to(coalesce(v_salt, '') || ':attendance-scan:' || auth.uid()::text, 'utf8')), 'hex');
  perform pg_advisory_xact_lock(hashtextextended(v_hash, 0));
  select count(*) into v_cnt from public.member_activation_throttle
   where client_hash = v_hash and created_at > now() - interval '10 minutes';
  if v_cnt >= 600 then raise exception 'rate_limited'; end if;
  insert into public.member_activation_throttle (client_hash) values (v_hash);

  if not exists (select 1 from public.activity_attendance_cards c
                   join public.activities a on a.id = c.activity_id and a.deleted_at is null
                  where c.activity_id = p_activity_id and c.closed_at is null
                    and c.published_at > now() - interval '48 hours') then
    return jsonb_build_object('result', 'closed');
  end if;

  if p_card_token is null or p_card_token !~ '^[A-Za-z0-9_-]{22}$' then
    return jsonb_build_object('result', 'invalid');
  end if;

  select m.* into v_m
    from public.member_card_tokens t
    join public.members m on m.id = t.member_id
   where t.token_hash = encode(sha256(convert_to(p_card_token, 'utf8')), 'hex')
     and t.expires_at > now()
     and m.status = 'active'
     and m.deleted_at is null;
  if not found then
    return jsonb_build_object('result', 'invalid');
  end if;

  if coalesce(p_confirm, false) then
    insert into public.activity_attendance (activity_id, member_id, checked_by, method)
    values (p_activity_id, v_m.id, auth.uid(), 'scan')
    on conflict do nothing
    returning checked_in_at into v_at;
    if found then v_result := 'recorded'; end if;
  end if;

  if v_result <> 'recorded' then
    select x.checked_in_at into v_at from public.activity_attendance x
     where x.activity_id = p_activity_id and x.member_id = v_m.id;
    if found then v_result := 'already'; end if;
  end if;

  select nullif(btrim(value), '') into v_season from public.site_settings where key = 'current_season';

  return jsonb_build_object(
    'result', v_result,
    'checked_in_at', v_at,
    'member', jsonb_build_object(
      'id', v_m.id, 'full_name', v_m.full_name, 'photo_url', v_m.photo_url,
      'university', v_m.university, 'promotion', v_m.promotion,
      'season', v_season,
      'season_active', exists (select 1 from public.member_memberships mm where mm.member_id = v_m.id and mm.season = v_season)));
end;
$$;

revoke all on function public.admin_card_attendance(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.admin_card_attendance(uuid, text, boolean) to authenticated;

notify pgrst, 'reload schema';

commit;
