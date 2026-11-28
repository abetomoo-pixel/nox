-- 0238_withholding_summary_all（相談役 11/26 22:10 段ウ・#247・#248／起草 CC 2026-11-27）
-- 翻訳元：0201e_money_requests.sql の withholding_monthly_summary（本番の本文 md5 44db1972…＝\r 込み・\r 抜き 51421065…）。
-- 前提：0237（staff_labor_confirmed.withholding_kind／withholding）が先に当たっていること（precheck で確かめる）。
-- 何をするか：源泉所得税の納付管理の月次集計を作り直す（署名・戻りの列・ACL・権限の判定＝オーナーだけ は同じ）。
--   #247：区分「給与」（manual）の人が社員の控除に手で入れた源泉所得税を「給与（雇用）」に足す・区分で行を分ける（雇用の人にホステス等を選んだ分は「報酬・料金（委託）」へ）。
--   #248：スタッフの給与の源泉（支払い済みの月）と紹介料の源泉（支払った月）を足す。
--   キャストの給与の月（支払済みにした日時の月）と日払いの月は変えない。納付の記録（withholding_payments）の鍵（月×区分）は同じ。
-- 関数の数・表の数は変わらない（525・133）。新しい関数なし・作り直し 1 本。
-- 検証（当てた後）：docs/tmp/wh_sum_1126/0238_verify.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs;）。
begin;
set local lock_timeout = '5s';

create or replace function public.withholding_monthly_summary()
 RETURNS TABLE(target_month text, tax_category text, headcount integer, gross_total bigint, withholding_total bigint, deadline date, paid_on date)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
begin
  -- ★0238（段ウ・#247・#248）: 集計に 3 つを足す＝(a) 給与（キャスト）の区分「給与」（manual）の人が「社員の控除」に手で入れた源泉所得税（employeeDeductions の kind income_tax）、
  --   (b) スタッフの給与の源泉（0237 で凍結した staff_labor_confirmed.withholding／manual は deductions の income_tax・支払い済み＝staff_labor_payments の paid_on の月）、
  --   (c) 紹介料の源泉（referral_payouts の status paid・withholding > 0・paid_at の JST の月＝外交員報酬＝報酬・料金）。
  --   区分（tax_category）は源泉の区分で分ける＝manual は「雇用」（給与の納付書）・hostess／other_204（旧 other_fee）は「委託」（報酬・料金の納付書）。区分の無い古い明細は今のまま taxMode。
  --   キャストの給与の月（支払済みにした日時の月）と日払いの月（営業日の月）は変えない（#23 は別）。
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if v_role <> 'owner' then raise exception 'forbidden'; end if;

  return query
  select
    m.pay_month,
    m.cat,
    m.cnt,
    m.g,
    m.w,
    (to_date(m.pay_month || '-01', 'YYYY-MM-DD') + interval '1 month' + interval '9 days')::date,
    wp.paid_on
  from (
    select
      x.pay_month,
      x.cat,
      sum(x.n)::integer as cnt,
      coalesce(sum(x.gross), 0)::bigint as g,
      coalesce(sum(x.wh), 0)::bigint as w
    from (
      -- ★0201e ★8（税理士の回答 ③・相談役 11/11）: 月末の残り＝支払済みにした月（今のまま）＋日次精算で引いた源泉＝実際に日払いをした日（daily_pays.biz_date）の月
      select to_char(r.paid_at at time zone 'Asia/Tokyo', 'YYYY-MM') as pay_month,
             case when s.breakdown_json->'pay'->>'withholdingKind' = 'manual' then '雇用'   -- ★0238（#247）: 源泉の区分で分ける
                  when s.breakdown_json->'pay'->>'withholdingKind' in ('hostess','other_204','other_fee') then '委託'
                  else coalesce(s.breakdown_json->'pay'->>'taxMode', '(未凍結)') end as cat,
             1 as n,
             coalesce((s.breakdown_json->'pay'->>'gross')::bigint, 0) as gross,
             coalesce((s.breakdown_json->'pay'->>'withholding')::bigint, 0)
               + coalesce((select sum((e->>'amount')::bigint) from jsonb_array_elements(case when jsonb_typeof(s.breakdown_json->'pay'->'employeeDeductions') = 'array' then s.breakdown_json->'pay'->'employeeDeductions' else '[]'::jsonb end) e
                            where e->>'kind' = 'income_tax' and jsonb_typeof(e->'amount') = 'number'), 0) as wh   -- ★0238（#247）: 社員の控除の源泉所得税（手入力）
        from public.payslips s
        join public.payroll_runs r on r.id = s.run_id
       where r.org_id = v_org
         and r.status = 'paid'
      union all
      -- ★0201e ★8（相談役 11/12）: 日次精算の区分＝払った時点の区分（daily_pays.withholding_category・NOT NULL・daily_pay_issue が cast_tax_profiles.mode＝委託／雇用 を書く）＝後から区分を変えても動かない
      select to_char(d.biz_date, 'YYYY-MM'),
             d.withholding_category,
             0,
             0,
             coalesce(d.withholding, 0)::bigint
        from public.daily_pays d
       where d.org_id = v_org
         and d.kind = 'settlement'
         and d.cancelled_at is null
         and coalesce(d.withholding, 0) > 0
      union all
      -- ★0238（#248 (b)）: スタッフの給与＝支払い済み（staff_labor_payments の paid_on の月）・0237 で凍結した区分と源泉（凍結の無い 0237 より前の行・区分 none は数えない）
      select to_char(p.paid_on, 'YYYY-MM'),
             case when c.withholding_kind = 'manual' then '雇用' else '委託' end,
             1,
             c.amount::bigint,
             case when c.withholding_kind = 'manual'
                  then coalesce((select sum((e->>'amount')::bigint) from jsonb_array_elements(c.deductions) e where e->>'kind' = 'income_tax' and jsonb_typeof(e->'amount') = 'number'), 0)
                  else coalesce(c.withholding, 0)::bigint end
        from public.staff_labor_confirmed c
        join public.staff_labor_payments p on p.store_id = c.store_id and p.period = c.period
       where c.org_id = v_org
         and c.withholding_kind in ('manual','hostess','other_204')
      union all
      -- ★0238（#248 (c)）: 紹介料の源泉（外交員報酬＝報酬・料金）＝支払った日時（paid_at）の JST の月
      select to_char(rp.paid_at at time zone 'Asia/Tokyo', 'YYYY-MM'),
             '委託',
             0,
             0,
             rp.withholding::bigint
        from public.referral_payouts rp
       where rp.org_id = v_org
         and rp.status = 'paid'
         and rp.paid_at is not null
         and coalesce(rp.withholding, 0) > 0
    ) x
    group by 1, 2
  ) m
  left join public.withholding_payments wp
    on wp.org_id = v_org
   and wp.target_month = m.pay_month
   and wp.tax_category = m.cat
  order by m.pay_month desc, m.cat;
end $function$;

revoke execute on function public.withholding_monthly_summary() from public, anon;
grant execute on function public.withholding_monthly_summary() to authenticated;

commit;
