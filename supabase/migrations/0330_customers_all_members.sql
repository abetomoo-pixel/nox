-- 0330_customers_all_members（門 18a・番号 0330＝別の枝が 0317〜を使う・起草＝当てない・相談役の合図の後に当てる）
--   決め：Agoora 12/14 12:00 の 1・2（来店回数と最終来店を伝票のお客様の全員に・使った金額は結びが無い間は全員で等分）・
--         相談役 12/14 夜の 13-2（主要客と再来店・新規と離反も全員・mig は 1 本に 5 本・全文を書き直す）。
--   紙：docs/tmp/plan_1203/G18_1214/当てる形_門18_1214.md の 7 節（段 1）・10 節・13 節。
--   中身（5 本・表・列・grant の形・関数の数は変えない）：
--     伝票のお客様の全員＝check_customers（check_id × customer_id）∪ checks.customer_id（1 人目と同じ値が残る・0153 より前の伝票は
--       check_customers が無く checks.customer_id だけ＝本番の closed の伝票で 209 件＝この形で拾う）。伝票の側は今のまま status = 'closed' だけ。
--     額＝伝票の合計（checks.total）をその伝票のお客様の人数で等分・1 円未満の残りは最初の 1 人（checks.customer_id、無ければ position の
--       一番小さい人）へ＝customer_sales_summary の split と同じ寄せ方。1 人の伝票は今と 1 円も違わない。
--     customer_summary       ：来店回数・最終来店・累計を全員で（累計は等分の額の和）。
--     customer_visit_history ：2 人目からの伝票も履歴に出す・金額（total）はその人の等分の額。
--     customer_list_summary  ：visits・last_visit・total_spend を全員で（days_since・churn_tier はその last_visit から＝今のまま）。
--     get_cast_customer_ranking：伝票の指名 1 件を、伝票に居るお客様の全員に 1 回ずつ数える（13-2 の 1・段 3 の結びの前の形）。
--     store_cohort_aggregate ：来店（visits）を伝票に居るお客様の全員で作る＝初来店の月・再訪・新規・離反も全員。
--   キャストの売上・バック・給与（check_nominations・ratio_weight・check_set_nominations）は触らない。customer_sales_summary も触らない（もう全員）。
--   翻訳元：本番の pg_get_functiondef（12/15 に読んだ・本文は 0023→0173／0028／0205／0031／0096 と同じ・違いは本番が CRLF の改行で入っている事だけ）。
--     本文の md5（本番・CRLF のまま・名前の順）：f9ea2e45…／94758e5d…／ff699152…／99a3cb02…／d505a134…。この mig の後は下の検証クエリの 2 に書く。
--   検証クエリ（当てた後・取引の文なし）：
--     select 'nox-project-proof', count(*) from public.orgs;
--     select proname, md5(replace(prosrc, E'\r\n', E'\n')) from pg_proc where pronamespace = 'public'::regnamespace
--       and proname in ('customer_summary','customer_visit_history','customer_list_summary','get_cast_customer_ranking','store_cohort_aggregate') order by 1;
--       -- 後（この mig・LF）：customer_list_summary b59739e6d3086a7eaf7694ff09dcc124／customer_summary df75f6af63c4914cf84dcffdca8d848e／
--       --   customer_visit_history 48a6afb96a83e6929b41b7e99a95a428／get_cast_customer_ranking f9a3a67b82cfc56af17faec72a1f564d／store_cohort_aggregate 6240b4687a2ca4332c8d7b69d7fea214
--       -- 前（本番・CRLF を LF にそろえた md5）：a50d6f7d…／c83aa2af…／1c2a1097…／a1b8307c…／6fb2c5fe…（同じ順）
--     select proname, count(*) from pg_proc where pronamespace = 'public'::regnamespace
--       and proname in ('customer_summary','customer_visit_history','customer_list_summary','get_cast_customer_ranking','store_cohort_aggregate') group by 1 order by 1;  -- どれも 1
--     select p.proname, has_function_privilege('anon', p.oid, 'execute') a, has_function_privilege('authenticated', p.oid, 'execute') u from pg_proc p
--      where p.pronamespace = 'public'::regnamespace and p.proname in ('customer_summary','customer_visit_history','customer_list_summary','get_cast_customer_ranking','store_cohort_aggregate') order by 1;  -- どれも false／true
--     select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace) as fn, (select count(*) from pg_tables where schemaname = 'public') as tbl;  -- 当てる前と同じ（12/15 の読みで 576／143・別の枝の mig が先に入ればその数）
begin;
set local lock_timeout = '10s';

-- ─────────────────────────────────────────────
-- (1) customer_summary（顧客の詳細の上の数）
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.customer_summary(p_customer_id uuid)
 RETURNS TABLE(customer_id uuid, visits integer, last_visit timestamp with time zone, total_spend bigint, active_bottles integer, open_receivable bigint, pending_bottles integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_cust public.customers;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;

  select * into v_cust from public.customers where id = p_customer_id and org_id = v_org;
  if not found then raise exception 'not found'; end if;

  -- 可視ガード（RLS と同じ判定を RPC 内で再現＝definer 迂回の物理保証）
  if not (
    (v_role = 'owner')
    or (v_role = 'manager' and v_cust.store_id = public.auth_store_id())
    or (v_role = 'staff' and public.auth_staff_can_crm() and v_cust.store_id = public.auth_store_id())
    or (v_role = 'cast'  and v_cust.cast_id = public.auth_cast_id())   -- 担当客のみ
  ) then
    raise exception 'forbidden';
  end if;

  -- ★0330（門 18a）: 伝票のお客様の全員（check_customers ∪ checks.customer_id）で数える・累計は伝票の合計を人数で等分（端数は最初の 1 人）
  return query
  with chk as (
    select c.id, c.started_at, c.total, c.customer_id as c1
      from public.checks c
     where c.org_id = v_org and c.status = 'closed'
       and (c.customer_id = p_customer_id
            or exists (select 1 from public.check_customers x
                        where x.check_id = c.id and x.org_id = v_org and x.customer_id = p_customer_id))
  ), mem as (
    select m.check_id, m.cust, min(m.rk) as rk
      from (select x.check_id, x.customer_id as cust, x.position as rk
              from public.check_customers x join chk on chk.id = x.check_id
             where x.org_id = v_org
            union all
            select chk.id, chk.c1, -1 from chk where chk.c1 is not null) m
     group by m.check_id, m.cust
  ), cnt as (
    select mem.check_id, count(*)::bigint as n, min(mem.rk) as minrk from mem group by mem.check_id
  ), sh as (
    select chk.id, chk.started_at,
           (chk.total / cnt.n)::bigint
           + case when me.rk = cnt.minrk then (chk.total - (chk.total / cnt.n) * cnt.n)::bigint else 0 end as amt
      from chk
      join cnt on cnt.check_id = chk.id
      join mem me on me.check_id = chk.id and me.cust = p_customer_id
  )
  select
    p_customer_id,
    (select count(*)::int from sh),
    (select max(sh.started_at) from sh),
    (select coalesce(sum(sh.amt), 0)::bigint from sh),
    (select count(*)::int from public.bottle_keeps b
       where b.customer_id = p_customer_id and b.status = 'active'),
    (select coalesce(sum(r.amount), 0)::bigint from public.receivables r
       where r.customer_id = p_customer_id and r.status = 'open'),
    (select count(*)::int from public.bottle_keeps b
       where b.customer_id = p_customer_id and b.status = 'pending');   -- ★5 0173（裁定392）
end $function$;
revoke execute on function public.customer_summary(uuid) from public, anon;
grant execute on function public.customer_summary(uuid) to authenticated;

-- ─────────────────────────────────────────────
-- (2) customer_visit_history（顧客の詳細の下の表）
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.customer_visit_history(p_customer_id uuid)
 RETURNS TABLE(check_id uuid, visited_at timestamp with time zone, total integer, seat_name text, nom_casts text[], status text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_cust public.customers;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;

  select * into v_cust from public.customers where id = p_customer_id and org_id = v_org;
  if not found then raise exception 'not found'; end if;

  -- 可視ガード（customer_summary 同型＝RLS と同じ判定を RPC 内で再現・definer 迂回の物理保証）
  if not (
    (v_role = 'owner')
    or (v_role = 'manager' and v_cust.store_id = public.auth_store_id())
    or (v_role = 'staff' and public.auth_staff_can_crm() and v_cust.store_id = public.auth_store_id())
    or (v_role = 'cast'  and v_cust.cast_id = public.auth_cast_id())   -- 担当客のみ
  ) then
    raise exception 'forbidden';
  end if;

  -- ★0330（門 18a）: 2 人目からの伝票も出す・金額はその人の等分の額（customer_summary と同じ式）
  return query
  with chk as (
    select c.id, c.started_at, c.total, c.customer_id as c1, c.seat_id, c.status as st
      from public.checks c
     where c.org_id = v_org and c.status = 'closed'
       and (c.customer_id = p_customer_id
            or exists (select 1 from public.check_customers x
                        where x.check_id = c.id and x.org_id = v_org and x.customer_id = p_customer_id))
  ), mem as (
    select m.check_id, m.cust, min(m.rk) as rk
      from (select x.check_id, x.customer_id as cust, x.position as rk
              from public.check_customers x join chk on chk.id = x.check_id
             where x.org_id = v_org
            union all
            select chk.id, chk.c1, -1 from chk where chk.c1 is not null) m
     group by m.check_id, m.cust
  ), cnt as (
    select mem.check_id, count(*)::bigint as n, min(mem.rk) as minrk from mem group by mem.check_id
  )
  select
    chk.id,
    chk.started_at,
    ((chk.total / cnt.n)
     + case when me.rk = cnt.minrk then (chk.total - (chk.total / cnt.n) * cnt.n) else 0 end)::int,
    s.name,
    (select array_agg(ca.name order by n.position)
       from public.check_nominations n
       join public.casts ca on ca.id = n.cast_id and ca.org_id = v_org
      where n.check_id = chk.id and n.org_id = v_org),
    chk.st
  from chk
  join cnt on cnt.check_id = chk.id
  join mem me on me.check_id = chk.id and me.cust = p_customer_id
  left join public.seats s on s.id = chk.seat_id and s.org_id = v_org
  order by chk.started_at desc
  limit 20;
end $function$;
revoke execute on function public.customer_visit_history(uuid) from public, anon;
grant execute on function public.customer_visit_history(uuid) to authenticated;

-- ─────────────────────────────────────────────
-- (3) customer_list_summary（顧客の一覧の数）
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.customer_list_summary(p_store_id uuid DEFAULT NULL::uuid, p_include_dormant boolean DEFAULT false)
 RETURNS TABLE(customer_id uuid, name text, furigana text, cast_id uuid, is_active boolean, visits integer, last_visit timestamp with time zone, total_spend bigint, active_bottles integer, open_receivable bigint, days_since integer, churn_tier text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org   uuid := public.auth_org_id();
  v_role  text := public.auth_role();
  v_store uuid := public.auth_store_id();
  v_cast  uuid := public.auth_cast_id();
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;

  return query
  with visible as (
    select cu.*
    from public.customers cu
    where cu.org_id = v_org
      and (v_role = 'owner' or cu.store_id = v_store)           -- 店スコープ
      and (
        v_role in ('owner','manager')
        or (v_role = 'staff' and public.auth_staff_can_crm())
        or (v_role = 'cast'  and cu.cast_id = v_cast)            -- 担当客のみ
      )
      and (p_store_id is null or cu.store_id = p_store_id)       -- owner の店絞り込み任意
      and (cu.is_active or (p_include_dormant and v_role <> 'cast'))  -- 休眠込みは owner/manager のみ・cast には返さない
  ),
  -- ★0330（門 18a）: 見える顧客が居る closed の伝票（全員＝check_customers ∪ checks.customer_id）・人数は伝票の全員で数える（見えない人も分母に入る）
  chk as (
    select c.id, c.started_at, c.total, c.customer_id as c1
      from public.checks c
     where c.org_id = v_org and c.status = 'closed'
       and (c.customer_id in (select v.id from visible v)
            or exists (select 1 from public.check_customers x
                        where x.check_id = c.id and x.org_id = v_org and x.customer_id in (select v2.id from visible v2)))
  ),
  mem as (
    select m.check_id, m.cust, min(m.rk) as rk
      from (select x.check_id, x.customer_id as cust, x.position as rk
              from public.check_customers x join chk on chk.id = x.check_id
             where x.org_id = v_org
            union all
            select chk.id, chk.c1, -1 from chk where chk.c1 is not null) m
     group by m.check_id, m.cust
  ),
  cnt as (
    select mem.check_id, count(*)::bigint as n, min(mem.rk) as minrk from mem group by mem.check_id
  ),
  per as (
    select me.cust,
           count(*)::int as visits,
           max(chk.started_at) as last_visit,
           sum((chk.total / cnt.n)
               + case when me.rk = cnt.minrk then (chk.total - (chk.total / cnt.n) * cnt.n) else 0 end)::bigint as total_spend
      from mem me
      join chk on chk.id = me.check_id
      join cnt on cnt.check_id = me.check_id
     group by me.cust
  ),
  agg as (
    select
      v.id, v.name, v.furigana, v.cast_id, v.is_active,
      coalesce(p.visits, 0)::int as visits,
      p.last_visit as last_visit,
      coalesce(p.total_spend, 0)::bigint as total_spend,
      (select count(*)::int from public.bottle_keeps b
         where b.customer_id = v.id and b.status = 'active') as active_bottles,
      (select coalesce(sum(r.amount), 0)::bigint from public.receivables r
         where r.customer_id = v.id and r.status = 'open') as open_receivable
    from visible v
    left join per p on p.cust = v.id
  )
  select
    a.id, a.name, a.furigana, a.cast_id, a.is_active,
    a.visits, a.last_visit, a.total_spend, a.active_bottles, a.open_receivable,
    case when a.last_visit is null then null
         else ((now() at time zone 'Asia/Tokyo')::date - a.last_visit::date) end as days_since,
    case
      when a.last_visit is null then 'none'
      when ((now() at time zone 'Asia/Tokyo')::date - a.last_visit::date) >= 60 then 'high'
      when ((now() at time zone 'Asia/Tokyo')::date - a.last_visit::date) >= 30 then 'mid'
      else 'none'
    end as churn_tier
  from agg a
  order by a.last_visit desc nulls last;
end $function$;
revoke execute on function public.customer_list_summary(uuid, boolean) from public, anon;
grant execute on function public.customer_list_summary(uuid, boolean) to authenticated;

-- ─────────────────────────────────────────────
-- (4) get_cast_customer_ranking（分析の主要客）
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_cast_customer_ranking(p_store_id uuid, p_period text, p_cast_id uuid)
 RETURNS TABLE(customer_id uuid, customer_name text, hon_count integer, jonai_count integer, dohan_count integer, total_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org      uuid;
  v_role     text;
  v_settings jsonb;
  v_cutoff   text;
  v_first    date;
  v_start    timestamptz;
  v_end      timestamptz;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if p_period is null or p_period !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'bad period'; end if;
  select s.org_id, s.settings_json into v_org, v_settings from public.stores s where s.id = p_store_id;
  if v_org is null or v_org <> public.auth_org_id() then raise exception 'forbidden'; end if;
  -- owner は org 全店・manager は自店のみ
  if not (public.auth_role() = 'owner' or p_store_id = public.auth_store_id()) then
    raise exception 'forbidden';
  end if;
  v_role := public.auth_role();
  if v_role = 'staff' then raise exception 'forbidden'; end if;       -- D6a: cast 別客データは castMng 領域
  if v_role not in ('owner','manager') then raise exception 'forbidden'; end if;  -- cast 本人も初版は不可
  v_cutoff := coalesce(nullif(trim(coalesce(v_settings, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00');
  if v_cutoff !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'bad store settings'; end if;
  select pb.period_start into v_first from public.period_bounds(p_period) pb;  -- ★写像単一ソース（get_cast_ranking と同一）
  v_start := ((v_first::text || ' ' || v_cutoff))::timestamp at time zone 'Asia/Tokyo';
  v_end   := ((((v_first + interval '1 month')::date)::text || ' ' || v_cutoff))::timestamp at time zone 'Asia/Tokyo';

  -- ★0330（門 18a・相談役 13-2 の 1）: 伝票の指名 1 件を、伝票に居るお客様の全員（check_customers ∪ checks.customer_id）に 1 回ずつ数える・客なし指名は今のまま脱落
  return query
  with chk as (
    select c.id, c.nom_type, c.customer_id as c1
      from public.checks c
     where c.org_id = v_org and c.store_id = p_store_id and c.status = 'closed'
       and c.started_at >= v_start and c.started_at < v_end
  ), mem as (
    select x.check_id, x.customer_id as cust
      from public.check_customers x join chk on chk.id = x.check_id
     where x.org_id = v_org
    union
    select chk.id, chk.c1 from chk where chk.c1 is not null
  ), nom_counts as (
    select me.cust,
           count(*) filter (where chk.nom_type = 'hon')   as hon,
           count(*) filter (where chk.nom_type = 'jonai') as jonai,
           count(*) filter (where chk.nom_type = 'dohan') as dohan
    from public.check_nominations n
    join chk on chk.id = n.check_id
    join mem me on me.check_id = chk.id
    where n.org_id = v_org
      and n.cast_id = p_cast_id                    -- ★対象 cast 絞り
    group by me.cust
  )
  select nc.cust,
         cu.name,
         coalesce(nc.hon, 0)::int,
         coalesce(nc.jonai, 0)::int,
         coalesce(nc.dohan, 0)::int,
         (coalesce(nc.hon, 0) + coalesce(nc.jonai, 0) + coalesce(nc.dohan, 0))::int as total_count
  from nom_counts nc
  join public.customers cu on cu.id = nc.cust    -- 客名解決（is_active 不問・過去/休眠客も名前表示）
  order by (coalesce(nc.hon, 0) + coalesce(nc.jonai, 0) + coalesce(nc.dohan, 0)) desc,
           cu.name asc;
end $function$;
revoke execute on function public.get_cast_customer_ranking(uuid, text, uuid) from public, anon;
grant execute on function public.get_cast_customer_ranking(uuid, text, uuid) to authenticated;

-- ─────────────────────────────────────────────
-- (5) store_cohort_aggregate（分析の再来店・新規と離反）
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.store_cohort_aggregate(p_store_id uuid, p_from_month text, p_months integer)
 RETURNS TABLE(cohort_month text, month_offset integer, customer_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org   uuid;
  v_role  text;
  v_start date;
  v_limit date;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  v_org  := public.auth_org_id();
  v_role := public.auth_role();
  if v_role not in ('owner','manager') then raise exception 'forbidden'; end if;
  if p_from_month is null or p_from_month !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then raise exception 'bad period'; end if;
  if p_months is null or p_months < 1 or p_months > 12 then raise exception 'bad range'; end if;
  if p_store_id is null then
    if v_role <> 'owner' then raise exception 'forbidden'; end if;
  else
    perform 1 from public.stores s where s.id = p_store_id and s.org_id = v_org;
    if not found then raise exception 'forbidden'; end if;
    if not (v_role = 'owner' or p_store_id = public.auth_store_id()) then raise exception 'forbidden'; end if;
  end if;
  if exists (
    select 1 from public.stores s
    where s.org_id = v_org and (p_store_id is null or s.id = p_store_id)
      and coalesce(nullif(trim(coalesce(s.settings_json, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00')
          !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ) then raise exception 'bad store settings'; end if;

  v_start := to_date(p_from_month || '-01', 'YYYY-MM-DD');
  v_limit := (v_start + make_interval(months => p_months))::date;

  return query
  with tstores as (
    select s.id,
           coalesce(nullif(trim(coalesce(s.settings_json, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00') as cutoff
    from public.stores s
    where s.org_id = v_org and (p_store_id is null or s.id = p_store_id)
  ),
  ck as (
    select c.id, c.customer_id as c1,
           date_trunc('month',
             (timezone('Asia/Tokyo', c.started_at) - (ts.cutoff || ':00')::interval)::date)::date as vmonth
    from public.checks c
    join tstores ts on ts.id = c.store_id
    where c.org_id = v_org and c.status = 'closed'
  ),
  visits as (
    -- 顧客×来店月（distinct）。全履歴＝初来店月の確定に窓外も必要
    -- ★0330（門 18a・相談役 13-2 の 2）: 来店は伝票に居るお客様の全員（check_customers ∪ checks.customer_id）
    select m.cust as customer_id, m.vmonth
    from (select ck.c1 as cust, ck.vmonth from ck where ck.c1 is not null
          union all
          select x.customer_id, ck.vmonth from public.check_customers x join ck on ck.id = x.check_id where x.org_id = v_org) m
    group by 1, 2
  ),
  firsts as (
    select v.customer_id, min(v.vmonth) as cmonth from visits v group by 1
  ),
  cohorts as (
    select f.customer_id, f.cmonth
    from firsts f
    where f.cmonth >= v_start and f.cmonth < v_limit
  )
  select to_char(co.cmonth, 'YYYY-MM'),
         (((extract(year from v.vmonth) - extract(year from co.cmonth)) * 12)
           + (extract(month from v.vmonth) - extract(month from co.cmonth)))::int,
         count(distinct v.customer_id)::int
  from cohorts co
  join visits v on v.customer_id = co.customer_id
  where v.vmonth >= co.cmonth
  group by 1, 2
  order by 1, 2;
end $function$;
revoke execute on function public.store_cohort_aggregate(uuid, text, integer) from public, anon;
grant execute on function public.store_cohort_aggregate(uuid, text, integer) to authenticated;

commit;
