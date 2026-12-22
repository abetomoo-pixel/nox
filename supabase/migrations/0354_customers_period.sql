-- 0354_customers_period（顧客の期間の切り替え・相談役 12/17 15:09 の 3 の B と 15:33 の 3・開発の CC・下書き）
-- 翻訳元：supabase/migrations/0330_customers_all_members.sql の customer_list_summary（本番の本文 md5 b59739e6d3086a7eaf7694ff09dcc124・長さ 3406＝0330 と同じ事を 12/17 15:4x に読んで確かめた）。
--   変えたのは ★0354 の所だけ：引数 p_period（3m／1y／all・既定 all）・戻りの終わりの 2 列（period_visits・period_spend）・店ごとの期間の始まり（cut）・伝票の in_period。
--   今の列（visits・last_visit・total_spend・churn_tier など）は全期間のまま＝上の 4 枚・離反・新規／リピートの絞り込み・分析の頁・会計の客選びは変わらない。
--   今の本番のコードは引数 2 つで呼ぶ（p_period を渡さない）＝既定 all で今と同じ数が返る。先に当てても動く。
-- 引数と戻りの形が変わるので drop して作る（同じ名で 2 つ残すと 2 つの引数で呼ぶ所が「1 つに決まらない」で落ちる）。関数の数は変わらない（1 つ消して 1 つ作る）。
-- 書く関数ではないので監査は書かない（0330 と同じ）。二重防御：冒頭の forbidden（0330 のまま）・revoke public と anon・grant authenticated。
-- 速さ（本番・12/17 15:4x・読むだけ・伝票 911 枚の会社）：伝票ごとに biz_date_of を呼ぶ形 26.8ms・店ごとに先に出す形 14.1ms（この形）。全店の 3 か月の伝票の数は 2 つの形とも 5042。
-- 検証クエリ：検証_0354_customers_period.sql（貼り先証明 select nox-project-proof, count(*) from public.orgs; を頭に）。
begin;

drop function public.customer_list_summary(uuid, boolean);

CREATE FUNCTION public.customer_list_summary(p_store_id uuid DEFAULT NULL::uuid, p_include_dormant boolean DEFAULT false, p_period text DEFAULT 'all'::text)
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
      coalesce(p.total_spend, 0)::bigint as total_spend,
      (select count(*)::int from public.bottle_keeps b
         where b.customer_id = v.id and b.status = 'active') as active_bottles,
      (select coalesce(sum(r.amount), 0)::bigint from public.receivables r
         where r.customer_id = v.id and r.status = 'open') as open_receivable,
      coalesce(p.period_visits, 0)::int as period_visits,  -- ★0354
      coalesce(p.period_spend, 0)::bigint as period_spend  -- ★0354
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
    end as churn_tier,
    a.period_visits, a.period_spend  -- ★0354
  from agg a
  order by a.last_visit desc nulls last;
end $function$;
revoke execute on function public.customer_list_summary(uuid, boolean, text) from public, anon;
grant execute on function public.customer_list_summary(uuid, boolean, text) to authenticated;

commit;
