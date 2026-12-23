-- 0362_month_report_new_repeat_draft（月報の新規・リピート・相談役 12/22 夜便の 4・開発の CC・★当てない＝合図は相談役・試走もしない）
--   翻訳元：日報の daily_report_repeat_ids（0350・前の来店の見方）と、0319 の「締めた日だけ」の決め。BANZEN からの翻訳は無い。
--   中身：読むだけの関数 1 本を足す。表・ポリシー・引き金は足さない。今ある関数は 1 つも触らない
--     （get_cast_sales・cast_sales_aggregate・daily_report_aggregate・daily_report_close・daily_report_reclose も触らない）。
--   ★版 2（相談役 12/23 朝の 3）：customer_list_summary だけ、性質を VOLATILE（書いていない時の既定）から STABLE（読むだけ）に変える 1 文を足した。本文は 1 字も変えない（md5 64ff1005447fdedaaa5d472b9e5cb30c のまま）。
--     上の「今ある関数は 1 つも触らない」は、この 1 本を除く。月報の関数（month_report_new_repeat）は版 1 と同じ。検証は 検証_0362_month_report_new_repeat_v2_draft_台本.sql／_役.sql。
--   返す物：締めた営業日ごとに 1 行＝日・新規の人・リピートの人・登録のない来客。画面が足して、通期・前期（〜15 日）・後期（16 日〜）と、率＝リピート ÷（新規＋リピート）を作る。
--     日ごとに返す訳：途中の月の前年同月比を「最初の N 営業日どうし」で比べられる・多くて 31 行＝1,000 行で切れない。
--   読める人：オーナー（会社の全店）・自店の店長とスタッフ（月報の画面に入れる人）。キャストは断る＝画面は「—」。
--   前提（12/22 20 時台の本番の読み）：関数 589・表 146・ポリシー 164。後：590／146／164。
--   検証クエリ＝検証_0362_month_report_new_repeat_draft_台本.sql（先頭は貼り先証明）。役＝検証_0362_month_report_new_repeat_draft_役.sql。
begin;
set local lock_timeout = '10s';

do $pre$
declare v_f int; v_t int; v_p int;
begin
  select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace), (select count(*) from pg_tables where schemaname = 'public'), (select count(*) from pg_policy) into v_f, v_t, v_p;
  if v_f <> 589 or v_t <> 146 or v_p <> 164 then raise exception '0362: 前提の数と違う（関数 % 表 % ポリシー %）＝数え直してから', v_f, v_t, v_p; end if;
  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'month_report_new_repeat') then raise exception '0362: month_report_new_repeat がもうある（当て直しをしない）'; end if;
end $pre$;

-- ★版 2：customer_list_summary の前の確かめ（1 本だけ・本文が 0361 の後と同じ・書く文が無い・今は v）
do $pre2$
declare v_n int; v_md5 text; v_src text; v_vol text;
begin
  select count(*), max(md5(replace(prosrc, chr(13), ''))), max(prosrc), max(provolatile::text) into v_n, v_md5, v_src, v_vol
    from pg_proc where pronamespace = 'public'::regnamespace and proname = 'customer_list_summary';
  if v_n <> 1 then raise exception '0362: customer_list_summary が % 本ある（1 本のはず）', v_n; end if;
  if v_md5 is distinct from '64ff1005447fdedaaa5d472b9e5cb30c' then raise exception '0362: customer_list_summary の本文が 0361 の後と違う（%）', v_md5; end if;
  if v_src ~* '\m(insert|update|delete|truncate|merge|perform|execute|nextval|setval|set_config)\M' then raise exception '0362: customer_list_summary の中に書く文がある'; end if;
  if v_vol is distinct from 'v' then raise exception '0362: customer_list_summary の性質が v でない（%）', v_vol; end if;
end $pre2$;

create function public.month_report_new_repeat(p_store_id uuid, p_period text)
 returns table(biz_date date, new_people integer, repeat_people integer, unregistered_guests integer)
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
-- ★0362（相談役 12/22 便 6・月報の新規・リピート）: 締めた営業日ごとの、新規の人・リピートの人・登録のない来客。1 日 1 行（多くて 31 行）。
--   数え方は日報（lib/nox/report/new-repeat.ts と daily_report_repeat_ids）と同じ＝会計済みの伝票の checks.customer_id ∪ check_customers.customer_id・その日に 2 回来ても 1 人・
--   その営業日の始まりより前に、この店の会計済みの伝票に居た人がリピート（前の来店の日は締めていなくても数える）。別の日に来れば、その日ごとに 1 人（延べ）。
--   登録のない来客＝伝票ごとの 人数 − 登録のあるお客様（0 より小さくしない）。締めた日の決めは 0319 と同じ（解除中の日は入れない）。
--   読むだけ＝監査なし。返すのは日と数だけ（お客様の id・名前・金額は返さない）。
declare
  v_org    uuid := public.auth_org_id();
  v_role   text := public.auth_role();
  v_sorg   uuid;
  v_set    jsonb;
  v_cut    text;
  v_first  date;
  v_last   date;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if p_store_id is null then raise exception 'bad input'; end if;
  if p_period is null or p_period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'bad period'; end if;
  select s.org_id, s.settings_json into v_sorg, v_set from public.stores s where s.id = p_store_id;
  if v_sorg is null or v_sorg <> v_org then raise exception 'forbidden'; end if;
  if (v_role = 'owner' or (v_role in ('manager', 'staff') and p_store_id = public.auth_store_id())) is not true then
    raise exception 'forbidden';
  end if;
  v_cut := coalesce(nullif(trim(coalesce(v_set, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00');
  if v_cut !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'bad store settings'; end if;
  select pb.period_start, pb.period_end into v_first, v_last from public.period_bounds(p_period) pb;

  return query
  -- （ここから下の 1 文が数の全部）
  --SELECT--
  with days as (
    select dr.biz_date as d,
           ((dr.biz_date::text || ' ' || v_cut)::timestamp at time zone 'Asia/Tokyo')       as t0,
           (((dr.biz_date + 1)::text || ' ' || v_cut)::timestamp at time zone 'Asia/Tokyo') as t1
      from public.daily_reports dr
     where dr.org_id = v_org and dr.store_id = p_store_id and dr.biz_date between v_first and v_last
       and not (dr.reopened_at is not null and dr.reclosed_at is null)
  ), ck as (
    select days.d, days.t0, c.id, c.customer_id, coalesce(c.people, 0) as people
      from days
      join public.checks c on c.org_id = v_org and c.store_id = p_store_id and c.status = 'closed'
                          and c.started_at >= days.t0 and c.started_at < days.t1
  ), mem as (
    select ck.d, ck.t0, ck.id, ck.customer_id as cust from ck where ck.customer_id is not null
    union
    select ck.d, ck.t0, ck.id, cc.customer_id from ck join public.check_customers cc on cc.check_id = ck.id
  ), firsts as (
    select x.cust, min(x.at) as at
      from (
        select k.customer_id as cust, k.started_at as at
          from public.checks k
         where k.org_id = v_org and k.store_id = p_store_id and k.status = 'closed' and k.customer_id in (select mem.cust from mem)
        union all
        select cc.customer_id, k.started_at
          from public.check_customers cc
          join public.checks k on k.id = cc.check_id
         where k.org_id = v_org and k.store_id = p_store_id and k.status = 'closed' and cc.customer_id in (select mem.cust from mem)
      ) x
     group by x.cust
  ), ppl as (
    select distinct mem.d, mem.t0, mem.cust from mem
  ), pn as (
    select ppl.d, count(*) filter (where firsts.at >= ppl.t0)::int as n_new, count(*) filter (where firsts.at < ppl.t0)::int as n_rep
      from ppl join firsts on firsts.cust = ppl.cust
     group by ppl.d
  ), un as (
    select ck.d, sum(greatest(ck.people - coalesce(m.n, 0), 0))::int as n_un
      from ck left join (select mem.id, count(*)::int as n from mem group by mem.id) m on m.id = ck.id
     group by ck.d
  )
  select days.d, coalesce(pn.n_new, 0), coalesce(pn.n_rep, 0), coalesce(un.n_un, 0)
    from days left join pn on pn.d = days.d left join un on un.d = days.d
   order by days.d;
end $function$;

revoke all on function public.month_report_new_repeat(uuid, text) from public, anon;
grant execute on function public.month_report_new_repeat(uuid, text) to authenticated;

-- ★版 2：性質だけを変える（本文・権限・SECURITY DEFINER・search_path は変わらない）
alter function public.customer_list_summary(uuid, boolean, text) stable;

do $post$ begin
  if (select md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'month_report_new_repeat') is distinct from 'c2d54dd5ecbea8c10d9366011bfe6ae0' then raise exception '0362: 後の md5 が違う'; end if;
  if has_function_privilege('anon', 'public.month_report_new_repeat(uuid, text)', 'execute') then raise exception '0362: anon が呼べる'; end if;
end $post$;

-- ★版 2：customer_list_summary の後の確かめ
do $post2$ begin
  if (select provolatile::text from pg_proc where oid = 'public.customer_list_summary(uuid, boolean, text)'::regprocedure) is distinct from 's' then raise exception '0362: customer_list_summary が stable になっていない'; end if;
end $post2$;

commit;
