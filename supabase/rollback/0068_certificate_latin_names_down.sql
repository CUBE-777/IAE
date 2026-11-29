-- ============================================================
-- 0068_certificate_latin_names_down.sql — الرجوع عن 0068 (الاسم اللاتيني في الشهادات)
--
-- ما يفعله (بالترتيب):
--   1) يرفض الرجوع إن وُجدت أسماء لاتينية مخزّنة (مستفيدون/شهادات)، لأن حذف العمودين سيُفقدها وتتغيّر عندها شهادات fr/en
--      إلى الاسم العربي. لتجاوز ذلك عن قصد (بعد تصدير نسخة): نفّذ في الجلسة نفسها قبل هذا الملف
--          set iae.rollback_0068_discard_latin = 'yes';
--      (لا تتغيّر حالة أي شهادة ولا أرقامها ولا رموزها ولا خصوصيتها في كل الأحوال.)
--   2) يعيد دوال الحماية (certificates_guard, certificate_recipients_guard) إلى تعريفات 0063 حرفيًا.
--   3) يعيد الدوال المعدَّلة إلى تعريفات 0064/0065 حرفيًا: add_attendance / add_member / issue_campaign /
--      get_certificate_render_data / verify_certificate / certificate_email_claim_next.
--   4) يحذف certificate_add_external_recipient(uuid,text,text,text) ويعيد التوقيع الأصلي (uuid,text,text) مع منحه (authenticated فقط).
--      ⚠️ أرجِع الواجهة إلى النسخة السابقة قبل/مع هذا الملف: الواجهة الجديدة قد ترسل p_name_latin.
--   5) يحذف المساعدين certificate_pick_name / certificate_clean_latin_name ثم العمودين (وقيدَيهما).
--   6) فحص نهائي: لا overload، لا مساعدات متبقية، حمايات 0066 سليمة (service_role فقط، لا توقيعات قديمة غير محروسة).
-- لا يُعيد دوال عامل البريد القديمة غير المحروسة (0065) ولا يمسّ 0066 ولا 0067 ولا RLS ولا الأدوار.
-- آمن لإعادة التشغيل. جرّب بـ rollback; بدل commit; أولًا.
-- ============================================================
begin;

do $$
declare
  v_n integer := 0;
begin
  if to_regprocedure('public.certificate_email_recheck(uuid,text)') is null
     or to_regprocedure('public.certificate_email_complete(uuid,text,boolean,text)') is null then
    raise exception 'حمايات 0066 غير موجودة — لا يصح الرجوع عن 0068 قبل تطبيق 0066';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'certificates' and column_name = 'recipient_name_latin') then
    execute 'select count(*) from public.certificates where recipient_name_latin is not null' into v_n;
  end if;
  if v_n = 0 and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'certificate_recipients' and column_name = 'display_name_latin') then
    execute 'select count(*) from public.certificate_recipients where display_name_latin is not null' into v_n;
  end if;
  if v_n > 0 and coalesce(current_setting('iae.rollback_0068_discard_latin', true), '') <> 'yes' then
    raise exception 'رُفض الرجوع: توجد أسماء لاتينية مخزّنة (%). صدّرها أولًا ثم نفّذ: set iae.rollback_0068_discard_latin = ''yes'';', v_n;
  end if;
end $$;

-- 2) الحماية (تعريفات 0063)
create or replace function public.certificates_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_rank constant jsonb := '{"none":0,"masked":1,"full":2}';
begin
  if tg_op = 'DELETE' then
    raise exception 'certificate_delete_forbidden' using errcode = '42501';
  end if;

  if (new.id, new.campaign_id, new.certificate_number, new.recipient_kind, new.recipient_name,
      new.recipient_email, new.issued_at, new.created_at)
     is distinct from
     (old.id, old.campaign_id, old.certificate_number, old.recipient_kind, old.recipient_name,
      old.recipient_email, old.issued_at, old.created_at) then
    raise exception 'certificate_snapshot_immutable' using errcode = '42501';
  end if;
  -- member_id: التصفير فقط (حذف العضو)؛ لا إسناد ولا نقل
  if new.member_id is distinct from old.member_id and new.member_id is not null then
    raise exception 'certificate_owner_immutable' using errcode = '42501';
  end if;
  if (new.issued_by is distinct from old.issued_by and new.issued_by is not null)
     or (new.revoked_by is distinct from old.revoked_by and new.revoked_by is not null and old.status = 'revoked') then
    raise exception 'certificate_actor_immutable' using errcode = '42501';
  end if;
  -- الإلغاء لا رجعة فيه
  if old.status = 'revoked' and (new.status <> 'revoked' or new.revoked_at is distinct from old.revoked_at
                                 or new.revoke_reason is distinct from old.revoke_reason) then
    raise exception 'certificate_revoked_is_final' using errcode = '22023';
  end if;
  -- ظهور الاسم: تضييق فقط
  if (v_rank ->> new.public_name_mode)::int > (v_rank ->> old.public_name_mode)::int then
    raise exception 'certificate_name_mode_widening_forbidden' using errcode = '22023';
  end if;
  -- الرمز: لا يتغيّر إلا من دوال الدوران/إعادة الإصدار الداخلية
  if (new.token_hash is distinct from old.token_hash or new.token_epoch is distinct from old.token_epoch)
     and coalesce(current_setting('iae.certificate_internal', true), '') <> '1' then
    raise exception 'certificate_token_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.certificate_recipients_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'pending' then
      raise exception 'certificate_recipient_issued_immutable' using errcode = '42501';
    end if;
    return old;
  end if;
  if (new.id, new.campaign_id, new.kind, new.display_name, new.email, new.eligibility_source, new.attended_at, new.created_at)
     is distinct from
     (old.id, old.campaign_id, old.kind, old.display_name, old.email, old.eligibility_source, old.attended_at, old.created_at) then
    raise exception 'certificate_recipient_snapshot_immutable' using errcode = '42501';
  end if;
  if new.member_id is distinct from old.member_id and new.member_id is not null then
    raise exception 'certificate_recipient_owner_immutable' using errcode = '42501';
  end if;
  if old.status = 'issued' and (new.status <> 'issued' or new.certificate_id is distinct from old.certificate_id) then
    raise exception 'certificate_recipient_issued_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- 3) الدوال (تعريفات 0064/0065)
create or replace function public.certificate_add_attendance_recipients(p_campaign_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c public.certificate_campaigns%rowtype;
  v_n integer;
begin
  if auth.uid() is null or not public.can_manage_certificates() then
    raise exception 'غير مصرّح لك بهذه العملية' using errcode = '42501';
  end if;
  select * into v_c from public.certificate_campaigns where id = p_campaign_id for update;
  if not found then raise exception 'certificate_campaign_not_found' using errcode = 'P0002'; end if;
  if v_c.status = 'archived' then raise exception 'certificate_campaign_archived' using errcode = '22023'; end if;
  if v_c.eligibility_source <> 'attendance_based' then raise exception 'certificate_wrong_eligibility' using errcode = '22023'; end if;
  if v_c.activity_id is null then raise exception 'certificate_activity_required' using errcode = '22023'; end if;

  insert into public.certificate_recipients (campaign_id, member_id, kind, display_name, email, eligibility_source, attended_at, added_by)
  select v_c.id, m.id, 'member', btrim(m.full_name),
         case when m.email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and char_length(m.email) <= 254 then btrim(m.email) end,
         'attendance_based', a.checked_in_at, auth.uid()
    from public.activity_attendance a
    join public.members m on m.id = a.member_id
   where a.activity_id = v_c.activity_id and m.deleted_at is null and char_length(btrim(m.full_name)) >= 2
  on conflict do nothing;
  get diagnostics v_n = row_count;

  perform public.certificate_audit('certificate_recipients_added', 'certificate_campaign', v_c.id, 'إضافة مستفيدين من الحضور',
    jsonb_build_object('count', v_n, 'source', 'attendance_based'));
  return v_n;
end;
$$;

create or replace function public.certificate_add_member_recipient(p_campaign_id uuid, p_member_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c public.certificate_campaigns%rowtype;
  v_m record;
  v_id uuid;
begin
  if auth.uid() is null or not public.can_manage_certificates() then
    raise exception 'غير مصرّح لك بهذه العملية' using errcode = '42501';
  end if;
  select * into v_c from public.certificate_campaigns where id = p_campaign_id for update;
  if not found then raise exception 'certificate_campaign_not_found' using errcode = 'P0002'; end if;
  if v_c.status = 'archived' then raise exception 'certificate_campaign_archived' using errcode = '22023'; end if;
  if v_c.eligibility_source <> 'manual_selection' then raise exception 'certificate_wrong_eligibility' using errcode = '22023'; end if;
  select m.id, btrim(m.full_name) as name,
         case when m.email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and char_length(m.email) <= 254 then btrim(m.email) end as email
    into v_m from public.members m where m.id = p_member_id and m.deleted_at is null;
  if not found then raise exception 'certificate_member_not_found' using errcode = 'P0002'; end if;
  begin
    insert into public.certificate_recipients (campaign_id, member_id, kind, display_name, email, eligibility_source, added_by)
    values (v_c.id, v_m.id, 'member', v_m.name, v_m.email, 'manual_selection', auth.uid())
    returning id into v_id;
  exception when unique_violation then
    raise exception 'certificate_recipient_duplicate' using errcode = '23505';
  end;
  perform public.certificate_audit('certificate_recipients_added', 'certificate_campaign', v_c.id, 'إضافة مستفيد',
    jsonb_build_object('count', 1, 'source', 'manual_selection', 'kind', 'member'));
  return v_id;
end;
$$;

create or replace function public.certificate_issue_campaign(p_campaign_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c       public.certificate_campaigns%rowtype;
  v_first   boolean;
  v_r       record;
  v_id      uuid;
  v_tok     text;
  v_issued  integer := 0;
  v_skipped integer := 0;
begin
  if auth.uid() is null or not public.can_manage_certificates() then
    raise exception 'غير مصرّح لك بهذه العملية' using errcode = '42501';
  end if;
  -- يمنع تدوير السرّ في منتصف الإصدار (التدوير يأخذ FOR UPDATE)
  perform 1 from public.certificate_token_secret where id = 1 for share;
  select * into v_c from public.certificate_campaigns where id = p_campaign_id for update;
  if not found then raise exception 'certificate_campaign_not_found' using errcode = 'P0002'; end if;
  if v_c.status = 'archived' then raise exception 'certificate_campaign_archived' using errcode = '22023'; end if;
  if v_c.eligibility_source = 'registration_based' then raise exception 'certificate_registration_based_disabled' using errcode = '22023'; end if;
  v_first := v_c.status = 'draft';

  for v_r in
    select r.* from public.certificate_recipients r
     where r.campaign_id = v_c.id and r.status = 'pending'
     order by r.created_at, r.id
       for update
  loop
    -- عضو محذوف (soft/hard) لا تُصدر له شهادة جديدة؛ يبقى معلّقًا
    if v_r.kind = 'member' and not exists (select 1 from public.members m where m.id = v_r.member_id and m.deleted_at is null) then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    v_id  := gen_random_uuid();
    v_tok := public.certificate_token_for(v_id, 1);
    if v_tok is null then raise exception 'certificate_secret_missing' using errcode = 'XX000'; end if;
    insert into public.certificates (id, campaign_id, certificate_number, token_hash, token_epoch, member_id, recipient_kind,
                                     recipient_name, recipient_email, public_name_mode, issued_by)
    values (v_id, v_c.id, public.certificate_next_number(), public.certificate_token_hash(v_tok), 1,
            case when v_r.kind = 'member' then v_r.member_id end, v_r.kind, v_r.display_name, v_r.email, v_c.public_name_mode, auth.uid());
    update public.certificate_recipients set status = 'issued', certificate_id = v_id where id = v_r.id;
    v_issued := v_issued + 1;
  end loop;

  if v_issued = 0 and v_first then
    raise exception 'certificate_no_recipients' using errcode = '22023';   -- يُرجع تغيير الحالة (لم يتغيّر شيء بعد)
  end if;
  if v_first then
    update public.certificate_campaigns set status = 'issued', issued_at = now() where id = v_c.id;
  end if;
  if v_issued > 0 then
    perform public.certificate_audit(case when v_first then 'certificate_campaign_issued' else 'certificate_batch_issued' end,
      'certificate_campaign', v_c.id, case when v_first then 'إصدار حملة شهادات' else 'إصدار شهادات إضافية' end,
      jsonb_build_object('issued', v_issued, 'skipped', v_skipped));
  end if;
  return jsonb_build_object('issued', v_issued, 'skipped', v_skipped, 'status', 'issued');
end;
$$;

create or replace function public.get_certificate_render_data(p_certificate_id uuid)
returns jsonb
language plpgsql
security definer
stable
set search_path = public, pg_temp
as $$
declare
  v_me  uuid;
  v_c   public.certificates%rowtype;
  v_k   public.certificate_campaigns%rowtype;
  v_t   public.certificate_templates%rowtype;
  v_tok text;
begin
  if auth.uid() is null then raise exception 'certificate_not_found' using errcode = '42501'; end if;
  v_me := public.current_member_id();
  select * into v_c from public.certificates where id = p_certificate_id;
  -- غير موجودة أو ليست لك: نفس الخطأ (لا كشف وجود)
  if not found or not (public.can_manage_certificates() or (v_me is not null and v_c.member_id is not null and v_c.member_id = v_me)) then
    raise exception 'certificate_not_found' using errcode = '42501';
  end if;
  if v_c.status <> 'valid' then raise exception 'certificate_revoked' using errcode = '22023'; end if;
  select * into v_k from public.certificate_campaigns where id = v_c.campaign_id;
  select * into v_t from public.certificate_templates where id = v_k.template_id;
  v_tok := public.certificate_token_for(v_c.id, v_c.token_epoch);
  return jsonb_build_object(
    'certificate_id', v_c.id, 'certificate_number', v_c.certificate_number, 'certificate_type', v_k.certificate_type,
    'language', v_k.language, 'recipient_name', v_c.recipient_name, 'campaign_title', v_k.title,
    'activity_title', v_k.activity_title_snapshot, 'activity_date', v_k.activity_date_snapshot, 'issued_at', v_c.issued_at,
    'template_style', v_t.style, 'template_design', v_t.design, 'campaign_settings', v_k.settings,
    'public_name_mode', v_c.public_name_mode, 'token', v_tok, 'verification_path', '/verify-certificate/' || v_tok);
end;
$$;

create or replace function public.verify_certificate(p_token text)
returns jsonb
language plpgsql
security definer
stable
set search_path = public, pg_temp
as $$
declare
  v_c public.certificates%rowtype;
  v_k public.certificate_campaigns%rowtype;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    return jsonb_build_object('status', 'not_found');
  end if;
  select * into v_c from public.certificates where token_hash = public.certificate_token_hash(p_token);
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  select * into v_k from public.certificate_campaigns where id = v_c.campaign_id;
  if v_c.status = 'revoked' then
    -- الملغاة: لا اسم إطلاقًا
    return jsonb_build_object('status', 'revoked', 'certificate_number', v_c.certificate_number,
                              'certificate_type', v_k.certificate_type, 'issued_at', v_c.issued_at, 'revoked_at', v_c.revoked_at);
  end if;
  return jsonb_build_object(
    'status', 'valid', 'certificate_number', v_c.certificate_number, 'certificate_type', v_k.certificate_type,
    'language', v_k.language, 'campaign_title', v_k.title, 'activity_title', v_k.activity_title_snapshot,
    'activity_date', v_k.activity_date_snapshot, 'issued_at', v_c.issued_at,
    'holder_name', case v_c.public_name_mode
                     when 'full'   then v_c.recipient_name
                     when 'masked' then public.certificate_mask_name(v_c.recipient_name)
                     else null end);
end;
$$;

create or replace function public.certificate_email_claim_next(p_worker text default 'worker')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cand record;
  v_c    public.certificates%rowtype;
  v_q    public.certificate_email_queue%rowtype;
  v_k    public.certificate_campaigns%rowtype;
begin
  if p_worker is null or p_worker !~ '^[a-z0-9_:-]{1,60}$' then
    raise exception 'certificate_email_bad_worker' using errcode = '22023';
  end if;
  for v_cand in
    select q.id, q.certificate_id from public.certificate_email_queue q
     where q.status = 'queued' and q.next_attempt_at <= now()
     order by q.next_attempt_at, q.id limit 10
  loop
    -- الشهادة أولًا (مشاركة): إن كان الإلغاء ممسكًا بها نتخطّاها هذه الدورة
    select * into v_c from public.certificates where id = v_cand.certificate_id for share skip locked;
    if not found then continue; end if;
    select * into v_q from public.certificate_email_queue where id = v_cand.id for update skip locked;
    if not found or v_q.status <> 'queued' then continue; end if;

    if v_c.status <> 'valid' or v_c.recipient_email is null then
      update public.certificate_email_queue
         set status = 'cancelled', last_error_code = case when v_c.status <> 'valid' then 'certificate_revoked' else 'no_email' end
       where id = v_q.id;
      insert into public.certificate_email_logs (queue_id, certificate_id, event, attempt)
        values (v_q.id, v_c.id, case when v_c.status <> 'valid' then 'cancelled_revoked' else 'failed' end, v_q.attempts);
      continue;
    end if;

    update public.certificate_email_queue
       set status = 'sending', attempts = attempts + 1, claimed_at = now(), claimed_by = p_worker, last_error_code = null
     where id = v_q.id;
    insert into public.certificate_email_logs (queue_id, certificate_id, event, attempt) values (v_q.id, v_c.id, 'claimed', v_q.attempts + 1);

    select * into v_k from public.certificate_campaigns where id = v_c.campaign_id;
    return jsonb_build_object(
      'queue_id', v_q.id, 'certificate_id', v_c.id, 'attempt', v_q.attempts + 1,
      'to_email', v_c.recipient_email, 'recipient_name', v_c.recipient_name,
      'certificate_number', v_c.certificate_number, 'certificate_type', v_k.certificate_type,
      'language', v_k.language, 'campaign_title', v_k.title,
      'token', public.certificate_token_for(v_c.id, v_c.token_epoch));
  end loop;
  return null;
end;
$$;

-- 4) المستفيد الخارجي: التوقيع الأصلي
drop function if exists public.certificate_add_external_recipient(uuid, text, text, text);
create or replace function public.certificate_add_external_recipient(p_campaign_id uuid, p_name text, p_email text default null)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c public.certificate_campaigns%rowtype;
  v_id uuid;
  v_email text := nullif(btrim(coalesce(p_email, '')), '');
begin
  if auth.uid() is null or not public.can_manage_certificates() then
    raise exception 'غير مصرّح لك بهذه العملية' using errcode = '42501';
  end if;
  select * into v_c from public.certificate_campaigns where id = p_campaign_id for update;
  if not found then raise exception 'certificate_campaign_not_found' using errcode = 'P0002'; end if;
  if v_c.status = 'archived' then raise exception 'certificate_campaign_archived' using errcode = '22023'; end if;
  if v_c.eligibility_source <> 'manual_selection' then raise exception 'certificate_wrong_eligibility' using errcode = '22023'; end if;
  begin
    insert into public.certificate_recipients (campaign_id, member_id, kind, display_name, email, eligibility_source, added_by)
    values (v_c.id, null, 'external', btrim(p_name), v_email, 'manual_selection', auth.uid())
    returning id into v_id;
  exception when unique_violation then
    raise exception 'certificate_recipient_duplicate' using errcode = '23505';
  end;
  perform public.certificate_audit('certificate_recipients_added', 'certificate_campaign', v_c.id, 'إضافة مستفيد',
    jsonb_build_object('count', 1, 'source', 'manual_selection', 'kind', 'external'));
  return v_id;
end;
$$;

revoke all on function public.certificate_add_external_recipient(uuid, text, text) from public, anon, authenticated;
grant execute on function public.certificate_add_external_recipient(uuid, text, text) to authenticated;

-- دالة العامل: service_role فقط (كما 0066)
revoke all on function public.certificate_email_claim_next(text) from public, anon, authenticated;
grant execute on function public.certificate_email_claim_next(text) to service_role;

-- 5) المساعدات ثم العمودان (تسقط قيودهما معهما)
drop function if exists public.certificate_pick_name(text, text, text);
drop function if exists public.certificate_clean_latin_name(text);
alter table public.certificates           drop column if exists recipient_name_latin;
alter table public.certificate_recipients drop column if exists display_name_latin;

-- 6) فحص نهائي
do $$
declare
  v_sig  text;
  v_role text;
begin
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'certificate_add_external_recipient') <> 1
     or to_regprocedure('public.certificate_add_external_recipient(uuid,text,text)') is null then
    raise exception 'توقيع certificate_add_external_recipient غير صحيح بعد الرجوع';
  end if;
  if to_regprocedure('public.certificate_pick_name(text,text,text)') is not null
     or to_regprocedure('public.certificate_clean_latin_name(text)') is not null then
    raise exception 'بقيت مساعدات 0068';
  end if;
  if to_regprocedure('public.certificate_email_recheck(uuid)') is not null
     or to_regprocedure('public.certificate_email_complete(uuid,boolean,text)') is not null then
    raise exception 'بقي توقيع قديم غير محروس لعامل البريد';
  end if;
  foreach v_sig in array array['public.certificate_email_claim_next(text)', 'public.certificate_email_recheck(uuid,text)',
                               'public.certificate_email_complete(uuid,text,boolean,text)', 'public.certificate_email_release_stale(integer)'] loop
    foreach v_role in array array['anon', 'authenticated'] loop
      if has_function_privilege(v_role, v_sig, 'EXECUTE') then
        raise exception 'EXECUTE مفتوح لـ % على %', v_role, v_sig;
      end if;
    end loop;
    if not has_function_privilege('service_role', v_sig, 'EXECUTE') then
      raise exception 'service_role بلا EXECUTE على %', v_sig;
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
