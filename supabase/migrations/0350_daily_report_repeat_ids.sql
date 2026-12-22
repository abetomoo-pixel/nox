-- 0350_daily_report_repeat_ids（日報の新規・リピートの「前の来店」を関数で数える）★下書きだけ・当てていない（12/16 開発の CC）
--   番号は当てる時に決める（0330・0340 も下書きのまま＝空いている番号を当てる時に選ぶ）。相談役が全文を読み、sha256 つきの合図を出すまで当てない。便 4 には入れない（次の mig の便）。
--   紙：docs/tmp/plan_1203/S2/当てる形_日報の前の来店_1216.md。決め：相談役 12/16 の 4（E の直しは案 1）。
--   何を直すか：report-board.tsx:285-288 は前の伝票を 1 枚 1 行で読み、limit(1000)（と API の max-rows 1000）で切れる＝その日のお客様の前の伝票の合計が 1,000 枚を超えると、リピートの人が新規に数えられる。
--     さらに店で絞っていない＝owner は全店の伝票で、店長は RLS で自店だけ＝役割で数が変わる。
--   中身：関数 1（daily_report_repeat_ids）。表・ポリシー・トリガーは足さない。
--     返す物＝渡したお客様の id のうち、その店の会計済み（closed）の伝票で、始まりが p_before より前の物に居た人の id の配列（distinct）。1 行で返す＝max-rows で切れない。
--     数え方＝今の画面と同じ（checks.customer_id ∪ check_customers.customer_id・取消と未会計は数えない）。違いは店で絞る事だけ（相談役の決め＝owner でも店長でも同じ数）。
--     読める人＝日報の画面に入れる人＝daily_report_bottles_opened と同じ（owner／自店の manager・staff／自店のレジ中のキャスト）。ほかは forbidden。
--   翻訳元：daily_report_bottles_opened（STABLE・SECURITY DEFINER・二重防御・店と org の条件を中に持つ）。読むだけ＝監査なし（bottles と同じ）。
--   前提（12/16 14 時の本番の読み）：関数 584・表 144・ポリシー 162。当てる直前に本番から数え直して下の柵を合わせる。
--     後：関数 585（+1）・表 144（±0）・ポリシー 162（±0）。
--   検証クエリ（当てた後・1 本ずつ・先頭は貼り先証明）：
--     1) select 'nox-project-proof', count(*) from public.orgs;
--     2) select (select count(*) from pg_proc where pronamespace='public'::regnamespace) f, (select count(*) from pg_tables where schemaname='public') t, (select count(*) from pg_policy) p;   -- 585／144／162
--     3) select provolatile, prosecdef, array_to_string(proacl, ',') from pg_proc where proname = 'daily_report_repeat_ids';   -- s／true／authenticated と service_role（postgres）だけ・anon と public なし
--     4) select prosrc from pg_proc where proname = 'daily_report_repeat_ids';   -- 中身を目で見る（"Success" だけを信用しない）
--     5) select prosrc ~* '\m(insert|update|delete|truncate|perform)\M' from pg_proc where proname = 'daily_report_repeat_ids';   -- false
--   当てた後：画面（report-board.tsx:285-289）をこの関数 1 本に替える。今の直読みに戻るのは「関数が無い時」だけ（PostgREST の PGRST202／Postgres の 42883）。forbidden やほかのエラーの時は戻らず、新規・リピートの数を出さない（「—」）＝穴が黙って戻らない（相談役 12/16 の 6）。
begin;
set local lock_timeout = '10s';

do $$
begin
  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'daily_report_repeat_ids') then
    raise exception '0350: daily_report_repeat_ids が既にある（当て直しをしない）';
  end if;
end $$;

CREATE OR REPLACE FUNCTION public.daily_report_repeat_ids(p_store_id uuid, p_before timestamptz, p_customer_ids uuid[])
 RETURNS uuid[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0350（相談役 12/16 の 4・E 案 1）: 日報の新規・リピートの「前の来店」。渡したお客様のうち、この店の会計済みの伝票（始まりが p_before より前）に居た人の id を返す（distinct・1 行）。
--   数え方は画面（report-board の reportNewRepeatOf の前段）と同じ＝checks.customer_id ∪ check_customers.customer_id・status='closed' だけ。店で絞る（owner でも店長でも同じ数）。
--   読める人＝daily_report_bottles_opened と同じ。読むだけ＝監査なし。行・名前・金額は返さない（id だけ＝呼び手が渡した id の部分集合）。
declare
  v_org   uuid := public.auth_org_id();
  v_store record;
  v_role  text;
  v_ids   uuid[];
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if p_store_id is null or p_before is null then raise exception 'bad input'; end if;
  if p_customer_ids is null or cardinality(p_customer_ids) = 0 then return '{}'::uuid[]; end if;
  if cardinality(p_customer_ids) > 2000 then raise exception 'bad input'; end if;   -- 1 日のお客様は多くても数百人＝大きすぎる配列は断る
  select s.id, s.org_id into v_store from public.stores s where s.id = p_store_id;
  if v_store.id is null or v_store.org_id <> v_org then raise exception 'forbidden'; end if;
  v_role := public.auth_role();
  if (v_role = 'owner'
          or (v_role in ('manager', 'staff') and p_store_id = public.auth_store_id())
          or (v_role = 'cast' and p_store_id = public.auth_store_id() and public.auth_cast_register_active())) is not true then
    raise exception 'forbidden';
  end if;
  select coalesce(array_agg(distinct x.customer_id), '{}'::uuid[]) into v_ids
  from (
    select k.customer_id
      from public.checks k
     where k.org_id = v_org and k.store_id = p_store_id and k.status = 'closed' and k.started_at < p_before
       and k.customer_id = any(p_customer_ids)
    union
    select cc.customer_id
      from public.check_customers cc
      join public.checks k on k.id = cc.check_id
     where k.org_id = v_org and k.store_id = p_store_id and k.status = 'closed' and k.started_at < p_before
       and cc.customer_id = any(p_customer_ids)
  ) x
  where x.customer_id is not null;
  return v_ids;
end $function$;

revoke execute on function public.daily_report_repeat_ids(uuid, timestamptz, uuid[]) from public, anon;
grant execute on function public.daily_report_repeat_ids(uuid, timestamptz, uuid[]) to authenticated;

commit;
