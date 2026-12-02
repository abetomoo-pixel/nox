-- 0267_staff_contractor_hourly_102.sql（問い 102-1・起草のみ＝当てない・束にも積まない・番号 0267 は仮＝開発の CC が付ける）
--   何をするか：staff_contract_set を作り直し、業務委託（contract_kind 'contractor'）のスタッフにも給与の形「時給」（pay_kind 'hourly'）を許す。変えるのは pay_kind と契約区分の組の検査 1 文（と冒頭コメントの 1 語）だけ。
--     今＝委託＝daily／monthly_fixed・雇用＝hourly／monthly（0176:473）→ 後＝委託＝daily／monthly_fixed／hourly・雇用＝hourly／monthly。雇用の日給・月額固定は今のまま断る。
--   決め：台帳 裁定356（2026-10-15 確定）の案の逐語「…委託＝時給×実働か固定報酬・源泉率は既定 0（T11 税理士確認後に確定）…」。0176 の線（委託＝日給・月額固定）は 399（案・本文なし）と相談役引き継ぎ v50 §2「契約＝雇用（時給／月給）＋委託（日給／月額）の 2 区分」から＝台帳で 356 を改めた裁定は無い（docs/tmp/r102_1201/READY.md の読み）。Agoora の答え（問い 102-1）を待って当てる。
--   翻訳元：本番の今の定義 docs/tmp/live_1129/fn/staff_contract_set.sql（md5(prosrc の CR 抜き) 3420d434dc92e7ec8e32bcc5bc7bc182＝functions_index.txt:465・0176:439-508 の本文と 1 字も同じ）。手打ちなし＝docs/tmp/r102_1201 の生成器で 2 か所を置き換えた。
--   数：関数・表・ポリシーの数は変わらない（作り直し 1 本・署名と返りは同じ）。表の CHECK（staff_contracts_pay_kind_check＝4 値）は変えない。
--   二重防御：頭の null の柵（v_org／v_role）・課金の柵・会社と役の柵・監査（audit_log_write 'staff_contract_set'）は 0176 のまま。revoke は public と anon・grant は authenticated（CREATE OR REPLACE は ACL を保つ＝本番の今の ACL {postgres,authenticated,service_role} のまま）。
--   当てた後の本文の md5(prosrc の CR 抜き)＝b6063ef48ff2e1c4b60bec22eb96523e。
--   事前確認：staff_contractor_hourly_102_precheck.sql（返りが貼り先証明の 1 行だけなら当ててよい）。検証クエリ：staff_contractor_hourly_102_verify.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs;・各行 k, v, ok）。
--     手での確かめ：select prosrc from pg_proc where proname = 'staff_contract_set'; に ★0267 の行があること。
--   当てる順：この mig が先・画面（docs/tmp/r102_1201/102_contractor_hourly.patch）が後（画面が先だと、委託で時給を選んだ保存を今の関数が 'bad pay_kind for contract' で断る＝額は狂わない）。
--   お金の式：変えない（staffPayOf・labor.ts・0237 の staff_attendance_confirm は委託の時給を 0172 から時給×実働で扱う＝READY.md の「お金の式」）。源泉は区分（withholding_kind・裁定434）で決まり、給与の形に依らない。
begin;
set local lock_timeout = '10s';
select 'nox-project-proof', count(*) from public.orgs;   -- 貼り先証明（nox 本番＝9 行）

CREATE OR REPLACE FUNCTION public.staff_contract_set(p_membership_id uuid, p_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★2 0176（裁定356／399・v50）: スタッフ契約の書込＝staff_contracts（無ければ作る）＋memberships の入社日／退職日。鍵＝contract_kind（employee／parttime／contractor）・pay_kind（雇用＝hourly／monthly・委託＝daily／monthly_fixed／hourly＝★0267）・
--   hourly／monthly／daily／fixed_allowance（円・0 以上）・tax_class（甲／乙・null）・withholding_rate（0〜100・委託の既定 10.21）・invoice／reg_no・valid_from・min_month_h／max_month_h・max_consec・hire_date／leave_date。
--   owner＝org 全店／manager＝自店の staff（role 'staff'）のみ＝店長自身と他の店長の報酬は owner のみ（356）。鍵が無い項目は変えない・audit
declare
  v_org uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_m record; v_c record;
  v_k text;
  v_kind text; v_pk text;
  v_before jsonb; v_after jsonb;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' or p_patch = '{}'::jsonb then raise exception 'bad patch'; end if;
  select m.id, m.store_id, m.role, m.hire_date, m.leave_date, s.org_id into v_m from public.memberships m join public.stores s on s.id = m.store_id where m.id = p_membership_id;
  if v_m.id is null or v_m.org_id <> v_org then raise exception 'forbidden'; end if;
  if v_m.role not in ('manager','staff') then raise exception 'not staff'; end if;
  if not (v_role = 'owner' or (v_role = 'manager' and v_m.store_id = public.auth_store_id() and v_m.role = 'staff')) then raise exception 'forbidden'; end if;
  for v_k in select jsonb_object_keys(p_patch) loop
    if v_k not in ('contract_kind','pay_kind','hourly','monthly','daily','fixed_allowance','tax_class','withholding_rate','invoice','reg_no','valid_from','min_month_h','max_month_h','max_consec','hire_date','leave_date') then raise exception 'bad key'; end if;
  end loop;
  insert into public.staff_contracts (membership_id, org_id, store_id) values (p_membership_id, v_org, v_m.store_id) on conflict (membership_id) do nothing;
  select * into v_c from public.staff_contracts where membership_id = p_membership_id;
  v_before := to_jsonb(v_c) || jsonb_build_object('hire_date', v_m.hire_date, 'leave_date', v_m.leave_date);
  v_kind := coalesce(p_patch->>'contract_kind', v_c.contract_kind);
  v_pk   := coalesce(p_patch->>'pay_kind', v_c.pay_kind);
  if v_kind not in ('employee','parttime','contractor') then raise exception 'bad contract_kind'; end if;
  if v_pk not in ('hourly','monthly','daily','monthly_fixed') then raise exception 'bad pay_kind'; end if;
  -- ★0267（問い 102-1・裁定356 の案の字「委託＝時給×実働か固定報酬」に合わせる）: 委託にも時給（hourly）を許す＝委託＝daily／monthly_fixed／hourly・雇用（employee／parttime）＝hourly／monthly（雇用の日給・月額固定は今のまま断る）。
  --   額の検査・書く列・柵・監査は変えない（委託の時給は hourly 列＝雇用の時給と同じ）。固定手当の列（fixed_allowance）は今までどおり鍵があれば書く（委託の時給に手当を足さないのは画面と staffPayOf の側）。
  if (v_kind = 'contractor' and v_pk not in ('daily','monthly_fixed','hourly')) or (v_kind <> 'contractor' and v_pk not in ('hourly','monthly')) then raise exception 'bad pay_kind for contract'; end if;
  if p_patch ? 'hourly' and (jsonb_typeof(p_patch->'hourly') <> 'number' or (p_patch->>'hourly')::numeric < 0 or (p_patch->>'hourly')::numeric <> floor((p_patch->>'hourly')::numeric)) then raise exception 'bad hourly'; end if;
  if p_patch ? 'monthly' and jsonb_typeof(p_patch->'monthly') not in ('number','null') then raise exception 'bad monthly'; end if;
  if p_patch ? 'daily' and jsonb_typeof(p_patch->'daily') not in ('number','null') then raise exception 'bad daily'; end if;
  if p_patch ? 'fixed_allowance' and (jsonb_typeof(p_patch->'fixed_allowance') <> 'number' or (p_patch->>'fixed_allowance')::numeric < 0) then raise exception 'bad fixed_allowance'; end if;
  if p_patch ? 'tax_class' and p_patch->>'tax_class' is not null and p_patch->>'tax_class' not in ('甲','乙') then raise exception 'bad tax_class'; end if;
  if p_patch ? 'withholding_rate' and (jsonb_typeof(p_patch->'withholding_rate') <> 'number' or (p_patch->>'withholding_rate')::numeric < 0 or (p_patch->>'withholding_rate')::numeric > 100) then raise exception 'bad withholding_rate'; end if;
  if p_patch ? 'max_consec' and p_patch->>'max_consec' is not null and ((p_patch->>'max_consec')::numeric < 0 or (p_patch->>'max_consec')::numeric <> floor((p_patch->>'max_consec')::numeric)) then raise exception 'bad max_consec'; end if;
  update public.staff_contracts set
    contract_kind    = v_kind,
    pay_kind         = v_pk,
    hourly           = case when p_patch ? 'hourly'           then (p_patch->>'hourly')::int else hourly end,
    monthly          = case when p_patch ? 'monthly'          then nullif(p_patch->>'monthly', '')::int else monthly end,
    daily            = case when p_patch ? 'daily'            then nullif(p_patch->>'daily', '')::int else daily end,
    fixed_allowance  = case when p_patch ? 'fixed_allowance'  then (p_patch->>'fixed_allowance')::int else fixed_allowance end,
    tax_class        = case when p_patch ? 'tax_class'        then nullif(p_patch->>'tax_class', '') else tax_class end,
    withholding_rate = case when p_patch ? 'withholding_rate' then (p_patch->>'withholding_rate')::numeric else withholding_rate end,
    invoice          = case when p_patch ? 'invoice'          then left(nullif(trim(coalesce(p_patch->>'invoice', '')), ''), 40) else invoice end,
    reg_no           = case when p_patch ? 'reg_no'           then left(nullif(trim(coalesce(p_patch->>'reg_no', '')), ''), 20) else reg_no end,
    valid_from       = case when p_patch ? 'valid_from'       then nullif(p_patch->>'valid_from', '')::date else valid_from end,
    min_month_h      = case when p_patch ? 'min_month_h'      then nullif(p_patch->>'min_month_h', '')::numeric else min_month_h end,
    max_month_h      = case when p_patch ? 'max_month_h'      then nullif(p_patch->>'max_month_h', '')::numeric else max_month_h end,
    max_consec       = case when p_patch ? 'max_consec'       then nullif(p_patch->>'max_consec', '')::int else max_consec end,
    updated_at = now()
  where membership_id = p_membership_id;
  if p_patch ? 'hire_date' or p_patch ? 'leave_date' then
    update public.memberships set
      hire_date  = case when p_patch ? 'hire_date'  then nullif(p_patch->>'hire_date', '')::date  else hire_date end,
      leave_date = case when p_patch ? 'leave_date' then nullif(p_patch->>'leave_date', '')::date else leave_date end,
      updated_at = now()
    where id = p_membership_id;
  end if;
  select to_jsonb(c) || (select jsonb_build_object('hire_date', m.hire_date, 'leave_date', m.leave_date) from public.memberships m where m.id = p_membership_id) into v_after
    from public.staff_contracts c where c.membership_id = p_membership_id;
  perform public.audit_log_write('staff_contract_set', 'memberships:' || p_membership_id::text, v_before, v_after, v_m.store_id);
end $function$;
revoke execute on function public.staff_contract_set(uuid, jsonb) from public, anon;
grant execute on function public.staff_contract_set(uuid, jsonb) to authenticated;

commit;
