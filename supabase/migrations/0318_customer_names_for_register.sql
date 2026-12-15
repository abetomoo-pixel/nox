-- 0318_customer_names_for_register（門 17・201・起草＝当てない・当てるのは相談役の合図の後）
--   中身：関数 1 本を足す（public.customer_names_for_register(p_store_id, p_q)・読むだけ・監査なし＝読みの RPC）。customers の RLS・表・ポリシーは変えない。
--   決め：当てる形_門17_1214.md 1 節 201・問い 2（相談役・Agoora 12/14）＝返すのは id・名前・ふりがなだけ（担当のキャストの名前は足さない）。
--   翻訳元：新しい関数（作り直し 0）。店の柵は store_category_aggregate（0096）と同じ形・役の柵は customers_select（0023）の staff の枝を can_register に替えた形。
--   数：関数 +1・表 ±0・ポリシー ±0。
--   二重防御：冒頭の null guard・revoke public, anon／grant authenticated, service_role。
--   本文の md5（md5(replace(prosrc, chr(13), '')）：242878aedb11873c7fc9be72dd2bc16b
--   検証クエリ（Run の前に URL の ref を目視・先頭に貼り先証明）：
--     select 'nox-project-proof', count(*) from public.orgs;
--     select proname, pronargs, md5(replace(prosrc, chr(13), '')), prosecdef, provolatile, proacl::text from pg_proc where pronamespace = 'public'::regnamespace and proname = 'customer_names_for_register';
--       -- 期待：1 行・2・242878aedb11873c7fc9be72dd2bc16b・t・s・{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}
--     select has_function_privilege('anon', 'public.customer_names_for_register(uuid, text)', 'execute'), has_function_privilege('authenticated', 'public.customer_names_for_register(uuid, text)', 'execute');   -- false／true
--     select count(*) from pg_policies where schemaname = 'public' and tablename = 'customers';   -- 期待：当てる前と同じ（2）
--     select count(*) from pg_proc where pronamespace = 'public'::regnamespace;   -- 期待：当てる前＋1
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.customer_names_for_register(p_store_id uuid, p_q text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, name text, furigana text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0318（門 17・201・相談役・Agoora 12/14 の決め 問い 2＝id・名前・ふりがなだけ）: 会計だけのスタッフ（can_register あり・can_crm なし）がレジでお客様を選ぶための名前の一覧。
--   customers の読みの決まり（RLS の customers_select＝staff は can_crm）は変えない。電話・メモ・担当・金額は返さない。
--   役：owner（会社の店）・manager（自店）・staff（自店 ∧ can_register）。cast・can_register の無い staff・他店は forbidden。読むだけ（監査なし）。
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_q    text;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if p_store_id is null then raise exception 'bad args'; end if;
  perform 1 from public.stores s where s.id = p_store_id and s.org_id = v_org;
  if not found then raise exception 'forbidden'; end if;
  if not (v_role = 'owner' or p_store_id = public.auth_store_id()) then raise exception 'forbidden'; end if;
  if not (v_role in ('owner','manager') or (v_role = 'staff' and public.auth_staff_can_register())) then raise exception 'forbidden'; end if;
  v_q := nullif(trim(coalesce(p_q, '')), '');
  if v_q is not null then v_q := replace(replace(replace(left(v_q, 80), '\', '\\'), '%', '\%'), '_', '\_'); end if;
  return query
  select cu.id, cu.name, cu.furigana
    from public.customers cu
   where cu.org_id = v_org and cu.store_id = p_store_id and cu.is_active and cu.deleted_at is null
     and (v_q is null or cu.name ilike '%' || v_q || '%' or coalesce(cu.furigana, '') ilike '%' || v_q || '%')
   order by cu.name, cu.id;
end $function$;

revoke all on function public.customer_names_for_register(uuid, text) from public, anon;
grant execute on function public.customer_names_for_register(uuid, text) to authenticated, service_role;
comment on function public.customer_names_for_register(uuid, text) is '★0318（門 17・201）: レジでお客様を選ぶ名前の一覧（id・名前・ふりがなだけ）。owner／自店 manager／自店 can_register の staff・読むだけ';

commit;
