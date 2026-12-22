-- 0361_customer_numbers_draft（顧客の数を直す・相談役 12/22 午後の 3・開発の CC・当てない＝合図は相談役・試走もしない）
--   翻訳元：本番の今の本文（pg_get_functiondef で 12/22 15:23 に読んだ・CR を除いて最後の mig と 1 字も同じ）。BANZEN からの翻訳は無い。
--     customer_list_summary（S2/下書き_0354_customers_period.sql:14）：土台 92e97eb95bdf0cf08ebf54b955310041 → 当てた後 64ff1005447fdedaaa5d472b9e5cb30c
--     customer_summary（0330:36）：土台 df75f6af63c4914cf84dcffdca8d848e → 当てた後 7a42d3d82bb11a852b46a8951d66652e
--     customer_sales_summary（0153:1630）：土台 81c424d5e5e48cddefe8ccd695ddda9b → 当てた後 92398212cbd847480affe7448ea28a62
--     store_hourly_aggregate（0096:65）：土台 b3b050110487d7d1499843851fc90a21 → 当てた後 6241792fc23dfbedaf0ef929e7cc95ce
--   直す物（どの行にも ★0361）：
--     A 売掛残高（customer_list_summary・customer_summary）：額 − 天引き済み − 回収済み（日報の remainOf と同じ式・report-board.tsx:90）。
--     B 顧客別売上（customer_sales_summary）：割引の行（kind = 'discount'・正の数で入る）を足さずに引く。会計グループごとに、その人の額の割合で分ける。
--     D 来店傾向（store_hourly_aggregate の p_customer_id）：checks.customer_id だけでなく check_customers の全員。p_customer_id が null の読み（分析）は 1 円も変わらない。
--     E 30・60 日の切れ目（customer_list_summary の days_since・churn_tier）：今日も最後の来店も、店の営業日（biz_date_of）で数える。
--   変えない所：引数・返す形・役の照らし・店の範囲・並び・累計と期間の額。関数・表・ポリシーの数（589／146／164）と ACL も変わらない。DB の行は 1 行も書かない。
-- 検証クエリ（読むだけ）：S2/検証_0361_customer_numbers_draft_台本.sql（先頭に select 'nox-project-proof', count(*) from public.orgs;）。役：S2/検証_0361_customer_numbers_draft_役.sql。
begin;

do $pre$ begin
  if (select md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'customer_list_summary') is distinct from '92e97eb95bdf0cf08ebf54b955310041' then raise exception '0361: customer_list_summary の土台が違う（md5）'; end if;
  if (select md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'customer_summary') is distinct from 'df75f6af63c4914cf84dcffdca8d848e' then raise exception '0361: customer_summary の土台が違う（md5）'; end if;
  if (select md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'customer_sales_summary') is distinct from '81c424d5e5e48cddefe8ccd695ddda9b' then raise exception '0361: customer_sales_summary の土台が違う（md5）'; end if;
  if (select md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'store_hourly_aggregate') is distinct from 'b3b050110487d7d1499843851fc90a21' then raise exception '0361: store_hourly_aggregate の土台が違う（md5）'; end if;
end $pre$;

-- ═══ customer_list_summary（S2/下書き_0354_customers_period.sql:14 の本文の上）═══
CREATE OR REPLACE FUNCTION public.customer_list_summary(p_store_id uuid DEFAULT NULL::uuid, p_include_dormant boolean DEFAULT false, p_period text DEFAULT 'all'::text)
 RETURNS TABLE(customer_id uuid, name text, furigana text, cast_id uuid, is_active boolean, visits integer, last_visit timestamp with time zone, total_spend bigint, active_bottles integer, open_receivable bigint, days_since integer, churn_tier text, period_visits integer, period_spend bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org   uuid := public.auth_org_id();
  v_role  text := public.auth_role();
  v_store uuid := public.auth_store_id();
  v_cast  uuid := public.auth_cast_id();
  v_back  interval;  -- ★0354: 期間（'3m'＝3 か月・'1y'＝1 年・'all'＝累計＝null）
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  -- ★0354: 期間の字を確かめ、さかのぼる長さにする（null は累計と同じ）
  if coalesce(p_period, 'all') not in ('3m', '1y', 'all') then raise exception 'bad period'; end if;
  v_back := case coalesce(p_period, 'all') when '3m' then interval '3 months' when '1y' then interval '1 year' else null end;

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
  -- ★0354: 店ごとに、期間の始まりの時刻（その店の今日の営業日から v_back さかのぼった日の、締めの時刻）を先に出す。
  --   伝票の営業日（biz_date_of＝現地時刻から締めを引いた日）がその日より後か同じ ⇔ 伝票の開始がこの時刻より後か同じ（同じ式・本番で 2 つの形の数が同じ事を確かめた）。
  --   締めの字は biz_date_of が確かめる（字が悪い店は biz_date_of が bad store settings で止まる＝今の他の関数と同じ）。
  cut as (
    select s.id as store_id,
           ((public.biz_date_of(s.id, now()) - v_back)::date::timestamp + make_interval(mins => (
             split_part(coalesce(nullif(trim(coalesce(s.settings_json, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00'), ':', 1)::int * 60
           + split_part(coalesce(nullif(trim(coalesce(s.settings_json, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00'), ':', 2)::int))) at time zone 'Asia/Tokyo' as since_ts
      from public.stores s
     where s.org_id = v_org and v_back is not null
  ),
  chk as (
    select c.id, c.started_at, c.total, c.customer_id as c1,
           (v_back is null or c.started_at >= (select k.since_ts from cut k where k.store_id = c.store_id)) as in_period  -- ★0354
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
               + case when me.rk = cnt.minrk then (chk.total - (chk.total / cnt.n) * cnt.n) else 0 end)::bigint as total_spend,
           -- ★0354: 期間の回数と金額（等分の式は total_spend と同じ）
           (count(*) filter (where chk.in_period))::int as period_visits,
           (sum((chk.total / cnt.n)
               + case when me.rk = cnt.minrk then (chk.total - (chk.total / cnt.n) * cnt.n) else 0 end) filter (where chk.in_period))::bigint as period_spend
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
      case when p.last_visit is null then null else public.biz_date_of(v.store_id, now()) - public.biz_date_of(v.store_id, p.last_visit) end as days_since,  -- ★0361: 店の営業日で数える（前は今＝日本の暦の日・来店＝世界時の日）
      coalesce(p.total_spend, 0)::bigint as total_spend,
      (select count(*)::int from public.bottle_keeps b
         where b.customer_id = v.id and b.status = 'active') as active_bottles,
      (select coalesce(sum(r.amount - r.deducted_amount - r.collected_amount), 0)::bigint from public.receivables r  -- ★0361: 残り＝額 − 天引き済み − 回収済み（日報と同じ式）
         where r.customer_id = v.id and r.status = 'open') as open_receivable,
      coalesce(p.period_visits, 0)::int as period_visits,  -- ★0354
      coalesce(p.period_spend, 0)::bigint as period_spend  -- ★0354
    from visible v
    left join per p on p.cust = v.id
  )
  select
    a.id, a.name, a.furigana, a.cast_id, a.is_active,
    a.visits, a.last_visit, a.total_spend, a.active_bottles, a.open_receivable,
    a.days_since,  -- ★0361
    case
      when a.last_visit is null then 'none'
      when a.days_since >= 60 then 'high'  -- ★0361
      when a.days_since >= 30 then 'mid'  -- ★0361
      else 'none'
    end as churn_tier,
    a.period_visits, a.period_spend  -- ★0354
  from agg a
  order by a.last_visit desc nulls last;
end $function$;

-- ═══ customer_summary（0330:36 の本文の上）═══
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
    (select coalesce(sum(r.amount - r.deducted_amount - r.collected_amount), 0)::bigint from public.receivables r  -- ★0361: 残り＝額 − 天引き済み − 回収済み（日報と同じ式）
       where r.customer_id = p_customer_id and r.status = 'open'),
    (select count(*)::int from public.bottle_keeps b
       where b.customer_id = p_customer_id and b.status = 'pending');   -- ★5 0173（裁定392）
end $function$;

-- ═══ customer_sales_summary（0153:1630 の本文の上）═══
CREATE OR REPLACE FUNCTION public.customer_sales_summary(p_store_id uuid, p_from date, p_to date)
 RETURNS TABLE(customer_id uuid, name text, amount bigint, check_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.auth_org_id(); v_store_org uuid;
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if p_store_id is null or p_from is null or p_to is null or p_from > p_to then raise exception 'bad range'; end if;
  select org_id into v_store_org from public.stores where id = p_store_id;
  if v_store_org is null or v_store_org <> v_org then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and p_store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  return query
    with chk as (
      select c.id from public.checks c
       where c.store_id = p_store_id and c.status = 'closed'
         and public.biz_date_of(p_store_id, c.started_at) between p_from and p_to
    ), cc as (
      select x.check_id, x.customer_id, x.position, count(*) over (partition by x.check_id) as n
        from public.check_customers x join chk on chk.id = x.check_id
    ), direct as (
      select l.check_id, l.pay_group, l.customer_id, l.line_total::bigint as amt  -- ★0361: 会計グループも持つ
        from public.check_lines l join chk on chk.id = l.check_id
       where l.customer_id is not null and l.kind <> 'discount'  -- ★0361: 割引の行は下で引く
    ), split as (
      select l.check_id, l.pay_group, cc.customer_id,  -- ★0361
             (l.line_total / cc.n)::bigint + case when cc.position = 0 then (l.line_total - (l.line_total / cc.n) * cc.n)::bigint else 0 end as amt
        from public.check_lines l join chk on chk.id = l.check_id join cc on cc.check_id = l.check_id
       where l.customer_id is null and l.kind <> 'discount'  -- ★0361
    ), u as (
      select * from direct union all select * from split
    ), per as (  -- ★0361: 伝票の会計グループごとの、1 人ずつの額（割引の前）
      select u.check_id, u.pay_group, u.customer_id, sum(u.amt)::bigint as amt from u group by u.check_id, u.pay_group, u.customer_id
    ), tot as (  -- ★0361: 会計グループごとの、割引でない行の合計 l と、引く割引 d（l より多くは引かない）
      select x.check_id, x.pay_group, x.l, least(x.d, x.l) as d
        from (select l.check_id, l.pay_group,
                     coalesce(sum(l.line_total) filter (where l.kind <> 'discount'), 0)::bigint as l,
                     coalesce(sum(l.line_total) filter (where l.kind = 'discount'), 0)::bigint as d
                from public.check_lines l join chk on chk.id = l.check_id group by l.check_id, l.pay_group) x
    ), cum as (  -- ★0361: 額の大きい人から足し上げた合計（端数を 1 円も余らせない・だれも 0 円より下にならない）
      select per.*, (sum(per.amt) over (partition by per.check_id, per.pay_group order by per.amt desc, per.customer_id rows unbounded preceding))::bigint as c1 from per
    ), net as (  -- ★0361: 割引を、その人の額の割合で分けて引く
      select cum.check_id, cum.customer_id,
             cum.amt - case when tot.l > 0 then tot.d * cum.c1 / tot.l - tot.d * (cum.c1 - cum.amt) / tot.l else 0 end as amt
        from cum join tot on tot.check_id = cum.check_id and tot.pay_group is not distinct from cum.pay_group
    )
    select net.customer_id, cu.name, sum(net.amt)::bigint, count(distinct net.check_id)::int  -- ★0361: u → net
      from net join public.customers cu on cu.id = net.customer_id  -- ★0361
     group by net.customer_id, cu.name  -- ★0361
     order by sum(net.amt) desc, cu.name;  -- ★0361
end $function$;

-- ═══ store_hourly_aggregate（0096:65 の本文の上）═══
CREATE OR REPLACE FUNCTION public.store_hourly_aggregate(p_store_id uuid, p_from date, p_to date, p_customer_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(biz_date date, dow integer, hour integer, sales bigint, check_count integer, guest_count integer, stay_min_sum bigint, stay_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org  uuid;
  v_role text;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  v_org  := public.auth_org_id();
  v_role := public.auth_role();
  if v_role not in ('owner','manager') then raise exception 'forbidden'; end if;
  -- 範囲検証（cast_sales_aggregate 写経: p_from<=p_to・上限92日）
  if p_from is null or p_to is null or p_from > p_to then raise exception 'bad range'; end if;
  if p_to - p_from > 92 then raise exception 'bad range'; end if;
  -- 店スコープ（null=owner の org 合算・manager は自店のみ）
  if p_store_id is null then
    if v_role <> 'owner' then raise exception 'forbidden'; end if;
  else
    perform 1 from public.stores s where s.id = p_store_id and s.org_id = v_org;
    if not found then raise exception 'forbidden'; end if;
    if not (v_role = 'owner' or p_store_id = public.auth_store_id()) then raise exception 'forbidden'; end if;
  end if;
  -- 対象全店の cutoff 検証（写経: 既定 06:00・不正は bad store settings）
  if exists (
    select 1 from public.stores s
    where s.org_id = v_org and (p_store_id is null or s.id = p_store_id)
      and coalesce(nullif(trim(coalesce(s.settings_json, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00')
          !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ) then raise exception 'bad store settings'; end if;

  return query
  with tstores as (
    select s.id,
           coalesce(nullif(trim(coalesce(s.settings_json, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00') as cutoff
    from public.stores s
    where s.org_id = v_org and (p_store_id is null or s.id = p_store_id)
  ),
  tc as (
    -- SL6a 同型: closed のみ。biz_date=(JST(started_at)−店別cutoff)::date・hour=JST 時計時刻
    select (timezone('Asia/Tokyo', c.started_at) - (ts.cutoff || ':00')::interval)::date as bdate,
           extract(hour from timezone('Asia/Tokyo', c.started_at))::int                  as hh,
           c.total, c.people, c.started_at, c.closed_at
    from public.checks c
    join tstores ts on ts.id = c.store_id
    where c.org_id = v_org and c.status = 'closed'
      and (p_customer_id is null or c.customer_id = p_customer_id
           or exists (select 1 from public.check_customers x where x.check_id = c.id and x.org_id = v_org and x.customer_id = p_customer_id))  -- ★0361: 1 人目だけでなく、伝票のお客様の全員
      and (timezone('Asia/Tokyo', c.started_at) - (ts.cutoff || ':00')::interval)::date between p_from and p_to
  )
  select tc.bdate,
         extract(dow from tc.bdate)::int,
         tc.hh,
         sum(tc.total)::bigint,
         count(*)::int,
         sum(coalesce(tc.people, 0))::int,
         sum(case when tc.closed_at is not null
                  then greatest(0, floor(extract(epoch from (tc.closed_at - tc.started_at)) / 60))::bigint
                  else 0 end)::bigint,
         count(*) filter (where tc.closed_at is not null)::int
  from tc
  group by 1, 2, 3
  order by 1, 3;
end $function$;

do $post$ begin
  if (select md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'customer_list_summary') is distinct from '64ff1005447fdedaaa5d472b9e5cb30c' then raise exception '0361: customer_list_summary の後の md5 が違う'; end if;
  if (select md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'customer_summary') is distinct from '7a42d3d82bb11a852b46a8951d66652e' then raise exception '0361: customer_summary の後の md5 が違う'; end if;
  if (select md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'customer_sales_summary') is distinct from '92398212cbd847480affe7448ea28a62' then raise exception '0361: customer_sales_summary の後の md5 が違う'; end if;
  if (select md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'store_hourly_aggregate') is distinct from '6241792fc23dfbedaf0ef929e7cc95ce' then raise exception '0361: store_hourly_aggregate の後の md5 が違う'; end if;
end $post$;

commit;
