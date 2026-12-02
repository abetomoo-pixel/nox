-- 0269_withholding_daily_paid_month_249（税の束・番号は相談役 12/2 17:07 の A-1 で付け直した＝本番の最後 0268（12/2 16:39）の次・当てない）（起草係 2026-12-02・相談役 16:20 の決め）
-- 翻訳元：supabase/migrations/0238_withholding_summary_all.sql の withholding_monthly_summary（最後の定義・本文の md5 1cfeb0f619fd92746aca49e5d0425898＝CR 抜き・docs/tmp/live_1129/fn/ の写しと同じ）。
-- 何をするか：源泉の納付管理の月次集計で、日次精算（daily_pays.kind 'settlement'）の源泉を数える月を、営業日の月 → 支払った日（created_at）の JST の月 に替える（#249・税理士の答え 12/2）。
-- 決め（相談役 12/2 16:20）：
--   1-A はい＝支払った日＝daily_pays.created_at（発行の時刻）・月の境目＝created_at at time zone 'Asia/Tokyo' の暦の月（給与・紹介料の塊と同じ書き方）。
--   1-B 今は替えない＝日払いの税率表の日付（daily_pay_issue の withholding_calc(…, p_biz_date)）と B-1 の W1 の税率の日は営業日のまま＝この mig は daily_pay_issue に触れない。
--   1-C 止めない＝納付を記録した月の日次精算の取消は今のまま通す（daily_pay_cancel に触れない・取消は cancelled_at is null で数えない＝今と同じ）。
--   1-D はい＝この mig を月 2 回払い B-1（裁定571・docs/tmp/pay_twice_1129/planB1/）より先に当て、B-1 の ④（withholding_monthly_summary）と ⑤（daily_pay_cancel の 'first half tax paid' の月）を、この mig の後の本文（md5 ab09f9027111a6d34188b0f219192e02）の上で作り直す。
--   1-F 税理士に聞く（Agoora に頼んだ）＝支払調書の年（裁定482）はこの mig で替えない。
--   変えない物：署名・戻りの列・ACL・オーナーだけの柵・給与（paid_at の月）・スタッフ（paid_on の月）・紹介料（paid_at の月）の塊・区分の分け方・納付の記録（withholding_payments）の鍵・取消の行を数えない事。お金の式（pay.ts・税率表）に触れない。
--   本番の今の行（12/2 16:10 の読み）：日次精算の行 0・納付の記録 0＝当てても過去の月の数は 1 円も動かない（docs/tmp/tax_1202/read_tax_1202_result.txt）。
-- 関数の数・表の数・ポリシーの数は変わらない（作り直し 1 本）。当てた後の本文の md5＝ab09f9027111a6d34188b0f219192e02（docs/tmp/tax_1202/mig249/ の下書きと番号の字だけ違う＝下書きの 2d028f6a… ではない）。
-- 事前確認：pre.sql（返りが貼り先証明の 1 行だけなら貼ってよい）。検証：ver.sql（1 文目＝select 'nox-project-proof', count(*) from public.orgs;）。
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
  --   キャストの給与の月（支払済みにした日時の月）は変えない。
  -- ★0269（#249・税理士の答え 2026-12-02「原則として実際に支払った月で統一する。日払いだけ営業日基準とする現在の仕様は修正が必要」）:
  --   日次精算の源泉の月を、営業日（daily_pays.biz_date）の月から、支払った日（daily_pays.created_at＝発行の時刻）の JST の月に替える。ほかの塊・区分・人数・額・期限の式は変えない。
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
      -- ★0201e ★8（税理士の回答 ③・相談役 11/11）: 月末の残り＝支払済みにした月（今のまま）＋日次精算で引いた源泉＝実際に日払いをした日（★0269: daily_pays.created_at の JST の日・旧 biz_date）の月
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
      select to_char(d.created_at at time zone 'Asia/Tokyo', 'YYYY-MM'),   -- ★0269（#249）: 支払った日の JST の月（旧: to_char(d.biz_date, 'YYYY-MM')＝営業日の月）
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
