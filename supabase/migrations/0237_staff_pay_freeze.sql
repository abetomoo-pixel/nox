-- 0237_staff_pay_freeze（相談役 11/26 22:10 段ウ・#101・#186／起草 CC 2026-11-27）
-- 翻訳元：0232_staff_confirm_after_month.sql を当てた後の本番の staff_attendance_confirm（11/27 の読取・md5(prosrc) b1c71ce185dfc76f39c424755776944e）・0183 の payroll_period_locked_of（本番 md5 512166fa…）。
--   ★11/27 の積み直し（相談役 11:15）: 0232 の止め「period not ended」（その店の今の営業日の月以降は確定できない・#106）を 1 文字も変えずに残し、その上に #101・#186 を足した。
-- 何をするか：
--   1. staff_labor_confirmed に 3 列（withholding_kind・withholding・net）＝月の確定で源泉と手取りも凍結する（#186）。既存の行は null＝今の画面の計算のまま。
--   2. staff_attendance_confirm を作り直す（署名・ACL・監査の名前は同じ）：
--      (a) 契約の給与の形が月給・月額固定・日給の行は額を契約から検算（#101・'labor mismatch: monthly／daily …'）。契約が時給・契約の無い行は今のまま。
--      (b) 源泉の区分・額と社員の控除をサーバで出し直し、画面の値と照合して凍結（#186・'labor mismatch: withholding／deductions／net …'）。
--   3. payroll_period_locked_of のスタッフの分岐＝月の確定（staff_attendance_locks）か支払い済み（staff_labor_payments）で閉じる（#186）。
--      → payroll_withholding_override_set・payroll_employee_deductions_set（呼び出し元はこの 2 本だけ）が確定済みの月に 'period finalized'。
-- 関数の数・表の数は変わらない（525・133）。新しい関数なし・作り直し 2 本。
-- 当てる順：client（docs/tmp/staff_pay_1126/patches）を先に push → この mig（client が先でも後でも壊れない：旧の RPC は増えたキーを読まない・新しい RPC は値の無い行も通す。
--   ただし月給・日給の契約の人がいる店で、mig だけ先に当てると旧の画面は額 0 を送る＝'labor mismatch: monthly' で確定が止まる＝client が先）。
-- 検証（当てた後・SQL Editor）：docs/tmp/staff_pay_1126/0237_verify.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs;）。
--   select prosrc from pg_proc where proname in ('staff_attendance_confirm','payroll_period_locked_of'); で ★0237 の行があること。
begin;
set local lock_timeout = '5s';

-- ★11/27 積み直しの柵: 作り直す前の staff_attendance_confirm が 0232 の後の本文（CR を除いた md5 b1c71ce1…）でなければ止める（事前確認を飛ばして貼っても #106 の直しを消さない）。
do $guard$ begin
  if coalesce((select md5(replace(p.prosrc, E'\r', '')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'staff_attendance_confirm'), '') <> 'b1c71ce185dfc76f39c424755776944e' then
    raise exception '0237: staff_attendance_confirm is not the 0232 body (run 0237_precheck.sql)';
  end if;
end $guard$;

alter table public.staff_labor_confirmed
  add column withholding_kind text,
  add column withholding integer,
  add column net integer;
alter table public.staff_labor_confirmed add constraint staff_labor_confirmed_wh_check
  check ((withholding_kind is null or withholding_kind in ('none','hostess','other_204','manual')) and (withholding is null or withholding >= 0));
comment on column public.staff_labor_confirmed.withholding is '★0237（#186）: 確定のときの源泉（サーバで出し直した額）。null＝0237 より前の確定';

create or replace function public.payroll_period_locked_of(p_store_id uuid, p_period text, p_subject_kind text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- ★0237（段ウ・#186）: スタッフの錠＝月の確定（staff_attendance_locks）か支払い済み（staff_labor_payments）があれば閉じる。
  --   前は staff_payroll_runs（作る口が無い＝0 行）だけを見て、確定・支払い済みの後も指定額・社員の控除を変えられた。run の条件は互換で残す。
  select case when p_subject_kind = 'staff'
    then exists (select 1 from public.staff_attendance_locks l where l.store_id = p_store_id and l.period = p_period)
      or exists (select 1 from public.staff_labor_payments p where p.store_id = p_store_id and p.period = p_period)
      or exists (select 1 from public.staff_payroll_runs r where r.store_id = p_store_id and r.period = p_period and r.status in ('finalized','paid'))
    else exists (select 1 from public.payroll_runs r where r.store_id = p_store_id and r.period = p_period and r.status in ('finalized','paid')) end
$function$;

revoke execute on function public.payroll_period_locked_of(uuid, text, text) from public, anon, authenticated, service_role;

create or replace function public.staff_attendance_confirm(p_store_id uuid, p_period text, p_lock boolean, p_labor jsonb DEFAULT NULL::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0192: スタッフ勤怠の月の確定（p_lock=true＝owner／自店 manager）と解除（p_lock=false＝owner のみ）。audit 'staff_attendance_confirm'
-- ★0194（裁定445 ②）: p_lock=true のとき p_labor（スタッフ給与の確定額＝内訳つき）を同じトランザクションで凍結（staff_labor_confirmed・店×月を丸ごと置換）。解除で額も消す。
-- ★0200（裁定471）: 支払い済み（staff_labor_payments に行）の月は解除も再確定も 'paid period'＝先に支払い済みを取り消す。
-- ★0232（食い違い #106）: 確定（p_lock=true）は月が終わってから（今の営業日の月以降は 'period not ended'）。
--   時給制の行は時給×実働を再計算して一致を確認（裁定445 ①・端数は店設定 settings_json.labor_rounding＝down（既定・切捨て＝staffPayOf の floorYen）／up／round）
-- ★0237（段ウ・#101）: 契約の給与の形が月給・月額固定・日給の行は、額を契約から検算（月給＝monthly（無ければ fixed_allowance）・日給＝daily×days）。契約が時給・契約なしの行は今のまま。
-- ★0237（段ウ・#186）: 源泉の区分・額と手取りをサーバで出し直して凍結（withholding_kind・withholding・net）。区分＝staff_contracts.withholding_kind（旧 other_fee は other_204・空は委託＝none／他＝manual）・
--   額＝withholding_calc(区分, amount, 0, 今日（JST）)＝staffPayOf と同じ式（日数 0）・指定額（payroll_withholding_overrides）は自動の区分だけ・社員の控除（manual）は表の合計と照合。画面が送った値は照合だけ（送らない旧の画面でも通る）。
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_had  boolean;
  v_by   uuid := (select u.id from public.users u where u.auth_user_id = auth.uid() and u.is_active);
  v_rnd  text;
  v_n    integer := 0;
  v_total bigint := 0;
  v_calc integer;
  v_allow bigint;   -- ★0195（裁定450 の 6）: allowances の合計
  v_c    record;    -- ★0237: 契約（給与の形・額・源泉区分）
  v_base integer;   -- ★0237（#101）: 月額／日額
  v_kind text;      -- ★0237（#186）: 源泉区分（実際）
  v_ov   integer;   -- ★0237: 指定額
  v_wh   integer;   -- ★0237: 源泉
  v_ded  bigint;    -- ★0237: 社員の控除（表）
  v_cded bigint;    -- ★0237: 社員の控除（画面が送った行）
  v_net  integer;   -- ★0237: 手取り
  v_wtotal bigint := 0;   -- ★0237: 源泉の合計（監査）
  v_today date := (now() at time zone 'Asia/Tokyo')::date;   -- ★0237: 税率表の行を選ぶ日（staffPayOf の今日と同じ）
  r      record;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if p_store_id is null or p_lock is null then raise exception 'bad args'; end if;
  if p_period is null or p_period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'bad period'; end if;
  if not exists (select 1 from public.stores s where s.id = p_store_id and s.org_id = v_org) then raise exception 'forbidden'; end if;
  if not (v_role = 'owner' or (v_role = 'manager' and p_store_id = public.auth_store_id())) then raise exception 'forbidden'; end if;   -- ★0193（相談役確認待ち・推奨案）: 解除も自店の店長に（audit で追える）
  if exists (select 1 from public.staff_labor_payments p where p.store_id = p_store_id and p.period = p_period) then raise exception 'paid period'; end if;   -- ★0200（裁定471）: 支払い済みの月は解除も再確定も不可（先に staff_labor_unmark_paid）
  -- ★0232（食い違い #106）: 確定は月が終わってから＝その店の今の営業日の月か、それより後の月は 'period not ended'（月の途中で確定すると、店の端末のスタッフの打刻が月末まで 'confirmed' で止まり、確定額も途中の分で凍結された）。
  --   月末の最後の営業日（切替時刻の前）はまだその月＝翌営業日から押せる。解除（p_lock=false）は日付を見ない（前のまま）。
  if p_lock and p_period >= to_char(public.biz_date_of(p_store_id, now()), 'YYYY-MM') then raise exception 'period not ended'; end if;
  v_had := exists (select 1 from public.staff_attendance_locks l where l.store_id = p_store_id and l.period = p_period);
  if p_lock then
    insert into public.staff_attendance_locks (store_id, org_id, period, locked_by)
    values (p_store_id, v_org, p_period, (select u.id from public.users u where u.auth_user_id = auth.uid() and u.is_active))
    on conflict (store_id, period) do nothing;
    if p_labor is not null then   -- ★0194（裁定445 ②）: 確定と凍結を同一トランザクション（行＝{membership_id, pay_kind, hourly, minutes, time_pay, fixed, monthly, daily, days, amount, deductions, calc_version, allowances}＝★0195 allowances＝固定手当の内訳 [{name, amount}]・Σ amount＝fixed を RPC が検証（裁定450 の 6））
      if jsonb_typeof(p_labor) <> 'array' then raise exception 'bad labor'; end if;
      v_rnd := coalesce((select s.settings_json->>'labor_rounding' from public.stores s where s.id = p_store_id), 'down');
      if v_rnd not in ('down','up','round') then v_rnd := 'down'; end if;
      delete from public.staff_labor_confirmed where store_id = p_store_id and period = p_period;
      for r in select * from jsonb_to_recordset(p_labor) as x(membership_id uuid, pay_kind text, hourly integer, minutes integer, time_pay integer, fixed integer, monthly integer, daily integer, days integer, amount integer, deductions jsonb, calc_version text, allowances jsonb, withholding_kind text, withholding integer, net integer) loop
        if r.membership_id is null or r.amount is null or r.pay_kind is null then raise exception 'bad labor row'; end if;
        if r.pay_kind not in ('hourly','daily','monthly') then raise exception 'bad pay_kind'; end if;
        if r.amount < 0 or r.amount > 99999999 or coalesce(r.minutes, 0) < 0 or coalesce(r.hourly, 0) < 0 or coalesce(r.fixed, 0) < 0 or coalesce(r.time_pay, 0) < 0 then raise exception 'bad amount'; end if;
        if r.deductions is not null and jsonb_typeof(r.deductions) <> 'array' then raise exception 'bad deductions'; end if;
        if r.allowances is not null and jsonb_typeof(r.allowances) <> 'array' then raise exception 'bad allowances'; end if;   -- ★0195（M-80 追記②）
        if not exists (select 1 from public.memberships m where m.id = r.membership_id and m.store_id = p_store_id and m.role in ('owner','manager','staff')) then raise exception 'bad membership'; end if;
        -- ★0195（裁定450 の 6）: 固定手当の内訳 allowances の月額の合計＝fixed（client の合計を信用しない・裁定445 ①と同じ型・pay_kind に関係なく全行）
        if exists (select 1 from jsonb_array_elements(coalesce(r.allowances, '[]'::jsonb)) x where jsonb_typeof(x) <> 'object' or jsonb_typeof(x->'amount') <> 'number' or (x->>'amount')::numeric < 0 or (x->>'amount')::numeric <> floor((x->>'amount')::numeric) or coalesce(length(trim(x->>'name')), 0) = 0) then raise exception 'bad allowances'; end if;
        select coalesce(sum((x->>'amount')::bigint), 0) into v_allow from jsonb_array_elements(coalesce(r.allowances, '[]'::jsonb)) x;
        if v_allow <> coalesce(r.fixed, 0) then raise exception 'labor mismatch: fixed % <> sum(allowances) %', coalesce(r.fixed, 0), v_allow; end if;
        select sc.pay_kind, sc.contract_kind, sc.monthly, sc.daily, sc.fixed_allowance, sc.withholding_kind into v_c
          from public.staff_contracts sc where sc.membership_id = r.membership_id;   -- ★0237（行が無ければ全部 null）
        if v_c.pay_kind in ('monthly','monthly_fixed') then   -- ★0237（#101）: 月給・月額固定＝契約の月額
          v_base := coalesce(v_c.monthly, v_c.fixed_allowance, 0);
          if r.pay_kind <> 'monthly' or coalesce(r.monthly, 0) <> v_base or coalesce(r.time_pay, 0) <> 0 or coalesce(r.fixed, 0) <> 0 or r.amount <> v_base then
            raise exception 'labor mismatch: monthly amount % <> contract %', r.amount, v_base; end if;
        elsif v_c.pay_kind = 'daily' then   -- ★0237（#101）: 日給＝契約の日額 × 日数
          v_base := coalesce(v_c.daily, v_c.fixed_allowance, 0);
          if r.pay_kind <> 'daily' or coalesce(r.daily, 0) <> v_base or coalesce(r.time_pay, 0) <> 0 or coalesce(r.fixed, 0) <> 0 or r.amount <> v_base * coalesce(r.days, 0) then
            raise exception 'labor mismatch: daily amount % <> % x days %', r.amount, v_base, coalesce(r.days, 0); end if;
        end if;
        if r.pay_kind = 'hourly' then   -- ★裁定445 ①: 時給 × 実働 を再計算して一致（端数は店設定）
          v_calc := case v_rnd when 'up' then ceil(coalesce(r.hourly, 0) * coalesce(r.minutes, 0) / 60.0) when 'round' then round(coalesce(r.hourly, 0) * coalesce(r.minutes, 0) / 60.0) else floor(coalesce(r.hourly, 0) * coalesce(r.minutes, 0) / 60.0) end;
          if coalesce(r.time_pay, -1) <> v_calc then raise exception 'labor mismatch: time_pay % <> % (hourly % x minutes % / 60, %)', r.time_pay, v_calc, r.hourly, r.minutes, v_rnd; end if;
          if r.amount <> v_calc + coalesce(r.fixed, 0) then raise exception 'labor mismatch: amount % <> time_pay % + fixed %', r.amount, v_calc, coalesce(r.fixed, 0); end if;
        end if;
        -- ★0237（#186）: 源泉の区分・額・手取り（サーバで出し直す・画面の値は照合だけ）
        v_kind := case when v_c.withholding_kind = 'other_fee' then 'other_204'
                       when v_c.withholding_kind in ('none','hostess','other_204','manual') then v_c.withholding_kind
                       when v_c.contract_kind = 'contractor' then 'none' else 'manual' end;
        select o.amount into v_ov from public.payroll_withholding_overrides o
         where o.store_id = p_store_id and o.period = p_period and o.subject_kind = 'staff' and o.subject_id = r.membership_id;
        v_wh := case when v_kind in ('hostess','other_204') then coalesce(v_ov, public.withholding_calc(v_kind, r.amount, 0, v_today)) else 0 end;
        v_ded := case when v_kind = 'manual' then coalesce((select sum(d.amount) from public.payroll_employee_deductions d
                   where d.store_id = p_store_id and d.period = p_period and d.subject_kind = 'staff' and d.subject_id = r.membership_id and d.amount > 0), 0) else 0 end;
        select coalesce(sum((x->>'amount')::bigint), 0) into v_cded from jsonb_array_elements(coalesce(r.deductions, '[]'::jsonb)) x
         where jsonb_typeof(x) = 'object' and jsonb_typeof(x->'amount') = 'number' and (x->>'amount')::numeric > 0;
        if r.withholding_kind is not null and r.withholding_kind <> v_kind then raise exception 'labor mismatch: withholding_kind % <> %', r.withholding_kind, v_kind; end if;
        if r.withholding is not null and r.withholding <> v_wh then raise exception 'labor mismatch: withholding % <> %', r.withholding, v_wh; end if;
        if v_cded <> v_ded then raise exception 'labor mismatch: deductions % <> %', v_cded, v_ded; end if;
        v_net := r.amount - v_wh - v_ded::integer;
        if r.net is not null and r.net <> v_net then raise exception 'labor mismatch: net % <> %', r.net, v_net; end if;
        insert into public.staff_labor_confirmed (membership_id, org_id, store_id, period, pay_kind, hourly, minutes, time_pay, fixed, monthly, daily, days, amount, deductions, calc_version, confirmed_by, allowances, withholding_kind, withholding, net)
        values (r.membership_id, v_org, p_store_id, p_period, r.pay_kind, coalesce(r.hourly, 0), coalesce(r.minutes, 0), coalesce(r.time_pay, 0), coalesce(r.fixed, 0), coalesce(r.monthly, 0), coalesce(r.daily, 0), coalesce(r.days, 0), r.amount, coalesce(r.deductions, '[]'::jsonb), coalesce(r.calc_version, ''), v_by, coalesce(r.allowances, '[]'::jsonb), v_kind, v_wh, v_net);   -- ★0195: 固定手当の内訳も凍結 ★0237: 源泉・手取りも
        v_n := v_n + 1; v_total := v_total + r.amount; v_wtotal := v_wtotal + v_wh;
      end loop;
    end if;
  else
    delete from public.staff_attendance_locks where store_id = p_store_id and period = p_period;
    delete from public.staff_labor_confirmed where store_id = p_store_id and period = p_period;   -- ★0194（裁定445 ②）: 解除＝確定額も消す（見込みに戻る）
  end if;
  perform public.audit_log_write('staff_attendance_confirm', 'stores:' || p_store_id::text || ':' || p_period,
    jsonb_build_object('locked', v_had), jsonb_build_object('locked', p_lock, 'labor_rows', v_n, 'labor_total', v_total, 'labor_withholding_total', v_wtotal), p_store_id);   -- ★0237: 源泉の合計も   -- ★0194: 凍結の人数と合計も
end $function$;

revoke execute on function public.staff_attendance_confirm(uuid, text, boolean, jsonb) from public, anon;
grant execute on function public.staff_attendance_confirm(uuid, text, boolean, jsonb) to authenticated;

commit;
