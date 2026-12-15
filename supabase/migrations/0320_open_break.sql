-- 0320_open_break（門 17・staff_attendance_set の (イ) と punch_correction_apply・起草＝当てない・当てるのは相談役の合図の後）
--   中身：関数 2 本の作り直し（同じ署名・CREATE OR REPLACE・関数の数は変わらない）。表・ポリシーは変えない。
--     staff_attendance_set：退勤を入れる直し（p_punches true ∧ p_out あり）で、その人・その営業日に終わっていない休憩（punch_breaks.ended_at null）があれば 'open break'。
--     punch_correction_apply：当てた後が退勤（kind 'out' ∧ after_at あり）で、その cast・その営業日に終わっていない休憩があれば 'open break'。
--     punch_correction_request は作り直さない（問い 9＝本人の申請の時は断らない・承認の時に断る）。
--   決め：当てる形_門17_1214.md 1 節「staff_attendance_set が休憩を見ずに退勤を入れる」「キャストの直しも休憩を見て断る」・問い 7＝(イ)・問い 9（相談役 12/14）。
--   翻訳元：本番の pg_get_functiondef（12/15 に読んだ）。staff_attendance_set md5 83446f6c367149f8dbf7e9f690fbfaba（0192）・punch_correction_apply md5 857dd4cfe6ceabea9e94d6f0df37b641（0158）。違いは断りの 1 塊ずつだけ。
--   数：関数 ±0・表 ±0・ポリシー ±0。
--   二重防御：staff_attendance_set＝冒頭の null guard は元のまま・revoke public, anon／grant authenticated, service_role（元と同じ ACL を書き直す）。
--     punch_correction_apply＝内部専用（元のまま 4 ロール revoke・grant なし＝{postgres=X/postgres}）。
--   本文の md5：staff_attendance_set 83446f6c367149f8dbf7e9f690fbfaba → 4518cf1a73580af21882e6b33c10a9e1・punch_correction_apply 857dd4cfe6ceabea9e94d6f0df37b641 → 6f541e4a1c0a9749fbf36fa64cec7675
--   検証クエリ（Run の前に URL の ref を目視・先頭に貼り先証明）：
--     select 'nox-project-proof', count(*) from public.orgs;
--     select proname, md5(replace(prosrc, chr(13), '')), proacl::text from pg_proc where pronamespace = 'public'::regnamespace and proname in ('punch_correction_apply','staff_attendance_set') order by 1;
--       -- 期待：6f541e4a1c0a9749fbf36fa64cec7675・{postgres=X/postgres}／4518cf1a73580af21882e6b33c10a9e1・{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}
--     select left(md5(replace(prosrc, chr(13), '')), 8) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('punch_correction_request','punch_correction_decide') order by proname;   -- 期待：当てる前と同じ（作り直していない）
--     select count(*) from pg_proc where pronamespace = 'public'::regnamespace;   -- 期待：当てる前と同じ
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.staff_attendance_set(p_membership_id uuid, p_biz_date date, p_punches boolean, p_in timestamp with time zone, p_out timestamp with time zone, p_status text, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0192: スタッフ（manager／staff）の日別勤怠を店が修正する（owner 全店／manager 自店）。
--   p_punches=true＝その営業日の打刻を p_in／p_out（null は打たない）で差し替え（source 'manual'）・false＝打刻は触らない（UI は常に明示値＝原則7）。
--   p_status＝present／absent／late／early（null＝確定区分を消す）。月が確定済み（staff_attendance_locks）なら 'confirmed'。audit 'staff_attendance_set'。
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_me   uuid := (select u.id from public.users u where u.auth_user_id = auth.uid() and u.is_active);
  v_mem  record;
  v_before jsonb; v_after jsonb;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if p_membership_id is null or p_biz_date is null or p_punches is null then raise exception 'bad args'; end if;
  select m.id, m.store_id, m.role, s.org_id into v_mem
    from public.memberships m join public.stores s on s.id = m.store_id where m.id = p_membership_id;
  if v_mem.id is null or v_mem.org_id <> v_org or v_mem.role not in ('manager','staff') then raise exception 'forbidden'; end if;
  if not (v_role = 'owner' or (v_role = 'manager' and v_mem.store_id = public.auth_store_id())) then raise exception 'forbidden'; end if;
  if exists (select 1 from public.staff_attendance_locks l where l.store_id = v_mem.store_id and l.period = to_char(p_biz_date, 'YYYY-MM')) then raise exception 'confirmed'; end if;
  if p_status is not null and p_status not in ('present','absent','late','early') then raise exception 'bad status'; end if;
  if p_punches then
    if p_out is not null and p_in is null then raise exception 'bad time'; end if;
    if p_in is not null and public.biz_date_of(v_mem.store_id, p_in) <> p_biz_date then raise exception 'bad time'; end if;
    if p_out is not null and (p_out <= p_in or p_out > p_in + interval '24 hours') then raise exception 'bad time'; end if;
  end if;
  -- ★0320（門 17・問い 7＝(イ) 断る・35／379）: 退勤を入れる直しで、その人のその営業日に終わっていない休憩があれば断る（端末・スマホの退勤の 'on break' と同じ決まり）。
  --   出勤だけを直す（p_out null）・打刻を触らない（p_punches false）時は断らない。語は 'open break'（画面の字＝「終わっていない休憩があります。休憩の終わりを入れてください」）。
  if p_punches and p_out is not null
     and exists (select 1 from public.punch_breaks b where b.membership_id = p_membership_id and b.biz_date = p_biz_date and b.ended_at is null) then
    raise exception 'open break';
  end if;

  select jsonb_build_object(
           'punches', coalesce((select jsonb_agg(jsonb_build_object('kind', sp.kind, 'at', sp.punched_at, 'source', sp.source) order by sp.punched_at) from public.staff_punches sp where sp.membership_id = p_membership_id and sp.biz_date = p_biz_date), '[]'::jsonb),
           'status', (select to_jsonb(d) - 'org_id' - 'store_id' from public.staff_attendance_days d where d.membership_id = p_membership_id and d.biz_date = p_biz_date))
    into v_before;

  if p_punches then
    delete from public.staff_punches where membership_id = p_membership_id and biz_date = p_biz_date;
    if p_in is not null then
      insert into public.staff_punches (membership_id, org_id, store_id, biz_date, kind, punched_at, source, created_by)
      values (p_membership_id, v_org, v_mem.store_id, p_biz_date, 'in', p_in, 'manual', v_me);
    end if;
    if p_out is not null then
      insert into public.staff_punches (membership_id, org_id, store_id, biz_date, kind, punched_at, source, created_by)
      values (p_membership_id, v_org, v_mem.store_id, p_biz_date, 'out', p_out, 'manual', v_me);
    end if;
  end if;
  if p_status is null then
    delete from public.staff_attendance_days where membership_id = p_membership_id and biz_date = p_biz_date;
  else
    insert into public.staff_attendance_days (membership_id, org_id, store_id, biz_date, status, note, updated_by, updated_at)
    values (p_membership_id, v_org, v_mem.store_id, p_biz_date, p_status, left(nullif(trim(coalesce(p_note, '')), ''), 200), v_me, now())
    on conflict (membership_id, biz_date) do update set status = excluded.status, note = excluded.note, updated_by = excluded.updated_by, updated_at = now();
  end if;

  select jsonb_build_object(
           'punches', coalesce((select jsonb_agg(jsonb_build_object('kind', sp.kind, 'at', sp.punched_at, 'source', sp.source) order by sp.punched_at) from public.staff_punches sp where sp.membership_id = p_membership_id and sp.biz_date = p_biz_date), '[]'::jsonb),
           'status', (select to_jsonb(d) - 'org_id' - 'store_id' from public.staff_attendance_days d where d.membership_id = p_membership_id and d.biz_date = p_biz_date))
    into v_after;
  perform public.audit_log_write('staff_attendance_set', 'memberships:' || p_membership_id::text || ':' || p_biz_date::text, v_before, v_after, v_mem.store_id);
  return v_after;
end $function$
;

CREATE OR REPLACE FUNCTION public.punch_correction_apply(p_id uuid, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r        public.punch_corrections%rowtype;
  v_before jsonb;
  v_after  jsonb;
  v_pid    uuid;
  v_run    record;   -- ★2 0158（裁定315）: その営業日を含む確定済み／支払済みの run
begin
  select * into r from public.punch_corrections where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if r.decision <> 'approved' then raise exception 'not approved'; end if;
  -- ★0320（門 17・問い 7＝キャストの直しも同じ形・問い 9＝申請の時は断らない＝承認の時に断る）: 当てた後が退勤（kind 'out' で時刻あり）で、
  --   その人のその営業日に終わっていない休憩があれば断る。店の直接の入力（request → apply）と承認（decide → apply）の両方がここを通る（どちらも 1 トランザクション＝断ると行も承認も残らない）。
  if r.kind = 'out' and r.after_at is not null
     and exists (select 1 from public.punch_breaks b where b.cast_id = r.cast_id and b.biz_date = r.biz_date and b.ended_at is null) then
    raise exception 'open break';
  end if;
  if r.punch_id is not null then
    select to_jsonb(p) into v_before from public.punches p where p.id = r.punch_id;
    if v_before is null then raise exception 'punch not found'; end if;
    if r.after_at is null then
      delete from public.punches where id = r.punch_id;                                                -- ★2: 削除（FK on delete set null → punch_corrections.punch_id は null・before_at で追跡）
      v_after := null;
    else
      update public.punches set punched_at = r.after_at, note = 'punch_correction:' || r.id::text
       where id = r.punch_id;                                                                          -- ★2: 元行を update（punches が唯一の読み口＝294-1）
      select to_jsonb(p) into v_after from public.punches p where p.id = r.punch_id;
    end if;
    v_pid := r.punch_id;
  else
    insert into public.punches (org_id, store_id, cast_id, punched_at, type, source, note)
    values (r.org_id, r.store_id, r.cast_id, r.after_at, r.kind, 'manager', 'punch_correction:' || r.id::text)   -- ★2: 新規＝insert（source CHECK 3 値は不変・要裁定(4)）
    returning id into v_pid;
    select to_jsonb(p) into v_after from public.punches p where p.id = v_pid;
    update public.punch_corrections set punch_id = v_pid where id = r.id;                                -- ★2: 確定後は insert した行を指す
  end if;
  -- ★2 0158（裁定315）: 確定後の打刻修正＝凍結給与は変えず、給与画面の要対応に積む（run が finalized／paid のときだけ）
  for v_run in
    select pr.id from public.payroll_runs pr, lateral public.period_bounds(pr.period) pb
     where pr.store_id = r.store_id and pr.status in ('finalized','paid')
       and r.biz_date between coalesce(pr.period_start, pb.period_start) and coalesce(pr.period_end, pb.period_end)
  loop
    insert into public.payroll_attentions (org_id, store_id, cast_id, run_id, kind, detail)
    values (r.org_id, r.store_id, r.cast_id, v_run.id, 'post_finalize_punch',
            jsonb_build_object('before', v_before->>'punched_at', 'after', v_after->>'punched_at', 'punch_id', v_pid,
                               'correction_id', r.id, 'biz_date', r.biz_date, 'punch_kind', r.kind));
  end loop;
  perform public.audit_log_write('punch_correction_apply', 'punches:' || v_pid::text,
    v_before, v_after, r.store_id, coalesce(p_reason, r.reason));                                     -- ★2: staff_shift_cancel と同じ 6 引数形
  return v_pid;
end $function$
;

revoke all on function public.staff_attendance_set(uuid, date, boolean, timestamp with time zone, timestamp with time zone, text, text) from public, anon;
grant execute on function public.staff_attendance_set(uuid, date, boolean, timestamp with time zone, timestamp with time zone, text, text) to authenticated, service_role;
revoke all on function public.punch_correction_apply(uuid, text) from public, anon, authenticated, service_role;

commit;
