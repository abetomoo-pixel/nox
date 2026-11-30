-- cast_ranking_scope_279（279＝店がランキングを「出さない」「自分の順位のみ」にしても、キャストが関数を直に呼ぶと店の全員の源氏名と件数が返る・Agoora 2026-11-29 16:58 の決め「キャストが関数を直に呼んでも、設定どおりに断る」＝台帳の裁定559-6・相談役 11/29 17:05「まだ当てない」・番号は未定＝開発の CC が付ける）
--   名前：cast_ranking_scope_279。決めの問いの答え＝「はい」（店長・スタッフが呼んだときは今のまま全員の行＝docs/tmp/rest16_1129/TABLE.md の 279）。画面の出し方の決め＝裁定326-1（ranking・ranking_show_others は字の 'off'（既定）／'on'）・裁定346（off／self／top）。
--   翻訳元：本番の今の get_cast_ranking（写し docs/tmp/live_1129/fn/get_cast_ranking.sql＝11/29 00:13・md5(prosrc の CR 抜き) 348a25ce0507c356f2fd819f5a9e4b34）。
--   中身：get_cast_ranking の本文に 4 か所。① 変数 v_self_only の宣言 1 行。② 店と役の柵（forbidden）の後に、キャストの役（auth_role() = 'cast'）だけの枝：店の設定の ranking が字の 'on' でなければ 0 行で返る／ranking_show_others が字の 'on' でなければ v_self_only を立てる。
--         ③④ 最後の select（順位を付ける所・1 字も変えない）を副問い合わせに包み、外で「not v_self_only or 自分の行」に絞る（順位は全員で付けてから絞る）。④ の 1 行は末尾の「;」を外しただけ。
--         式は画面と同じ答え：字の 'on' だけが ON・鍵が無い店／'off'／ほかの値（真偽値の true・大文字など）は既定の OFF（lib/nox/store/mine-settings.ts の onOff と MINE_SETTINGS_DEFAULT・lib/nox/payroll/cast-sales.ts の castRankingModeOf）。
--         署名・返りの 7 列・STABLE・SECURITY DEFINER・search_path・今ある柵（会社が無い／期の形／店が会社の外／自店でない＝forbidden・bad period・bad store settings）・営業日の区切り・順位の並び・オーナー／管理者／店長／スタッフへの返りは 1 字も変えない。ACL は今と同じ文で言い直す。
--         行も列も書き換えない（関数の作り直しだけ・読むだけの関数＝監査の行は今も後も書かない）。get_cast_ranking の足し方は前の起草（docs/tmp/dec8_1129/d279）と 1 字も同じ。
--   ★h2（決めの問い 279-2＝はい・相談役 11/29 23:45・Agoora の承認）: get_cast_sales_rank（売上の順位・翻訳元＝docs/tmp/live_1129/fn/get_cast_sales_rank.sql・md5 f91adc9bc3a29c7f24ba5cd9dec0e591 → 当てた後 0eb7660421cfbd98eb214138e4931952）にも 1 段（説明 2 行＋文 1 行）。
--         キャストのログインで、店の ranking が字の 'on' でなければ 0 行で返る（fail-closed の行の後・return query の前）。自分の順位のみ・上位も出す店は今までどおり自分の 1 行。オーナー・管理者・店長は全員の行・スタッフは forbidden（今のまま）。署名・返りの 5 列・STABLE・SECURITY DEFINER・search_path・ACL・今ある柵は 1 字も変えない。
--   数：関数・表・ポリシーの数は変わらない（create or replace・同じ署名）。前提の数は事前確認と検証に書く（当てる順で前に別の mig が入れば、その数だけ取り直す＝この本体は変わらない）。
--   当てた後の本文の md5(prosrc の CR 抜き)＝get_cast_ranking 92001dfd59f33f61bed3733b3453e0d3・get_cast_sales_rank 0eb7660421cfbd98eb214138e4931952。
--   検証クエリ：cast_ranking_scope_279_verify.sql（先頭は貼り先証明 select 'nox-project-proof' …・各行 k, v, ok）。事前確認：cast_ranking_scope_279_precheck.sql（返りが貼り先証明の 1 行だけなら当ててよい）。
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.get_cast_ranking(p_store_id uuid, p_period text)
 RETURNS TABLE(rank integer, cast_id uuid, cast_name text, hon_count integer, jonai_count integer, dohan_count integer, is_self boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  if p_period is null or p_period !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'bad period'; end if;
  select s.org_id, s.settings_json into v_org, v_settings from public.stores s where s.id = p_store_id;
  if v_org is null or v_org <> public.auth_org_id() then raise exception 'forbidden'; end if;
  -- cast/staff/manager は自店のみ・owner は org 全店
  if not (public.auth_role() = 'owner' or p_store_id = public.auth_store_id()) then
    raise exception 'forbidden';
  end if;
  -- ★279（裁定559-6・Agoora 2026-11-29 16:58「キャストが関数を直に呼んでも、設定どおりに断る」）: キャストのログインだけ、店のマイページ設定（ranking・ranking_show_others＝字の 'on'／'off'・書くのは set_store_mine_settings）どおりにする。
  --   式は画面と同じ答え（lib/nox/store/mine-settings.ts の onOff＝字の 'on' だけが ON・鍵が無い／ほかの値は既定の OFF → lib/nox/payroll/cast-sales.ts の castRankingModeOf＝off／self／top）。
  --   出さない店＝0 行を返す（断り）。自分の順位のみの店＝順位は全員で付けてから自分の 1 行に絞る。上位も出す店と、キャストでない人（オーナー・管理者・店長・スタッフ）は今までどおり全員の行
  if public.auth_role() = 'cast' then
    if (coalesce(v_settings, '{}'::jsonb)->>'ranking') is distinct from 'on' then return; end if;
    v_self_only := (coalesce(v_settings, '{}'::jsonb)->>'ranking_show_others') is distinct from 'on';
  end if;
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
end $function$;
revoke execute on function public.get_cast_ranking(uuid, text) from public, anon;
grant execute on function public.get_cast_ranking(uuid, text) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

CREATE OR REPLACE FUNCTION public.get_cast_sales_rank(p_store_id uuid, p_period text)
 RETURNS TABLE(rank integer, cast_id uuid, cast_name text, sales integer, is_self boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid; v_first date; v_last date; v_self uuid; v_role text;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if p_period is null or p_period !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'bad period'; end if;
  select s.org_id into v_org from public.stores s where s.id = p_store_id;
  if v_org is null or v_org <> public.auth_org_id() then raise exception 'forbidden'; end if;
  v_role := public.auth_role();
  if not (v_role = 'owner' or p_store_id = public.auth_store_id()) then raise exception 'forbidden'; end if;
  if v_role not in ('owner','manager','cast') then raise exception 'forbidden'; end if;   -- staff は金額を見ない（D6a）
  select pb.period_start into v_first from public.period_bounds(p_period) pb;
  v_last := (v_first + interval '1 month' - interval '1 day')::date;
  v_self := public.auth_cast_id();
  if v_role = 'cast' and v_self is null then raise exception 'forbidden'; end if;   -- fail-closed
  -- ★279（裁定559-6・決めの問い 279-2＝はい・2026-11-29 23:45）: キャストのログインだけ、店のマイページ設定 ranking（字の 'on'／'off'・書くのは set_store_mine_settings）どおりにする＝字の 'on' でなければ 0 行（出さない店＝get_cast_ranking と同じ断り・式は lib/nox/store/mine-settings.ts の onOff と同じ答え）。
  --   自分の順位のみ・上位も出す店のキャストは今までどおり自分の 1 行・オーナー・管理者・店長は今までどおり全員の行（スタッフは今までどおり forbidden）
  if v_role = 'cast' and (coalesce((select s.settings_json from public.stores s where s.id = p_store_id), '{}'::jsonb)->>'ranking') is distinct from 'on' then return; end if;
  return query
  with agg as (
    select a.cast_id as cid, sum(a.sales)::int as sales
      from public.cast_sales_aggregate(p_store_id, v_first, v_last) a
     group by a.cast_id
  ), ranked as (
    select row_number() over (order by coalesce(g.sales, 0) desc, ca.name asc, ca.id asc)::int as rank,
           ca.id as cast_id, ca.name as cast_name, coalesce(g.sales, 0)::int as sales, coalesce(ca.id = v_self, false) as is_self
      from public.casts ca
      left join agg g on g.cid = ca.id
     where ca.org_id = v_org and ca.store_id = p_store_id and ca.is_active
  )
  select r.rank, r.cast_id, r.cast_name, r.sales, r.is_self from ranked r
   where v_role in ('owner','manager') or r.cast_id = v_self;   -- cast＝自分の 1 行だけ
end
$function$;
revoke execute on function public.get_cast_sales_rank(uuid, text) from public, anon;
grant execute on function public.get_cast_sales_rank(uuid, text) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

commit;
