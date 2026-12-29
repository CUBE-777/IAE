-- ============================================================
-- 0069_membership_cards.sql — نظام بطاقات العضوية المطبوعة
--
-- يضيف جدولًا واحدًا فقط (تصاميم البطاقة: القالب العام + تخصيص كل عضو) ودوالًا تقرأ من members / board_members /
-- member_memberships الموجودة. لا سجلات أعضاء مكررة. رمز QR هو الرمز الثابت نفسه (0042) وصفحة /verify/:token نفسها.
-- الصلاحيات: كل دوال الإدارة = can_manage_member_system()؛ العضو يقرأ بطاقته فقط عبر get_my_membership_card().
-- يتطلب: 0009 و0014 و0035 و0042.   آمن لإعادة التشغيل.   الرجوع: supabase/rollback/0069_membership_cards_down.sql
-- ============================================================

begin;

do $$
begin
  if to_regprocedure('public.member_card_token_for(uuid,integer)') is null then
    raise exception 'شغّل 0042_member_card_permanent_token.sql أولاً';
  end if;
  if to_regprocedure('public.can_manage_member_system()') is null then
    raise exception 'شغّل 0035_member_accounts.sql أولاً';
  end if;
end $$;

create table if not exists public.member_card_designs (
  id         uuid primary key default gen_random_uuid(),
  member_id  uuid references public.members(id) on delete cascade,   -- null = القالب العام
  design     jsonb not null check (jsonb_typeof(design) = 'object' and pg_column_size(design) <= 60000),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
create unique index if not exists uq_member_card_designs_owner
  on public.member_card_designs ((coalesce(member_id, '00000000-0000-0000-0000-000000000000'::uuid)));

-- مغلق: الوصول عبر الدوال فقط
alter table public.member_card_designs enable row level security;
revoke all on table public.member_card_designs from public, anon, authenticated;

-- حقول البطاقة المسموحة فقط (لا بريد ولا هاتف ولا مدينة ولا عمر) — داخلية
create or replace function public.member_card_fields(p_member uuid)
returns jsonb
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', m.id,
    'full_name', m.full_name,
    'photo_url', m.photo_url,
    'university', m.university,
    'promotion', m.promotion,
    'track', m.track,
    'translations', m.translations,
    'status', m.status,
    'board', (select jsonb_build_object('position', b.position, 'translations', b.translations)
                from public.board_members b
               where b.member_id = m.id and b.is_active
               order by b.sort_order, b.created_at limit 1),
    'seasons', coalesce((select jsonb_agg(mm.season order by mm.season desc)
                           from public.member_memberships mm where mm.member_id = m.id), '[]'::jsonb),
    'joined', coalesce((select min(mm.paid_at) from public.member_memberships mm where mm.member_id = m.id),
                       m.created_at::date)
  )
  from public.members m
  where m.id = p_member and m.deleted_at is null;
$$;

-- يسجّل بصمة الرمز الثابت (نفس اشتقاق 0042، فلا يتغيّر رمز العضو ولا يبطل ما لديه) — داخلية
create or replace function public.member_card_ensure_token(p_member uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_epoch integer;
  v_token text;
begin
  perform pg_advisory_xact_lock(hashtextextended('member-card-issue:' || p_member::text, 0));
  insert into public.member_card_epoch (member_id) values (p_member) on conflict (member_id) do nothing;
  select epoch into v_epoch from public.member_card_epoch where member_id = p_member;
  v_token := public.member_card_token_for(p_member, v_epoch);
  insert into public.member_card_tokens (token_hash, member_id, expires_at)
  values (encode(sha256(convert_to(v_token, 'utf8')), 'hex'), p_member, 'infinity'::timestamptz)
  on conflict (token_hash) do update set expires_at = 'infinity'::timestamptz;
  return v_token;
end;
$$;

create or replace function public.admin_list_membership_cards()
returns jsonb
language plpgsql
security definer
stable
set search_path = public, pg_temp
as $$
begin
  if not coalesce(public.can_manage_member_system(), false) then
    raise exception 'غير مصرّح لك بهذه العملية';
  end if;
  return jsonb_build_object(
    'season', (select nullif(btrim(value), '') from public.site_settings where key = 'current_season'),
    'global', (select design from public.member_card_designs where member_id is null),
    'members', coalesce((
      select jsonb_agg(public.member_card_fields(m.id) || jsonb_build_object('override', d.design)
                       order by m.full_name, m.id)
        from public.members m
        left join public.member_card_designs d on d.member_id = m.id
       where m.deleted_at is null), '[]'::jsonb)
  );
end;
$$;

-- رموز التحقق للأعضاء المختارين (تُطلب عند المعاينة/التصدير فقط)
create or replace function public.admin_member_card_tokens(p_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id  uuid;
  v_out jsonb := '{}'::jsonb;
begin
  if not coalesce(public.can_manage_member_system(), false) then
    raise exception 'غير مصرّح لك بهذه العملية';
  end if;
  if coalesce(array_length(p_ids, 1), 0) > 2000 then
    raise exception 'too_many_members';
  end if;
  -- ترتيب ثابت للأقفال يمنع التشابك بين تصديرين متزامنين
  for v_id in select id from public.members where id = any(p_ids) and deleted_at is null order by id loop
    v_out := v_out || jsonb_build_object(v_id::text, public.member_card_ensure_token(v_id));
  end loop;
  return v_out;
end;
$$;

-- p_member = null → القالب العام. p_design = null → حذف (العودة للافتراضي / للقالب العام)
create or replace function public.admin_save_member_card_design(p_member uuid, p_design jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not coalesce(public.can_manage_member_system(), false) then
    raise exception 'غير مصرّح لك بهذه العملية';
  end if;
  if p_member is not null and not exists (select 1 from public.members where id = p_member and deleted_at is null) then
    raise exception 'member_not_found';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('member-card-design:' || coalesce(p_member::text, 'global'), 0));
  delete from public.member_card_designs where member_id is not distinct from p_member;
  if p_design is not null then
    insert into public.member_card_designs (member_id, design, updated_by) values (p_member, p_design, auth.uid());
  end if;

  insert into public.audit_logs (user_id, action, entity_type, entity_id, description)
  values (auth.uid(),
          case when p_design is null then 'ADMIN_RESET_CARD_DESIGN' else 'ADMIN_SAVED_CARD_DESIGN' end,
          'members', p_member,
          case when p_member is null then 'القالب العام لبطاقة العضوية' else 'تخصيص بطاقة عضو' end);
end;
$$;

-- سجل التصدير: في audit_logs الموجود (لا جدول جديد)
create or replace function public.admin_log_card_export(p_count integer, p_sides text, p_scope text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not coalesce(public.can_manage_member_system(), false) then
    raise exception 'غير مصرّح لك بهذه العملية';
  end if;
  insert into public.audit_logs (user_id, action, entity_type, description, metadata)
  values (auth.uid(), 'ADMIN_EXPORTED_CARDS', 'members', 'تصدير بطاقات العضوية',
          jsonb_build_object('count', greatest(coalesce(p_count, 0), 0),
                             'sides', left(coalesce(p_sides, ''), 10),
                             'scope', left(coalesce(p_scope, ''), 60)));
end;
$$;

-- بطاقتي (العضو النشط المصادق فقط، ولا معامل: لا يمكن طلب بطاقة غيره)
create or replace function public.get_my_membership_card()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid := public.current_member_id();
begin
  if auth.uid() is null or v_id is null
     or not exists (select 1 from public.members where id = v_id and status = 'active' and deleted_at is null) then
    raise exception 'غير مصرّح لك بهذه العملية';
  end if;
  return jsonb_build_object(
    'season', (select nullif(btrim(value), '') from public.site_settings where key = 'current_season'),
    'global', (select design from public.member_card_designs where member_id is null),
    'member', public.member_card_fields(v_id)
              || jsonb_build_object('override', (select design from public.member_card_designs where member_id = v_id)),
    'token', public.member_card_ensure_token(v_id)
  );
end;
$$;

revoke all on function public.member_card_fields(uuid)                       from public, anon, authenticated;
revoke all on function public.member_card_ensure_token(uuid)                 from public, anon, authenticated;
revoke all on function public.admin_list_membership_cards()                  from public, anon, authenticated;
revoke all on function public.admin_member_card_tokens(uuid[])               from public, anon, authenticated;
revoke all on function public.admin_save_member_card_design(uuid, jsonb)     from public, anon, authenticated;
revoke all on function public.admin_log_card_export(integer, text, text)     from public, anon, authenticated;
revoke all on function public.get_my_membership_card()                       from public, anon, authenticated;
grant execute on function public.admin_list_membership_cards()               to authenticated;
grant execute on function public.admin_member_card_tokens(uuid[])            to authenticated;
grant execute on function public.admin_save_member_card_design(uuid, jsonb)  to authenticated;
grant execute on function public.admin_log_card_export(integer, text, text)  to authenticated;
grant execute on function public.get_my_membership_card()                    to authenticated;

notify pgrst, 'reload schema';

commit;
