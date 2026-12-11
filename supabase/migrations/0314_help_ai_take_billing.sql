-- 0314_help_ai_take_billing（番号 0314＝相談役 12/11 20:10 の決め・門 7・AI の質問箱の残り「help_ai_take の冒頭に課金の柵」・起草＝当てない・相談役の合図の後に当てる）
--   中身：help_ai_take を作り直す。足すのは 1 行だけ＝org の柵（forbidden）の直後に「if not billing_writable_of(v_org) then raise exception 'billing locked'」（規則 A の形＝0304 ほかと同じ）。
--     ほかの行・署名（引数なし）・戻り jsonb・SECURITY DEFINER・search_path・grant／revoke は 0308 のまま。表・ほかの関数・cron は触らない（数は当てる順で 0313 の後の 576／143／162 のまま）。
--     支払いが止まった店（billing_writable_of が false）は、問いの前の回数を取らずに断る＝外の AI を呼ばない。take の誤りは flow.ts:44 で kind error になり、外の AI は呼ばない（route は数を減らさない）。
--   翻訳元：supabase/migrations/0308_help_ai.sql の help_ai_take（本文の md5 0de5026137881edb35c614c27c41c6bb）。後の md5 18e2934e0c28016eedc7718d00a3f068。生成器 docs/tmp/plan_1203/G7_1211/gen_0314.cjs（足した行を抜くと元と同じを assert）。
--   当てた後に要る事：docs/NOX_課金ゲート対象_v1.md で help_ai_take を B から A へ・verify-nox-billing の数の pin（A＋1・B−1）・旗 MIG_0308_APPLIED の true は別の決め。
--   検証クエリ（当てた後・取引の文なし）：
--     select 'nox-project-proof', count(*) from public.orgs;
--     select md5(prosrc) = '18e2934e0c28016eedc7718d00a3f068' as ok_md5, prosrc like '%billing locked%' as ok_gate from pg_proc where proname = 'help_ai_take' and pronamespace = 'public'::regnamespace;
--     select has_function_privilege('anon', 'public.help_ai_take()', 'execute') as anon_exec, has_function_privilege('authenticated', 'public.help_ai_take()', 'execute') as auth_exec;  -- false／true
--     select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace) as fn, (select count(*) from pg_tables where schemaname = 'public') as tbl;  -- 576／143
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.help_ai_take()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c_store_mon constant integer := 100;
  c_all_mon   constant integer := 3000;
  c_gap       constant interval := interval '10 seconds';   -- 同じ人の連打
  v_org   uuid := public.auth_org_id();
  v_role  text := public.auth_role();
  v_store uuid := public.auth_store_id();
  v_user  uuid;
  v_day   date := (now() at time zone 'Asia/Tokyo')::date;
  v_mon   date := date_trunc('month', now() at time zone 'Asia/Tokyo')::date;
  v_sm integer; v_am integer;
  v_last  timestamptz;
  v_id    uuid;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;   -- ★0314（門 7）: 課金の柵（規則 A の形・org の柵の直後）
  if v_role not in ('owner', 'manager', 'staff', 'cast') then raise exception 'forbidden'; end if;
  if v_store is null then raise exception 'forbidden'; end if;
  if exists (select 1 from public.kiosk_devices k where k.auth_user_id = auth.uid()) then raise exception 'forbidden'; end if;
  if exists (select 1 from public.orgs o where o.id = v_org and o.is_demo) then raise exception 'forbidden (demo)'; end if;
  select u.id into v_user from public.users u where u.auth_user_id = auth.uid() and u.is_active;
  if v_user is null then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtext('help_ai_take'));   -- 全体の月の数まで数えるので 1 つずつ（件数は少ない）
  select coalesce(sum(n) filter (where store_id = v_store), 0)::int,
         coalesce(sum(n), 0)::int
    into v_sm, v_am
    from public.help_ai_usage where day_jst >= v_mon;
  if v_sm >= c_store_mon then return jsonb_build_object('ok', false, 'reason', 'store_month', 'today', to_char(v_day, 'YYYY-MM-DD')); end if;
  if v_am >= c_all_mon then return jsonb_build_object('ok', false, 'reason', 'all_month', 'today', to_char(v_day, 'YYYY-MM-DD')); end if;
  select last_at into v_last from public.help_ai_usage where user_id = v_user and day_jst = v_day;
  if v_last is not null and v_last > now() - c_gap then return jsonb_build_object('ok', false, 'reason', 'too_fast', 'today', to_char(v_day, 'YYYY-MM-DD')); end if;
  insert into public.help_ai_usage (user_id, day_jst, org_id, store_id, n, last_at)
  values (v_user, v_day, v_org, v_store, 1, now())
  on conflict (user_id, day_jst) do update set n = public.help_ai_usage.n + 1, last_at = now();
  insert into public.help_ai_logs (org_id, store_id, role, status) values (v_org, v_store, v_role, 'pending') returning id into v_id;
  perform public.audit_log_write('help_ai_take', 'help_ai', null,
    jsonb_build_object('n_store_month', v_sm + 1), v_store);   -- 字も記録の行の id も入れない
  return jsonb_build_object('ok', true, 'ticket', v_id,
    'month_left', greatest(0, c_store_mon - v_sm - 1));
end $function$;
revoke execute on function public.help_ai_take() from public, anon;
grant execute on function public.help_ai_take() to authenticated;

commit;
