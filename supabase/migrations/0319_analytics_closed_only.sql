-- 0319_analytics_closed_only（門 17・288・起草＝当てない・当てるのは相談役の合図の後）
--   中身：分析の画面用の関数 3 本を足す（analytics_cast_ranking・analytics_category_aggregate・analytics_hourly_aggregate）。今の 3 本（get_cast_ranking・store_category_aggregate・store_hourly_aggregate）は 1 字も変えない。
--   決め：当てる形_門17_1214.md 1 節 288・問い 4（Agoora 12/14＝分析の画面だけ）。案 (1)／(2) は受けが無い＝推しの (2)（別の関数・今の関数に触れない＝ホーム・キャストの一覧・/mine・顧客の画面が変わらない事を md5 で言い切れる）。
--     分析のほかの表 4 本（get_cast_sales・get_store_nom_counts・store_cohort_aggregate・get_cast_customer_ranking）は入れていない（受け待ち＝報告_門17_作り_1215.md の夜の決め）。
--   絞り：会計済みの伝票のうち、その店・その営業日（JST の started_at − 店の締めの時刻）に daily_reports の行がある物だけ（0010「行の存在＝締め済み」）。全店（p_store_id null）の時も店ごとに見る。
--   ★夜便 3（相談役 12/14 夜 決め 4）：解除中の日（reopened_at あり・reclosed_at なし）は締めた日に入れない（daily_report_* の解除中の判定と同じ形）。
--   翻訳元：本番の pg_get_functiondef（12/15 に読んだ）。get_cast_ranking md5 92001dfd59f33f61bed3733b3453e0d3（0262）・store_category_aggregate md5 6fd1bd7bab232057112776b54d1c11f3・store_hourly_aggregate md5 b3b050110487d7d1499843851fc90a21（0096）。
--     違い：名前・頭の注・役の柵（owner と manager）・ランキングのキャストの 279 の塊を外した・時間帯の p_customer_id を外した・締めた日の 1 行（4 か所）。
--   数：関数 +3・表 ±0・ポリシー ±0（f0 の関数の数の pin は当てた後に張り替え）。
--   二重防御：冒頭の null guard（3 本とも元のまま）・revoke public, anon／grant authenticated, service_role（元の 3 本と同じ ACL）。
--   本文の md5：analytics_cast_ranking 2da3ad94d466bea2592a03e5ffee860a・analytics_category_aggregate 3a3626843d41cd81ea282a1ad16152cd・analytics_hourly_aggregate 5a8bfffa9f93a123bf838cbc653930b2
--   検証クエリ（Run の前に URL の ref を目視・先頭に貼り先証明）：
--     select 'nox-project-proof', count(*) from public.orgs;
--     select proname, md5(replace(prosrc, chr(13), '')), proacl::text from pg_proc where pronamespace = 'public'::regnamespace and proname in ('analytics_cast_ranking','analytics_category_aggregate','analytics_hourly_aggregate') order by 1;
--       -- 期待：3 行・2da3ad94d466bea2592a03e5ffee860a／3a3626843d41cd81ea282a1ad16152cd／5a8bfffa9f93a123bf838cbc653930b2・{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}
--     select proname, md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('get_cast_ranking','store_category_aggregate','store_hourly_aggregate') order by 1;
--       -- 期待：当てる前と同じ＝92001dfd59f33f61bed3733b3453e0d3／6fd1bd7bab232057112776b54d1c11f3／b3b050110487d7d1499843851fc90a21
--     select count(*) from pg_proc where pronamespace = 'public'::regnamespace;   -- 期待：当てる前＋3
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.analytics_cast_ranking(p_store_id uuid, p_period text)
 RETURNS TABLE(rank integer, cast_id uuid, cast_name text, hon_count integer, jonai_count integer, dohan_count integer, is_self boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0319（門 17・288・Agoora 12/14 の決め 問い 4＝分析の画面だけ・推しの (2)＝分析用の別の関数）: get_cast_ranking（0262）と同じ数え方＋締めた日（daily_reports の行がある営業日）の伝票だけ。
--   分析の画面（analytics-board）だけが呼ぶ。役は owner と manager だけ（分析は staff・cast に開かない＝キャストの 279 の絞りは持たない）。
--   ★数え方を直す時は get_cast_ranking と両方を直す（片方だけ直さない）。
declare
  v_org      uuid;
  v_settings jsonb;
  v_cutoff   text;
  v_first    date;
  v_start    timestamptz;
  v_end      timestamptz;
  v_self     uuid;
  v_self_only boolean := false;  -- ★279: キャストのログインで「自分の順位のみ」の店のとき true（下で自分の 1 行に絞る）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if public.auth_role() not in ('owner','manager') then raise exception 'forbidden'; end if;   -- ★0319: 分析の役だけ
  if p_period is null or p_period !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'bad period'; end if;
  select s.org_id, s.settings_json into v_org, v_settings from public.stores s where s.id = p_store_id;
  if v_org is null or v_org <> public.auth_org_id() then raise exception 'forbidden'; end if;
  -- cast/staff/manager は自店のみ・owner は org 全店
  if not (public.auth_role() = 'owner' or p_store_id = public.auth_store_id()) then
    raise exception 'forbidden';
  end if;
  -- ★0319: キャストは呼べない（上の役の柵）＝279 の店の設定の絞りは持たない（v_self_only は false のまま）
  v_cutoff := coalesce(nullif(trim(coalesce(v_settings, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00');
  if v_cutoff !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'bad store settings'; end if;
  select pb.period_start into v_first from public.period_bounds(p_period) pb; -- ★写像単一ソース（1行差し替え）
  v_start := ((v_first::text || ' ' || v_cutoff))::timestamp at time zone 'Asia/Tokyo';
  v_end   := ((((v_first + interval '1 month')::date)::text || ' ' || v_cutoff))::timestamp at time zone 'Asia/Tokyo';
  v_self  := public.auth_cast_id();

  return query
  with nom_counts as (
    select n.cast_id as cid,
           count(*) filter (where c.nom_type = 'hon')   as hon,
           count(*) filter (where c.nom_type = 'jonai') as jonai,
           count(*) filter (where c.nom_type = 'dohan') as dohan
    from public.check_nominations n
    join public.checks c on c.id = n.check_id
    where c.org_id = v_org and c.store_id = p_store_id and c.status = 'closed'
      and c.started_at >= v_start and c.started_at < v_end
      and exists (select 1 from public.daily_reports dr where dr.org_id = v_org and dr.store_id = c.store_id and dr.biz_date = (timezone('Asia/Tokyo', c.started_at) - (v_cutoff || ':00')::interval)::date and not (dr.reopened_at is not null and dr.reclosed_at is null))   -- ★0319（288）: 締めた日（日報の行がある営業日）だけ
      and n.org_id = v_org
    group by n.cast_id
  ),
  back_sums as (
    -- 順位の最終タイブレーク専用（値は返さない）
    select b.cast_id as cid,
           sum(b.drink_back + b.champ_back + b.bottle_back) as backs
    from public.check_cast_backs b
    join public.checks c on c.id = b.check_id
    where c.org_id = v_org and c.store_id = p_store_id and c.status = 'closed'
      and c.started_at >= v_start and c.started_at < v_end
      and exists (select 1 from public.daily_reports dr where dr.org_id = v_org and dr.store_id = c.store_id and dr.biz_date = (timezone('Asia/Tokyo', c.started_at) - (v_cutoff || ':00')::interval)::date and not (dr.reopened_at is not null and dr.reclosed_at is null))   -- ★0319（288）: 締めた日（日報の行がある営業日）だけ
      and b.org_id = v_org
    group by b.cast_id
  )
  select x.r_rank, x.r_cast_id, x.r_cast_name, x.r_hon, x.r_jonai, x.r_dohan, x.r_is_self from (   -- ★279: 下の select（今までの形のまま）で順位を全員に付けてから、外で絞る
  select row_number() over (
           order by coalesce(nc.hon, 0) desc,
                    coalesce(nc.hon, 0) + coalesce(nc.jonai, 0) + coalesce(nc.dohan, 0) desc,
                    coalesce(bs.backs, 0) desc,
                    ca.name asc, ca.id asc
         )::int,
         ca.id,
         ca.name,
         coalesce(nc.hon, 0)::int,
         coalesce(nc.jonai, 0)::int,
         coalesce(nc.dohan, 0)::int,
         coalesce(ca.id = v_self, false) -- 非 cast 呼び出し（v_self=null）でも false
  from public.casts ca
  left join nom_counts nc on nc.cid = ca.id
  left join back_sums  bs on bs.cid = ca.id
  where ca.org_id = v_org and ca.store_id = p_store_id and ca.is_active
  ) x(r_rank, r_cast_id, r_cast_name, r_hon, r_jonai, r_dohan, r_is_self)
  where not v_self_only or x.r_is_self;   -- ★279: 「自分の順位のみ」のキャストには自分の 1 行だけ（順位は全員の中の順位のまま）
end $function$
;

CREATE OR REPLACE FUNCTION public.analytics_category_aggregate(p_store_id uuid, p_from date, p_to date)
 RETURNS TABLE(biz_date date, kind text, fee_kind text, amount bigint, line_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0319（門 17・288）: store_category_aggregate（0096）と同じ数え方＋締めた日（daily_reports の行がある営業日）の伝票だけ。分析の画面の売上カテゴリと商品売上が呼ぶ。
--   ★数え方を直す時は store_category_aggregate と両方を直す（片方だけ直さない）。
declare
  v_org  uuid;
  v_role text;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  v_org  := public.auth_org_id();
  v_role := public.auth_role();
  if v_role not in ('owner','manager') then raise exception 'forbidden'; end if;
  if p_from is null or p_to is null or p_from > p_to then raise exception 'bad range'; end if;
  if p_to - p_from > 92 then raise exception 'bad range'; end if;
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

  return query
  with tstores as (
    select s.id,
           coalesce(nullif(trim(coalesce(s.settings_json, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00') as cutoff
    from public.stores s
    where s.org_id = v_org and (p_store_id is null or s.id = p_store_id)
  ),
  tc as (
    select c.id as check_id,
           (timezone('Asia/Tokyo', c.started_at) - (ts.cutoff || ':00')::interval)::date as bdate
    from public.checks c
    join tstores ts on ts.id = c.store_id
    where c.org_id = v_org and c.status = 'closed'
      and (timezone('Asia/Tokyo', c.started_at) - (ts.cutoff || ':00')::interval)::date between p_from and p_to
      and exists (select 1 from public.daily_reports dr where dr.org_id = v_org and dr.store_id = c.store_id and dr.biz_date = (timezone('Asia/Tokyo', c.started_at) - (ts.cutoff || ':00')::interval)::date and not (dr.reopened_at is not null and dr.reclosed_at is null))   -- ★0319（288）: 締めた日（日報の行がある営業日）だけ
  )
  select tc.bdate, cl.kind, cl.fee_kind,
         sum(cl.line_total)::bigint,
         count(*)::int
  from public.check_lines cl
  join tc on tc.check_id = cl.check_id
  where cl.org_id = v_org
  group by 1, 2, 3
  order by 1, 2, 3;
end $function$
;

CREATE OR REPLACE FUNCTION public.analytics_hourly_aggregate(p_store_id uuid, p_from date, p_to date)
 RETURNS TABLE(biz_date date, dow integer, hour integer, sales bigint, check_count integer, guest_count integer, stay_min_sum bigint, stay_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0319（門 17・288）: store_hourly_aggregate（0096）と同じ数え方＋締めた日（daily_reports の行がある営業日）の伝票だけ。分析の画面の時間帯が呼ぶ（お客様 1 人の絞り p_customer_id は持たない＝顧客の画面は今の関数のまま）。
--   ★数え方を直す時は store_hourly_aggregate と両方を直す（片方だけ直さない）。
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
      and (timezone('Asia/Tokyo', c.started_at) - (ts.cutoff || ':00')::interval)::date between p_from and p_to
      and exists (select 1 from public.daily_reports dr where dr.org_id = v_org and dr.store_id = c.store_id and dr.biz_date = (timezone('Asia/Tokyo', c.started_at) - (ts.cutoff || ':00')::interval)::date and not (dr.reopened_at is not null and dr.reclosed_at is null))   -- ★0319（288）: 締めた日（日報の行がある営業日）だけ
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
end $function$
;

revoke all on function public.analytics_cast_ranking(uuid, text) from public, anon;
grant execute on function public.analytics_cast_ranking(uuid, text) to authenticated, service_role;
revoke all on function public.analytics_category_aggregate(uuid, date, date) from public, anon;
grant execute on function public.analytics_category_aggregate(uuid, date, date) to authenticated, service_role;
revoke all on function public.analytics_hourly_aggregate(uuid, date, date) from public, anon;
grant execute on function public.analytics_hourly_aggregate(uuid, date, date) to authenticated, service_role;
comment on function public.analytics_cast_ranking(uuid, text) is '★0319（門 17・288）: 分析のランキング＝get_cast_ranking と同じ数え方＋締めた日だけ（直す時は両方）';
comment on function public.analytics_category_aggregate(uuid, date, date) is '★0319（門 17・288）: 分析の売上カテゴリ・商品売上＝store_category_aggregate と同じ数え方＋締めた日だけ（直す時は両方）';
comment on function public.analytics_hourly_aggregate(uuid, date, date) is '★0319（門 17・288）: 分析の時間帯＝store_hourly_aggregate と同じ数え方＋締めた日だけ（直す時は両方）';

commit;
