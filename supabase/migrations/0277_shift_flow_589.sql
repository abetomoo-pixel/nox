-- 0277_shift_flow_589（裁定589＝シフトの流れの作り替え（公開と期間を無くす）・裁定590（Q1〜Q14 は推奨の側・番号 0277）・段 R1＝DB だけ・起草だけ＝当てない）
--   決め：docs/NOX_裁定台帳.md の裁定589（a〜h）・裁定590。案の紙：docs/tmp/plan_1203/R/PLAN_shift_flow_1207.md（2-2・2-4・4-2・4-3）。式の決め：docs/tmp/plan_1203/R/SPEC_R1R2_1207.md（1・2・4）。
--   翻訳元（今の定義＝本番の今と同じ本文を md5(prosrc の CR 抜き) で確かめた・12/07 23:50 の読み docs/tmp/plan_1203/R/read_live_0277_defs.out.txt）：
--     shift_day_visible_to_cast(uuid,date,text)＝0276_publish_remind_577.sql:22      7bc19efd3226e3e0c8d47f2a9860d2e9
--     shift_wish_submit(date,text,text,text)   ＝0275_shift_publish_569.sql:153      d87307c5b54217ba7707f1b4844166f4
--     set_store_mine_settings(uuid,jsonb)       ＝0191_setup_v5_gaps.sql:1275        4a23de19dbcf8658de892df8e9dc83ea
--     store_copy_settings(uuid,uuid,text[])     ＝0210_first_visit_price.sql（版 2・本番の適用は 0214 版 2 の後＝11/25 22:39）  19c470b0fd2ebdbf1ad91136ddf606ca（0214 の定義 5c42c848… は本番と違う＝0210 版 2 で上書き済み）
--   中身：
--     1) shift_day_visible_to_cast の本文だけを替える（引数・戻り・属性・ACL・ポリシー shifts_select の字は変えない＝create or replace）：
--        auth_org_id が null は false／確定（confirmed）はいつの分でも見せる／今日（店の営業日＝biz_date_of）より前の日は見せる／それ以外（今日以後の店の仮）は見せない。期間の表を読まない。
--        確認待ち（proposed）は今のまま shifts_select が先に通す（この関数に来ない）。
--     2) shift_wish_submit の受付の式（期間の柵 'period_not_open' を外す）：今日＝biz_date_of(店, now())。
--        共通：今日より前は 'past date'・今日の月の翌月の末日より後は 'too far ahead'。
--        休み（off）：本人の確定がその日にあれば 'confirmed day'（締切の前でも）・締切＝(出勤日 − N 日) の HH:MM（日本の時刻）を過ぎたら 'off deadline passed'。
--        出勤（work）：締切なし。N と HH:MM は店の設定 stores.settings_json の wish_off_deadline_days（無い時 3）・wish_off_deadline_hm（無い時 '21:00'）。
--        断りの順：forbidden → no cast for caller → bad date → bad kind → bad time → past date → too far ahead → closed day → confirmed day → off deadline passed → duplicate wish。監査（audit_log_write）は今のまま。
--     3) set_store_mine_settings の白名単に 2 鍵（wish_off_deadline_days＝JSON の整数 0〜60／wish_off_deadline_hm＝'HH:MM' の 30 分刻み）。型の違いは 'bad type'・域の外は 'bad <鍵>'。ほかの鍵の字は変えない。
--     4) store_copy_settings（2 店目へ店の設定を写す）の名簿 v_settings_keys に同じ 2 鍵を足す（lib/nox/ops/store-copy-keys.ts の part "settings" と対＝そちらは R2 で足す・検査 nox-multi-store が突き合わせる）。ほかの字は変えない。
--   触らない：shift_open_periods_mine・shift_period_publish・shift_period_set・shift_period_remove・shift_period_needs_set・shift_periods_auto_close（R1 の後〜R2 の前に古い画面が動くため・SPEC 6）。
--   数：関数 539・表 134・ポリシー 152 のまま（作り直しだけ）。新しい表・列・ポリシーは無い。
--   二重防御：shift_wish_submit と set_store_mine_settings は冒頭の forbidden を今のまま・ACL は今と同じ（postgres／authenticated／service_role＝revoke public, anon・grant authenticated, service_role）。
--     shift_day_visible_to_cast は RLS の中の判定＝null は false（raise しない＝fail-closed）・ACL は今と同じ。
--   当てた後の読み：select oid::regprocedure, md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('shift_day_visible_to_cast','shift_wish_submit','set_store_mine_settings','store_copy_settings');
--   検証：docs/tmp/plan_1203/R/0277_verify.sql（先頭は貼り先証明・各行の ok が全部 true）。事前確認：docs/tmp/plan_1203/R/0277_precheck.sql（返りが貼り先証明の行だけなら貼ってよい・前に見えて後に見えない行があれば raise で止まる）。

begin;
set local lock_timeout = '10s';

-- ══ 1) 本人に見えるか（本文だけ・RLS から呼ぶ）══════════════════════
CREATE OR REPLACE FUNCTION public.shift_day_visible_to_cast(p_store_id uuid, p_date date, p_status text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0277（裁定589-a）: キャスト本人にその日の行を見せるか（確認待ち proposed は呼び出し側＝shifts_select が先に通す）。
--   確定（confirmed）はいつの分でも見せる・今日（店の営業日＝biz_date_of・締め時刻 biz_cutoff_hm）より前の日は見せる・今日以後の店の仮（planned）は見せない。
--   期間の表は読まない（0276 までの「一度も公開していない期間」の判定を外した）。auth_org_id が null は false（RLS の中なので raise しない＝fail-closed）。
  select case
    when public.auth_org_id() is null then false
    when p_status = 'confirmed' then true
    when p_date < public.biz_date_of(p_store_id, now()) then true
    else false
  end
$function$;
revoke all on function public.shift_day_visible_to_cast(uuid, date, text) from public, anon;
grant execute on function public.shift_day_visible_to_cast(uuid, date, text) to authenticated, service_role;   -- 今の ACL と同じ（0276）

-- ══ 2) 希望の受付の式（期間の柵を外す・休みの締切・何日先まで）══════════
CREATE OR REPLACE FUNCTION public.shift_wish_submit(p_date date, p_start_hm text, p_end_hm text, p_kind text DEFAULT 'work'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cast uuid; v_row record; v_id uuid;
  v_today date; v_set jsonb; v_days int; v_hm text;   -- ★0277（裁定589-d・e）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  v_cast := public.auth_cast_id();
  if v_cast is null then raise exception 'no cast for caller'; end if; -- cast セルフ専用
  if p_date is null then raise exception 'bad date'; end if;
  if p_kind is null or p_kind not in ('work','off') then raise exception 'bad kind'; end if;   -- ★4 0160（326-7）
  if p_kind = 'work' then
    if p_start_hm is null or p_start_hm !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'bad time'; end if;
    if p_end_hm   is null or p_end_hm   !~ '^([0-3][0-9]|4[0-7]):[0-5][0-9]$' then raise exception 'bad time'; end if;
  elsif p_start_hm is not null or p_end_hm is not null then
    raise exception 'bad time';                                                              -- ★4 'off' は時刻なし
  end if;
  select org_id, store_id into v_row from public.casts where id = v_cast;
  -- ★0277（裁定589-d・裁定590 Q3／Q4）: 今日＝店の営業日（締めの時刻をまたいだ夜中は前の日）。今日より前は断る・今日の月の翌月の末日まで。
  v_today := public.biz_date_of(v_row.store_id, now());
  if p_date < v_today then raise exception 'past date'; end if;
  if p_date > (date_trunc('month', v_today::timestamp) + interval '2 months' - interval '1 day')::date then raise exception 'too far ahead'; end if;
  -- ★B-5②: 定休日ハード拒否（date=営業日そのもの・時間外は拒否しない=経営側 UI 警告・未設定は通す）
  if public.shift_is_closed_day(v_row.store_id, p_date) then
    raise exception 'closed day';
  end if;
  -- ★0277（裁定589-d・e・裁定590 Q1／Q2／Q5）: 受付中の期間の中だけという柵（0275 までの断りの語＝期間が開いていない）は外した。休みの希望だけ締切（出勤日 − N 日の HH:MM・日本の時刻）。出勤の希望は締切なし。
  if p_kind = 'off' then
    if exists (select 1 from public.shifts s
                where s.cast_id = v_cast and s.date = p_date and s.status = 'confirmed') then
      raise exception 'confirmed day';                                                       -- 確定のある日の休みは断る（締切の前でも＝欠勤の連絡へ）
    end if;
    select settings_json into v_set from public.stores where id = v_row.store_id;
    v_days := case when jsonb_typeof(v_set->'wish_off_deadline_days') = 'number'
                    and (v_set->>'wish_off_deadline_days') ~ '^[0-9]{1,2}$'
                   then (v_set->>'wish_off_deadline_days')::int else 3 end;                  -- 無い時（型の外も）3 日前
    v_hm := case when jsonb_typeof(v_set->'wish_off_deadline_hm') = 'string'
                  and (v_set->>'wish_off_deadline_hm') ~ '^([01][0-9]|2[0-3]):(00|30)$'
                 then v_set->>'wish_off_deadline_hm' else '21:00' end;                       -- 無い時（型の外も）21:00
    if (now() at time zone 'Asia/Tokyo') > (p_date - v_days)::timestamp + (v_hm || ':00')::time then
      raise exception 'off deadline passed';
    end if;
  end if;
  -- ★0103: 同一 cast・同一 date の live wish（pending/accepted）は1件。index shift_wishes_cast_date_live_uidx が最終防衛
  if exists (select 1 from public.shift_wishes w
              where w.cast_id = v_cast and w.date = p_date and w.status in ('pending','accepted')) then
    raise exception 'duplicate wish';
  end if;
  insert into public.shift_wishes (org_id, store_id, cast_id, date, start_hm, end_hm, kind)
  values (v_row.org_id, v_row.store_id, v_cast, p_date, p_start_hm, p_end_hm, p_kind)
  returning id into v_id;
  perform public.audit_log_write('shift_wish_submit', 'shift_wishes:' || v_id::text, null,
    (select to_jsonb(w) from public.shift_wishes w where w.id = v_id), v_row.store_id);
  return v_id;
end $function$;
revoke all on function public.shift_wish_submit(date, text, text, text) from public, anon;
grant execute on function public.shift_wish_submit(date, text, text, text) to authenticated, service_role;   -- 今の ACL と同じ（0275）

-- ══ 3) 店の設定の白名単に 2 鍵（休みの希望の締切の日数と時刻）══════════
CREATE OR REPLACE FUNCTION public.set_store_mine_settings(p_store_id uuid, p_settings jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org      uuid := public.auth_org_id();
  v_role     text := public.auth_role();
  v_store    record;
  v_keys     text[] := array['payslip_visibility','drink_claim','punch_correction_request','ranking','ranking_show_others','reservation_request','shift_request_mode','contract_ack','wish_off_deadline_days','wish_off_deadline_hm'];
  v_k        text;
  v_v        text;
  v_before   jsonb := '{}'::jsonb;
  v_after    jsonb := '{}'::jsonb;
  v_settings jsonb;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' or p_settings = '{}'::jsonb then raise exception 'bad patch'; end if;
  select id, org_id, settings_json into v_store from public.stores where id = p_store_id;
  if v_store.org_id is null or v_store.org_id <> v_org then raise exception 'forbidden'; end if;
  if not (v_role = 'owner' or (v_role = 'manager' and p_store_id = public.auth_store_id())) then raise exception 'forbidden'; end if;   -- ★5 追補1-4: owner／manager 自店
  v_settings := coalesce(v_store.settings_json, '{}'::jsonb);
  for v_k in select jsonb_object_keys(p_settings) loop
    if not (v_k = any(v_keys)) then raise exception 'bad key'; end if;
  end loop;
  -- enum 検証（slide_apply 型＝'bad type' → 値外は 'bad <key>'）
  if p_settings ? 'payslip_visibility' then
    if jsonb_typeof(p_settings->'payslip_visibility') <> 'string' then raise exception 'bad type'; end if;
    v_v := p_settings->>'payslip_visibility';
    if v_v not in ('off','net_only','detail') then raise exception 'bad payslip_visibility'; end if;
  end if;
  if p_settings ? 'drink_claim' then
    if jsonb_typeof(p_settings->'drink_claim') <> 'string' then raise exception 'bad type'; end if;
    if (p_settings->>'drink_claim') not in ('off','on') then raise exception 'bad drink_claim'; end if;
  end if;
  if p_settings ? 'punch_correction_request' then
    if jsonb_typeof(p_settings->'punch_correction_request') <> 'string' then raise exception 'bad type'; end if;
    if (p_settings->>'punch_correction_request') not in ('off','on') then raise exception 'bad punch_correction_request'; end if;
  end if;
  if p_settings ? 'ranking' then
    if jsonb_typeof(p_settings->'ranking') <> 'string' then raise exception 'bad type'; end if;
    if (p_settings->>'ranking') not in ('off','on') then raise exception 'bad ranking'; end if;
  end if;
  if p_settings ? 'ranking_show_others' then
    if jsonb_typeof(p_settings->'ranking_show_others') <> 'string' then raise exception 'bad type'; end if;
    if (p_settings->>'ranking_show_others') not in ('off','on') then raise exception 'bad ranking_show_others'; end if;
  end if;
  if p_settings ? 'reservation_request' then
    if jsonb_typeof(p_settings->'reservation_request') <> 'string' then raise exception 'bad type'; end if;
    if (p_settings->>'reservation_request') not in ('on','off') then raise exception 'bad reservation_request'; end if;
  end if;
  if p_settings ? 'shift_request_mode' then
    if jsonb_typeof(p_settings->'shift_request_mode') <> 'string' then raise exception 'bad type'; end if;
    if (p_settings->>'shift_request_mode') not in ('shift','off_only','store') then raise exception 'bad shift_request_mode'; end if;   -- ★0191: 'store'＝店が決めて本人に通知（希望は集めない）
  end if;
  if p_settings ? 'wish_off_deadline_days' then   -- ★0277（裁定589-d・裁定590 Q1）: 休みの希望の締切＝出勤日の何日前（JSON の整数 0〜60・無い時は受付の式で 3）
    if jsonb_typeof(p_settings->'wish_off_deadline_days') <> 'number' then raise exception 'bad type'; end if;
    if (case when (p_settings->>'wish_off_deadline_days') ~ '^[0-9]{1,2}$' then (p_settings->>'wish_off_deadline_days')::int > 60 else true end) then raise exception 'bad wish_off_deadline_days'; end if;   -- 整数でない（2.5・-1）・100 以上も 'bad'
  end if;
  if p_settings ? 'wish_off_deadline_hm' then   -- ★0277（裁定589-d・裁定590 Q1）: 休みの希望の締切の時刻（'HH:MM'・30 分刻み・無い時は受付の式で '21:00'）
    if jsonb_typeof(p_settings->'wish_off_deadline_hm') <> 'string' then raise exception 'bad type'; end if;
    if (p_settings->>'wish_off_deadline_hm') !~ '^([01][0-9]|2[0-3]):(00|30)$' then raise exception 'bad wish_off_deadline_hm'; end if;
  end if;
  if p_settings ? 'contract_ack' then
    if jsonb_typeof(p_settings->'contract_ack') <> 'boolean' then raise exception 'bad type'; end if;   -- ★5 起票96: T6 契約確認の記録（boolean）
  end if;
  if p_settings ? 'contract_ack' and (p_settings->>'contract_ack')::boolean and coalesce((v_settings->>'contract_ack')::boolean, false) = false then   -- ★4 0162（326 追補7-5／7-6）: OFF→ON の切替時刻＝契約改定 rev（cast_contract_acks.contract_rev と照合・白名単外＝client からは送れない）
    p_settings := p_settings || jsonb_build_object('contract_ack_rev', to_jsonb(clock_timestamp()));   -- ★4 0162（clock_timestamp()＝同一 tx 内で OFF→ON を繰り返しても rev が進む・教訓101）
  end if;   -- ★4 0162
  for v_k in select jsonb_object_keys(p_settings) loop
    v_before := v_before || jsonb_build_object(v_k, v_settings -> v_k);
    v_after  := v_after  || jsonb_build_object(v_k, p_settings -> v_k);
  end loop;
  update public.stores set settings_json = v_settings || p_settings where id = p_store_id;
  perform public.audit_log_write('set_store_mine_settings', 'stores:' || p_store_id::text, v_before, v_after, p_store_id);
end $function$;
revoke all on function public.set_store_mine_settings(uuid, jsonb) from public, anon;
grant execute on function public.set_store_mine_settings(uuid, jsonb) to authenticated, service_role;   -- 今の ACL と同じ（0162:504-505）

-- ══ 3b) 2 店目へ写す店の設定の名簿に 2 鍵（store_copy_settings・本番の今＝0210 版 2 の定義 19c470b0… を写し、v_settings_keys に 2 鍵を足しただけ）══
CREATE OR REPLACE FUNCTION public.store_copy_settings(p_src uuid, p_dst uuid, p_parts text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.auth_org_id();
  v_s public.stores; v_d public.stores;
  v_parts text[];
  v_n jsonb := '{}'::jsonb;
  v_k int;
  -- ★版 2（相談役 11/23 14:10 の ■2-a）: 写す鍵の名簿（名簿に無い鍵は写さない＝lib/nox/ops/store-copy-keys.ts と同じ・検査 nox-multi-store が突き合わせる）
  v_pricing_keys text[] := array['dohan_auto_hon','ext_shimei_enabled','join_mode','service_rate_by_seat'];
  v_comp_keys text[] := array['bonus_tier_mode','cast_register_enabled','default_plan_id','first_visit_in_sales','kind_back_rate','mid_pay','norm_axes','pay_time_basis','pay_time_basis_next','pay_time_basis_next_from','pt_rules_default','reward_axis','sales_back_default_off','sales_basis','sales_norm_enabled','sales_split','sales_subtotal_includes_shimei','sales_subtotal_mode','shimei_norm_enabled','shimei_norm_scope','slide_apply','staff_discount_cap','sys_backs','sys_bonus','sys_cast_register','sys_drink_count_back','sys_hourly','sys_norms','sys_penalties','sys_point_slide','sys_points','sys_sales_rate','sys_sales_slide','sys_staff_discount','sys_wage_cut_rule','trial_back','trial_guarantee_days','trial_wage','withholding_default_cast','withholding_default_staff'];
  v_settings_keys text[] := array['ar_enabled','billing_mode','break_punch'/* ★0214: 休憩の打刻を使う＝2 店目に写す */,'cash_float_default','cast_register_scope','customer_purpose','customer_retention_years','daily_pay_cap_tiers','drink_claim','duty_gate','invoice_reg_no','invoice_registered_on','mynumber_retention_years','okuri_base_amount','okuri_flat_tiers','okuri_mode','pay_discount_base','pay_discount_rates','pay_fee_rates','payment_methods','payslip_visibility','pin_lock_max_fail','pin_lock_minutes','punch_correction_request','punch_methods','punch_mode','ranking','ranking_show_others','receipt_footer','register_window_after_min','register_window_before_min','reservation_request','settlement_close_day','settlement_cycle','settlement_pay_days_after','settlement_presets','settlement_week_close_dow','shift_auto_confirm_hours','shift_cast_confirm','shift_request_mode','show_open_status','wish_off_deadline_days','wish_off_deadline_hm'/* ★0277: 休みの希望の締切＝2 店目に写す */];   -- ★版 4: シフトの無い打刻・契約の確認を出すも写さない（相談役 11/23 21:20 の ■1）・版 3: 打刻の制限の方式・強制・丸めは写さない
  -- ★0210 版 2（相談役 11/25 の便 F【F5】）: 待遇の鍵の名簿に first_visit_in_sales（初回料金の税・サ込みの額を報酬の売上に数えるか）＝lib/nox/ops/store-copy-keys.ts と同じ
  v_hours_keys text[] := array['biz_cutoff_hm','close_hm'];
  v_sj jsonb;
  v_def text;
  v_plans jsonb := '[]'::jsonb;   -- ★12:00 の ■2-b
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if public.auth_role() <> 'owner' then raise exception 'forbidden'; end if;
  select * into v_s from public.stores where id = p_src;
  select * into v_d from public.stores where id = p_dst;
  if v_s.id is null or v_d.id is null or v_s.org_id <> v_org or v_d.org_id <> v_org or p_src = p_dst then raise exception 'forbidden'; end if;
  if coalesce(v_s.settings_json->>'setup_done', '') <> 'true' then raise exception 'src not ready'; end if;
  if coalesce(v_d.settings_json->>'setup_done', '') = 'true' then raise exception 'dst done'; end if;
  select array_agg(distinct x order by x) into v_parts from unnest(coalesce(p_parts, '{}'::text[])) x;
  if coalesce(cardinality(v_parts), 0) = 0 or exists (select 1 from unnest(v_parts) x where x not in ('pricing', 'products', 'comp', 'settings', 'hours')) then raise exception 'bad parts'; end if;
  -- 写し先のその part は空であること（二重に写さない）
  if 'pricing' = any(v_parts) and (exists (select 1 from public.pricing_rules where store_id = p_dst) or exists (select 1 from public.pricing_categories where store_id = p_dst)) then raise exception 'not empty: pricing'; end if;
  if 'products' = any(v_parts) and (exists (select 1 from public.products where store_id = p_dst) or exists (select 1 from public.product_categories where store_id = p_dst)) then raise exception 'not empty: products'; end if;
  if 'comp' = any(v_parts) and (exists (select 1 from public.comp_plans where store_id = p_dst) or exists (select 1 from public.custom_back_defs where store_id = p_dst) or exists (select 1 from public.penalty_config where store_id = p_dst)) then raise exception 'not empty: comp'; end if;
  if 'hours' = any(v_parts) and exists (select 1 from public.store_business_hours where store_id = p_dst) then raise exception 'not empty: hours'; end if;

  create temp table if not exists _nox_copy_map (old uuid primary key, new uuid not null) on commit drop;
  truncate _nox_copy_map;

  -- ランク（料金の指名料と待遇のスライドが指す）＝pricing か comp を写すとき
  --   ★版 2（■2-b）: 写し先にランクが無ければ写して付け替える。写し先にランクがあれば、名前が同じランクに結ぶ（結べないランクが 1 つでもあれば止める）
  if 'pricing' = any(v_parts) or 'comp' = any(v_parts) then
    if not exists (select 1 from public.cast_ranks where store_id = p_dst) then
      insert into _nox_copy_map select r.id, gen_random_uuid() from public.cast_ranks r where r.store_id = p_src;
      insert into public.cast_ranks (id, org_id, store_id, name, sort_order, is_active)
      select m.new, v_org, p_dst, r.name, r.sort_order, r.is_active from public.cast_ranks r join _nox_copy_map m on m.old = r.id where r.store_id = p_src;
      get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('cast_ranks', v_k);
    else
      if exists (select 1 from public.cast_ranks r where r.store_id = p_src and not exists (select 1 from public.cast_ranks d where d.store_id = p_dst and d.name = r.name)) then
        raise exception 'not empty: ranks';
      end if;
      insert into _nox_copy_map select r.id, (select d.id from public.cast_ranks d where d.store_id = p_dst and d.name = r.name order by d.sort_order, d.id limit 1) from public.cast_ranks r where r.store_id = p_src;
      v_n := v_n || jsonb_build_object('cast_ranks_by_name', (select count(*) from public.cast_ranks r where r.store_id = p_src));
    end if;
  end if;

  if 'pricing' = any(v_parts) then
    insert into _nox_copy_map select c.id, gen_random_uuid() from public.pricing_categories c where c.store_id = p_src;
    insert into public.pricing_categories (id, org_id, store_id, name, sort, is_active, first_visit)   -- ★0210 版 2: 初回の印も写す（写さないと 2 店目で初回の区分が通常の区分になる）
    select m.new, v_org, p_dst, c.name, c.sort, c.is_active, c.first_visit from public.pricing_categories c join _nox_copy_map m on m.old = c.id where c.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('pricing_categories', v_k);
    insert into public.pricing_rules (org_id, store_id, fee_kind, seat_kind, dow_mask, time_from_min, time_to_min, rank_id, amount, duration_min, priority, is_active, name, tax_category, category_id, billing_unit, is_default_ext, vip_timing, vip_ext_amount, price_mode, time_end)   -- ★0210 版 2: 2 つの選択も写す（写さないと 2 店目で同じ行が通常の料金として当たる）
    select v_org, p_dst, r.fee_kind, r.seat_kind, r.dow_mask, r.time_from_min, r.time_to_min, (select m.new from _nox_copy_map m where m.old = r.rank_id), r.amount, r.duration_min, r.priority, r.is_active, r.name, r.tax_category,
           (select m.new from _nox_copy_map m where m.old = r.category_id), r.billing_unit, r.is_default_ext, r.vip_timing, r.vip_ext_amount, r.price_mode, r.time_end
    from public.pricing_rules r where r.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('pricing_rules', v_k);
    update public.stores d set hon_fee = s.hon_fee, jonai_fee = s.jonai_fee, dohan_fee = s.dohan_fee, service_rate = s.service_rate, service_rate_by_seat = s.service_rate_by_seat,
           set_min = s.set_min, set_fee = s.set_fee, ext_min = s.ext_min, ext_fee = s.ext_fee, time_mode = s.time_mode, time_per = s.time_per, round_unit = s.round_unit, round_mode = s.round_mode,
           card_tax_rate = s.card_tax_rate, ext_shimei_enabled = s.ext_shimei_enabled, dohan_auto_hon = s.dohan_auto_hon,   -- ★版 2: 席の有無（use_vip・use_counter）は写さない＝席は 2 店目のもの
           settings_json = coalesce(d.settings_json, '{}'::jsonb) || (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(coalesce(s.settings_json, '{}'::jsonb)) e where e.key = any(v_pricing_keys)),
           updated_at = now()
    from public.stores s where s.id = p_src and d.id = p_dst;
  end if;

  if 'products' = any(v_parts) then
    insert into _nox_copy_map select c.id, gen_random_uuid() from public.product_categories c where c.store_id = p_src;
    insert into public.product_categories (id, org_id, store_id, name, sort_order, is_active, default_back_rate, default_track_stock)
    select m.new, v_org, p_dst, c.name, c.sort_order, c.is_active, c.default_back_rate, c.default_track_stock from public.product_categories c join _nox_copy_map m on m.old = c.id where c.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('product_categories', v_k);
    insert into public.products (org_id, store_id, type, category, name, price, back_mode, back_value, unit4_json, hon_pt, is_active, reorder_point, category_id, back_exempt_from_split, sort_order, tax_category, track_stock, pt, back_rate_by_kind)
    select v_org, p_dst, p.type, p.category, p.name, p.price, p.back_mode, p.back_value, p.unit4_json, p.hon_pt, p.is_active, p.reorder_point, (select m.new from _nox_copy_map m where m.old = p.category_id),
           p.back_exempt_from_split, p.sort_order, p.tax_category, p.track_stock, p.pt, p.back_rate_by_kind
    from public.products p where p.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('products', v_k);
  end if;

  if 'comp' = any(v_parts) then
    insert into _nox_copy_map select c.id, gen_random_uuid() from public.comp_plans c where c.store_id = p_src;
    insert into public.comp_plans (id, org_id, store_id, name, base, hon_back, jonai_back, dohan_back, sales_slide, point_slide, is_active, hon_back_mode, hon_back_rate, jonai_back_mode, jonai_back_rate, dohan_back_mode, dohan_back_rate,
           product_back_mode, product_back_rate, product_back_fixed, product_back_fixed_hon, product_back_fixed_jonai, product_back_fixed_free, slide_period, slide_basis, slide_rank_ids, norm_days_target, norm_dohan_target,
           norm_sales_target, norm_shimei_target, slide_apply, slide_method, pt_rules, pay_rate_tiers, slide_streak_n, reward_axis, assess_grace_months, hon_back_unit, jonai_back_unit, dohan_back_unit, product_back_rate_by_kind,
           product_back_fixed_vip, product_back_rate_vip, reservation_back_tiers, back_rate_tiers, advance_loan_agreed, advance_loan_agreed_at, commission_tiers)
    select m.new, v_org, p_dst, c.name, c.base, c.hon_back, c.jonai_back, c.dohan_back, c.sales_slide, c.point_slide, c.is_active, c.hon_back_mode, c.hon_back_rate, c.jonai_back_mode, c.jonai_back_rate, c.dohan_back_mode, c.dohan_back_rate,
           c.product_back_mode, c.product_back_rate, c.product_back_fixed, c.product_back_fixed_hon, c.product_back_fixed_jonai, c.product_back_fixed_free, c.slide_period, c.slide_basis,
           coalesce((select array_agg(m2.new order by o) from unnest(c.slide_rank_ids) with ordinality u(x, o) join _nox_copy_map m2 on m2.old = x), '{}'::uuid[]),   -- ランクを付け替え（★版 2: 付け替えられない ID は残さない・空は空の配列＝NOT NULL）
           c.norm_days_target, c.norm_dohan_target, c.norm_sales_target, c.norm_shimei_target, c.slide_apply, c.slide_method, c.pt_rules, c.pay_rate_tiers, c.slide_streak_n, c.reward_axis, c.assess_grace_months,
           c.hon_back_unit, c.jonai_back_unit, c.dohan_back_unit, c.product_back_rate_by_kind, c.product_back_fixed_vip, c.product_back_rate_vip, c.reservation_back_tiers, c.back_rate_tiers,
           false, null, c.commission_tiers   -- 前借りの同意は店ごと（写さない）
    from public.comp_plans c join _nox_copy_map m on m.old = c.id where c.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('comp_plans', v_k);
    insert into public.comp_plan_components (org_id, store_id, plan_id, kind, mode, amount, rate, params, priority, is_active)
    select v_org, p_dst, m.new, x.kind, x.mode, x.amount, x.rate, x.params, x.priority, x.is_active from public.comp_plan_components x join _nox_copy_map m on m.old = x.plan_id where x.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('comp_plan_components', v_k);
    insert into public.plan_norm_tiers (org_id, store_id, plan_id, week_days_min, week_days_max, days_required, hours_required)
    select v_org, p_dst, m.new, x.week_days_min, x.week_days_max, x.days_required, x.hours_required from public.plan_norm_tiers x join _nox_copy_map m on m.old = x.plan_id where x.store_id = p_src;
    insert into public.plan_rate_bands (org_id, store_id, plan_id, target, from_min, to_min, value_amount, value_rate, priority, is_active)
    select v_org, p_dst, m.new, x.target, x.from_min, x.to_min, x.value_amount, x.value_rate, x.priority, x.is_active from public.plan_rate_bands x join _nox_copy_map m on m.old = x.plan_id where x.store_id = p_src;
    insert into public.plan_event_bonuses (org_id, store_id, plan_id, kind, day_from, day_to, target, add_rate, add_amount, label, is_active)
    select v_org, p_dst, m.new, x.kind, x.day_from, x.day_to, x.target, x.add_rate, x.add_amount, x.label, x.is_active from public.plan_event_bonuses x join _nox_copy_map m on m.old = x.plan_id where x.store_id = p_src;
    insert into public.custom_back_defs (org_id, store_id, name, basis, value, cond_json, is_active)
    select v_org, p_dst, x.name, x.basis, x.value, x.cond_json, x.is_active from public.custom_back_defs x where x.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('custom_back_defs', v_k);
    insert into public.penalty_config (org_id, store_id, fine_absent, fine_late, hours_per_shift, norm_on, norm_days_flat, norm_days_per, norm_dohan_flat, norm_dohan_per, late_grace_min, early_grace_min, over_grace_min,
           norm_shimei_flat, norm_shimei_per, norm_sales_flat, norm_sales_per, norm_sales_unit)
    select v_org, p_dst, x.fine_absent, x.fine_late, x.hours_per_shift, x.norm_on, x.norm_days_flat, x.norm_days_per, x.norm_dohan_flat, x.norm_dohan_per, x.late_grace_min, x.early_grace_min, x.over_grace_min,
           x.norm_shimei_flat, x.norm_shimei_per, x.norm_sales_flat, x.norm_sales_per, x.norm_sales_unit
    from public.penalty_config x where x.store_id = p_src;
    -- 待遇の鍵（制度の ON／OFF・体入の条件など）＝default_plan_id は付け替え（無ければ外す）
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v_sj from jsonb_each(coalesce(v_s.settings_json, '{}'::jsonb)) e where e.key = any(v_comp_keys) and e.key <> 'default_plan_id';
    v_def := v_s.settings_json->>'default_plan_id';
    if v_def is not null and exists (select 1 from _nox_copy_map m where m.old::text = v_def) then
      v_sj := v_sj || jsonb_build_object('default_plan_id', (select m.new from _nox_copy_map m where m.old::text = v_def));
    end if;
    update public.stores set settings_json = coalesce(settings_json, '{}'::jsonb) || v_sj, updated_at = now() where id = p_dst;
  end if;

  if 'hours' = any(v_parts) then
    insert into public.store_business_hours (org_id, store_id, dow, is_closed, open_hm, close_hm)
    select v_org, p_dst, h.dow, h.is_closed, h.open_hm, h.close_hm from public.store_business_hours h where h.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('store_business_hours', v_k);
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v_sj from jsonb_each(coalesce(v_s.settings_json, '{}'::jsonb)) e where e.key = any(v_hours_keys);
    update public.stores set settings_json = coalesce(settings_json, '{}'::jsonb) || v_sj, open_time = v_s.open_time, updated_at = now() where id = p_dst;
  end if;

  if 'settings' = any(v_parts) then
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v_sj from jsonb_each(coalesce(v_s.settings_json, '{}'::jsonb)) e
    where e.key = any(v_settings_keys);   -- ★版 2: 写す鍵の名簿だけ
    update public.stores d set settings_json = coalesce(d.settings_json, '{}'::jsonb) || v_sj,
           business_tax_status = s.business_tax_status, price_display = s.price_display, invoice_status = s.invoice_status, invoice_reg_no = s.invoice_reg_no, invoice_registered_on = s.invoice_registered_on,
           tax_rounding = s.tax_rounding, card_surcharge_rate = s.card_surcharge_rate, receivable_policy = s.receivable_policy, tax_inclusive_display = s.tax_inclusive_display,
           payment_methods = s.payment_methods, punch_methods = s.punch_methods,   -- ★版 4: シフトの無い打刻も写さない・版 3: 打刻の強制・制限の方式・丸めは写さない
           manager_punch_enabled = s.manager_punch_enabled, legal_name = s.legal_name, trade_name = coalesce(d.trade_name, d.name),   -- ★版 2: 屋号は店ごと（2 店目の店名）
           receipt_default_desc = s.receipt_default_desc, updated_at = now()
    from public.stores s where s.id = p_src and d.id = p_dst;
    v_n := v_n || jsonb_build_object('settings_keys', (select count(*) from jsonb_object_keys(v_sj)));
  end if;

  -- ★12:00 の ■2-b: 待遇のプランの付け替えの対応（作った順＝初期設定の「基本プラン」→「体験入店」の順）と 1 店目の既定のプラン＝画面はこの ID で結ぶ（名前で探さない）
  if 'comp' = any(v_parts) then
    v_plans := (select coalesce(jsonb_agg(jsonb_build_object('src', c.id, 'dst', m.new, 'active', c.is_active) order by c.created_at, c.id), '[]'::jsonb)
                from public.comp_plans c join _nox_copy_map m on m.old = c.id where c.store_id = p_src);
  end if;
  perform public.audit_log_write('store_copy_settings', 'stores:' || p_dst::text, null,
    jsonb_build_object('src', p_src, 'parts', to_jsonb(v_parts), 'counts', v_n), p_dst);
  return jsonb_build_object('parts', to_jsonb(v_parts), 'counts', v_n, 'plans', v_plans,
    'default_src', case when 'comp' = any(v_parts) then coalesce(v_s.settings_json->'default_plan_id', 'null'::jsonb) else 'null'::jsonb end);
end $function$;
-- ACL は CREATE OR REPLACE で今のまま（0210 と同じ流儀・作り直さない）

-- ══ 4) 止め：数と形（違えば raise＝取引ごと戻る）══════════════════
do $chk$
declare n_fn int; n_tbl int; n_pol int; n2 int; n3 int; q text;
begin
  select count(*) into n_fn from pg_proc where pronamespace = 'public'::regnamespace;
  select count(*) into n_tbl from pg_tables where schemaname = 'public';
  select count(*) into n_pol from pg_policy;
  select count(*) into n2 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'shift_day_visible_to_cast';
  select count(*) into n3 from pg_policies where qual like '%shift_day_visible_to_cast%' or with_check like '%shift_day_visible_to_cast%';
  select qual into q from pg_policies where schemaname = 'public' and tablename = 'shifts' and policyname = 'shifts_select';
  if n_fn <> 539 or n_tbl <> 134 or n_pol <> 152 then raise exception '0277: 数が違う fn % tbl % pol %', n_fn, n_tbl, n_pol; end if;
  if n2 <> 1 then raise exception '0277: shift_day_visible_to_cast が % 本（1 本でない）', n2; end if;
  if n3 <> 1 then raise exception '0277: shift_day_visible_to_cast を使うポリシーが % 本（1 本でない）', n3; end if;
  if q is distinct from '((org_id = auth_org_id()) AND ((auth_role() = ''owner''::text) OR (store_id = auth_store_id())) AND ((auth_role() <> ''cast''::text) OR ((cast_id = auth_cast_id()) AND ((status = ''proposed''::text) OR shift_day_visible_to_cast(store_id, date, status)))))' then
    raise exception '0277: shifts_select の字が 0276 と違う';
  end if;
  if to_regprocedure('public.shift_wish_submit(date,text,text,text)') is null or to_regprocedure('public.set_store_mine_settings(uuid,jsonb)') is null or to_regprocedure('public.store_copy_settings(uuid,uuid,text[])') is null then
    raise exception '0277: 受付か店の設定か写しの関数が無い';
  end if;
end
$chk$;

commit;
