-- 0274_bundle_p（束 P・給与：133・66。起草まで＝当てない・合図は相談役）
--   決め：裁定573-1（133＝確定済み・未払いの月の日払いの取消は断る＝確定の解除の後）・573-3（66＝プランの複製は関数 1 本・前借りの同意は写さない）。
--   翻訳元：daily_pay_cancel＝0175_rules_bundle.sql:2134-2165（後の作り直し無し・ACL :2166-2167）。comp_plan_duplicate は新しい関数（柵の形は set_comp_plan＝0198_cast_loans.sql の最後の定義：owner だけ・名前 1〜80 字・同じ店で大小を無視した名前の重複は 'duplicate name'）。
--   中身：★1 daily_pay_cancel に 1 塊（控除する期の run が finalized なら 'finalized period'・paid の柵の直後・ほかの字は 1 字も変えない）。
--         ★2 comp_plan_duplicate(p_plan_id uuid, p_name text) returns uuid：comp_plans の行を列ごと写す（to_jsonb＝列が増えても写る＝延長指名 0277 の鍵も写る）・
--            id／name／作った時刻は新しく・前借りの同意（advance_loan_agreed／_at）は写さない（false／null）。子の表（plan_rate_bands・comp_plan_components・plan_norm_tiers・plan_event_bonuses）を新しい id で写す。
--            割り当て（cast_plan）・スライドの判定（slide_decisions）・オンボーディングの候補は写さない。監査 1 行（comp_plan_duplicate・元の id と写した数）。
--   B-1（束 F・月 2 回払い）との関係：B-1 は daily_pay_cancel をこの mig の後の本文の上で作り直す（first_half の塊を足す）＝同じ関数を 2 回作り直す（決め：AGOORA_Q の Q1）。
--   数：関数 +1（535→536・束 L の 0273 が先に当たれば 536→537）・表とポリシーは同じ（134・152）。
--   当てる順：この mig が先・画面の patch（P_client）の push が後（逆だと複製のボタンが「関数が無い」で断られる・取消の断りの和文が出ない＝害は無い）。
--   ★版 3（12/4 相談役 18:14 の B）：★3 staff_pattern_disable・★4 staff_pattern_enable を作り直す（頭の柵・自分の会社に絞る）。関数の数は変わらない（作り直し）。Q6（277）は画面側（lib）だけ＝この mig は変わらない。
--   検証クエリ：0274_bundle_p_ver.sql（先頭は貼り先証明）。事前確認：0274_bundle_p_pre.sql（返りが貼り先証明と info の行だけなら当ててよい）。
begin;
set local lock_timeout = '10s';

-- ═══ ★1 daily_pay_cancel（133・確定済みの月も断る） ═══
CREATE OR REPLACE FUNCTION public.daily_pay_cancel(p_id uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★4 0175（X13-I ⑤）: 日払い（精算・前払）の取消＝行を消さず cancelled_at／cancelled_by／cancel_reason を書く（控除の集計（collect.ts）は cancelled_at is null だけ読む＝P175）。
--   owner／自店 manager・控除する期（settle_period）の run が paid なら 'paid period'・★0274（133）finalized なら 'finalized period'・二重取消は 'already cancelled'・audit（reason 付き）
declare
  v_org    uuid := public.auth_org_id();
  v_role   text := public.auth_role();
  v_actor  uuid;
  v_row    record;
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if v_role is null or v_role not in ('owner','manager') then raise exception 'forbidden'; end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  if not found then raise exception 'forbidden'; end if;
  if p_reason is null or length(trim(p_reason)) not between 1 and 200 then raise exception 'reason required'; end if;
  select * into v_row from public.daily_pays d where d.id = p_id and d.org_id = v_org;
  if not found then raise exception 'not found'; end if;
  if v_role = 'manager' and v_row.store_id is distinct from public.auth_store_id() then raise exception 'forbidden'; end if;
  if v_row.cancelled_at is not null then raise exception 'already cancelled'; end if;
  if exists (select 1 from public.payroll_runs r where r.store_id = v_row.store_id
              and r.period = coalesce(v_row.settle_period, to_char(v_row.biz_date, 'YYYY-MM')) and r.status = 'paid') then
    raise exception 'paid period';
  end if;
  -- ★0274（裁定573-1・133）: 確定済み（finalized）で未払いの月の日払い・前払も断る＝確定は明細を凍結する（日払い済みの控除がそのまま残り、取り消しても明細は変わらない）。確定を解除してから取り消す
  if exists (select 1 from public.payroll_runs r where r.store_id = v_row.store_id
              and r.period = coalesce(v_row.settle_period, to_char(v_row.biz_date, 'YYYY-MM')) and r.status = 'finalized') then
    raise exception 'finalized period';
  end if;
  update public.daily_pays set cancelled_at = now(), cancelled_by = v_actor, cancel_reason = trim(p_reason) where id = p_id;
  perform public.audit_log_write('daily_pay_cancel', 'daily_pays:' || p_id::text,
    to_jsonb(v_row), (select to_jsonb(d) from public.daily_pays d where d.id = p_id), v_row.store_id, p_reason);
end $function$;   -- pg_get_functiondef は末尾の ; を含まない＝ここで付ける
revoke execute on function public.daily_pay_cancel(uuid, text) from public, anon;
grant execute on function public.daily_pay_cancel(uuid, text) to authenticated;

-- ═══ ★2 comp_plan_duplicate（66・新しい関数） ═══
CREATE OR REPLACE FUNCTION public.comp_plan_duplicate(p_plan_id uuid, p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0274（裁定573-3・66）: 待遇プランの複製＝行を列ごと写す（to_jsonb）＋子の表 4 つ。前借りの同意は写さない（新しいプランは「同意未」）。owner だけ（set_comp_plan と同じ）。
declare
  v_org  uuid := public.auth_org_id();
  v_src  public.comp_plans;
  v_new  uuid := gen_random_uuid();
  v_name text := trim(coalesce(p_name, ''));
  v_n    jsonb := '{}'::jsonb;
  v_k    int;
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if public.auth_role() is distinct from 'owner' then raise exception 'forbidden'; end if;
  if length(v_name) = 0 or length(v_name) > 80 then raise exception 'bad name'; end if;
  select * into v_src from public.comp_plans c where c.id = p_plan_id and c.org_id = v_org;
  if v_src.id is null then raise exception 'not found'; end if;
  if exists (select 1 from public.comp_plans c where c.store_id = v_src.store_id and lower(c.name) = lower(v_name)) then raise exception 'duplicate name'; end if;
  insert into public.comp_plans
    select (jsonb_populate_record(null::public.comp_plans, to_jsonb(v_src) || jsonb_build_object(
      'id', v_new, 'name', v_name, 'advance_loan_agreed', false, 'advance_loan_agreed_at', null, 'created_at', now(), 'updated_at', now()))).*;
  insert into public.plan_rate_bands
    select (jsonb_populate_record(null::public.plan_rate_bands, to_jsonb(x) || jsonb_build_object('id', gen_random_uuid(), 'plan_id', v_new, 'created_at', now()))).*
      from public.plan_rate_bands x where x.plan_id = p_plan_id;
  get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('plan_rate_bands', v_k);
  insert into public.comp_plan_components
    select (jsonb_populate_record(null::public.comp_plan_components, to_jsonb(x) || jsonb_build_object('id', gen_random_uuid(), 'plan_id', v_new, 'created_at', now()))).*
      from public.comp_plan_components x where x.plan_id = p_plan_id;
  get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('comp_plan_components', v_k);
  insert into public.plan_norm_tiers
    select (jsonb_populate_record(null::public.plan_norm_tiers, to_jsonb(x) || jsonb_build_object('id', gen_random_uuid(), 'plan_id', v_new, 'created_at', now()))).*
      from public.plan_norm_tiers x where x.plan_id = p_plan_id;
  get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('plan_norm_tiers', v_k);
  insert into public.plan_event_bonuses
    select (jsonb_populate_record(null::public.plan_event_bonuses, to_jsonb(x) || jsonb_build_object('id', gen_random_uuid(), 'plan_id', v_new, 'created_at', now()))).*
      from public.plan_event_bonuses x where x.plan_id = p_plan_id;
  get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('plan_event_bonuses', v_k);
  perform public.audit_log_write('comp_plan_duplicate', 'comp_plans:' || v_new::text, null,
    jsonb_build_object('from', p_plan_id, 'name', v_name, 'copied', v_n, 'advance_loan_agreed', false), v_src.store_id, null);
  return v_new;
end $function$;
revoke execute on function public.comp_plan_duplicate(uuid, text) from public, anon;
grant execute on function public.comp_plan_duplicate(uuid, text) to authenticated;

-- ═══ ★3 staff_pattern_disable（12/4 相談役 18:14 の B＝3a で見つけた形・頭の柵と自分の会社に絞る） ═══
-- 翻訳元：本番の定義（12/4 18:2x に pg_get_functiondef で読んだ・本文 md5 cb1d4a346ffaf3ffbbfad1a42604e040・docs/tmp/q_1204/p3_pattern_defs.out.txt）。
-- 変えた所は 2 つだけ：①頭で auth_org_id() is null なら 'forbidden'（二重防御 1）②行を引く時に org_id = auth_org_id() で絞る（他の会社の id は在っても無くても 'not_found'＝在るかが分からない）。ほかの字は同じ。
CREATE OR REPLACE FUNCTION public.staff_pattern_disable(p_pattern_id uuid, p_from date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.staff_shift_patterns%rowtype; v_today date; v_org uuid;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if; -- ★0274（12/4 B）: 二重防御 1
  if p_pattern_id is null or p_from is null then raise exception 'invalid_input'; end if;
  select * into r from public.staff_shift_patterns where id = p_pattern_id and org_id = public.auth_org_id(); -- ★0274（12/4 B）: 自分の会社に絞る
  if not found then raise exception 'not_found'; end if;
  v_org := r.org_id;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.staff_shift_gate(r.store_id);
  if not public.staff_shift_can_manage(r.store_id) then raise exception 'forbidden'; end if;
  v_today := public.staff_shift_biz_today(r.store_id);
  if p_from < v_today then raise exception 'effective_from_past'; end if;
  update public.staff_shift_patterns set disabled_from = p_from where id = p_pattern_id;
  perform public.audit_log_write('staff_pattern_disable', 'staff_shift_patterns:' || p_pattern_id::text,
    jsonb_build_object('disabled_from', r.disabled_from), jsonb_build_object('disabled_from', p_from), r.store_id, null);
end $function$;
revoke execute on function public.staff_pattern_disable(uuid, date) from public, anon;
grant execute on function public.staff_pattern_disable(uuid, date) to authenticated;

-- ═══ ★4 staff_pattern_enable（同じ 2 つ） ═══
-- 翻訳元：本番の定義（本文 md5 e768f7109930f3c300c3645fa154b264）。
CREATE OR REPLACE FUNCTION public.staff_pattern_enable(p_pattern_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.staff_shift_patterns%rowtype; v_org uuid;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if; -- ★0274（12/4 B）: 二重防御 1
  if p_pattern_id is null then raise exception 'invalid_input'; end if;
  select * into r from public.staff_shift_patterns where id = p_pattern_id and org_id = public.auth_org_id(); -- ★0274（12/4 B）: 自分の会社に絞る
  if not found then raise exception 'not_found'; end if;
  v_org := r.org_id;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.staff_shift_gate(r.store_id);
  if not public.staff_shift_can_manage(r.store_id) then raise exception 'forbidden'; end if;
  update public.staff_shift_patterns set disabled_from = null where id = p_pattern_id;
  perform public.audit_log_write('staff_pattern_enable', 'staff_shift_patterns:' || p_pattern_id::text,
    jsonb_build_object('disabled_from', r.disabled_from), jsonb_build_object('disabled_from', null), r.store_id, null);
end $function$;
revoke execute on function public.staff_pattern_enable(uuid) from public, anon;
grant execute on function public.staff_pattern_enable(uuid) to authenticated;

commit;
