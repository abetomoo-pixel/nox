-- 0317_withholding_recorded_amounts（門 17・249【重大】・番号 0317＝門 17 の最初・起草＝当てない・当てるのは相談役の合図の後）
--   中身：関数 1 本を足す（public.withholding_recorded_amounts()・owner 限定・読むだけ・監査なし＝読みの RPC）。表・ポリシーは変えない。
--   決め：当てる形_門17_1214.md 1 節 249・問い 1（相談役・Agoora 12/14）＝別の関数を足す。withholding_monthly_summary（0291）は 1 字も変えない。
--   翻訳元：新しい関数（作り直し 0）。柵の形は withholding_monthly_summary（本番 md5 5c6eee8c）の冒頭 2 行と同じ。読む列は 0272 の withholding_payments.recorded_withholding。
--   数：関数 +1・表 ±0・ポリシー ±0（576／143／156 → 577／143／156。0318・0319 と続けて当てると 581）。
--   二重防御：冒頭の null guard・owner 以外は forbidden・revoke public, anon／grant authenticated, service_role（withholding_monthly_summary と同じ ACL）。
--   本文の md5（md5(replace(prosrc, chr(13), '')）：1448ee11de3f12cfbe75fe63af3bc781
--   検証クエリ（Run の前に URL の ref を目視・先頭に貼り先証明）：
--     select 'nox-project-proof', count(*) from public.orgs;
--     select proname, md5(replace(prosrc, chr(13), '')), prosecdef, provolatile, proacl::text from pg_proc where pronamespace = 'public'::regnamespace and proname = 'withholding_recorded_amounts';
--       -- 期待：1 行・1448ee11de3f12cfbe75fe63af3bc781・t・s・{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}（anon なし）
--     select left(md5(replace(prosrc, chr(13), '')), 8) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'withholding_monthly_summary';   -- 期待：5c6eee8c（当てる前と同じ）
--     select has_function_privilege('anon', 'public.withholding_recorded_amounts()', 'execute'), has_function_privilege('authenticated', 'public.withholding_recorded_amounts()', 'execute');   -- false／true
--     select count(*) from pg_proc where pronamespace = 'public'::regnamespace;   -- 期待：当てる前＋1
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.withholding_recorded_amounts()
 RETURNS TABLE(target_month text, tax_category text, recorded_withholding bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0317（門 17・249【重大】・相談役・Agoora 12/14 の決め 問い 1＝別の関数を足す・withholding_monthly_summary は触らない）:
--   納付を記録した時の源泉の額（withholding_payments.recorded_withholding＝0272 が記録の時に残した額）を、月・区分ごとに返すだけ。owner 限定（withholding_monthly_summary と同じ柵）。
--   画面（給与 › 納付管理）は withholding_monthly_summary の今の額と比べ、今の額が大きい行に「記録の後 +N 円」を出す。記録の時の額が null（0272 より前の記録）の行は比べない。
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if v_role <> 'owner' then raise exception 'forbidden'; end if;
  return query
  select w.target_month, w.tax_category, w.recorded_withholding
    from public.withholding_payments w
   where w.org_id = v_org
   order by w.target_month desc, w.tax_category;
end $function$;

revoke all on function public.withholding_recorded_amounts() from public, anon;
grant execute on function public.withholding_recorded_amounts() to authenticated, service_role;
comment on function public.withholding_recorded_amounts() is '★0317（門 17・249）: 納付を記録した時の源泉の額（月・区分）＝納付管理が今の額と比べる元。owner 限定・読むだけ';

commit;
