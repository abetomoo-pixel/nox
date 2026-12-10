-- 0300_store_copy_keys（番号 0300＝台帳 12/9 の予約・元の仮の番号＝03ck・2 店目に写す鍵の一覧を F・AR にそろえる・相談役 12/9＝丙・12/9 mig の起草担当・下書き＝当てない・合図は相談役）
--   名前: 0300 2 店目に写す鍵の一覧（store_copy_settings の店舗設定の鍵の名簿の 1 行だけを変える）。番号＝0300（台帳 12/9 の予約・本文の中の「03ck」の注は md5 を変えないため残す）。
--   元の紙: docs/tmp/plan_1203/S2/copykeys_T_F_AR_1209.md（a9330f84…）の推奨 丙・5 節の問い 4 つは推奨の側（写す・pay_split と first_half_pay_day は写さない・AR が先に出る間の手当ては README の案）。
--   中身：store_copy_settings（2 店目へ写す）を作り直す。T の 0293 の本文（docs/tmp/plan_1203/T/v3_1209/m0293/body.sql:79〜:237・prosrc の md5（CR 抜き）6f4fd95803941861800f45da0ac5d6e1）から、
--     店舗設定の鍵の名簿の 1 行（0293 の :94）だけを変える＝ar_deduct_cap_quarter を足す（AR 0298 が書く鍵・receivable_policy の列と対）・daily_pay_cap_tiers を外す（F 0291 で書き手も読み手も無くなった鍵）。
--     変える行の中に注を 2 つ（足した鍵の後の /* */ と行の末の --）。ほかの行・署名・戻り値・柵（冒頭の null guard・課金ゲート・owner）・監査（audit_log_write）は 0293 と 1 字も変えない。
--     ACL は create or replace で今のまま（{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}＝revoke／grant を書かない＝0293 と同じ）。
--   数：関数 ±0・表 ±0・ポリシー ±0（F・T・AR の後の 568／141／162 のまま）。お金：額の式は無い（2 店目の天引きの上限の ON／OFF が 1 店目と同じになる事だけ）。
--   当てる順：F（0291）・T（0292／0293）・AR（0297／0298）の 3 つが本番に出た後（T より前は pre の md5 の柵が止める）。
--   翻訳元：docs/tmp/plan_1203/T/v3_1209/m0293/body.sql:79〜:237（store_copy_settings の 0293 の本文）＝その元は 0279 store_copy_settings（本番の今・md5 3c76ecd8…）。
--   貼る前: docs/tmp/plan_1203/COPYKEYS/v1_1209/m03ck/pre.sql（返りが貼り先証明の 1 行だけなら貼ってよい）。
--   検証クエリ（貼った後）: docs/tmp/plan_1203/COPYKEYS/v1_1209/m03ck/ver.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs;・各行の ok が全部 true）。
begin;
set local lock_timeout = '10s';

-- ===== 2 店目へ写す：店舗設定の鍵の名簿の 1 行だけ変える（0293 の本文の上・ACL は create or replace で今のまま） =====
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
  v_settings_keys text[] := array['ar_deduct_cap_quarter'/* ★03ck（丙）: 売掛の天引きの 1/4 の上限＝receivable_policy の列と ar_enabled と対で写す（AR 0298） */,'ar_enabled','billing_mode','break_punch'/* ★0214: 休憩の打刻を使う＝2 店目に写す */,'cash_float_default','cast_register_scope','customer_purpose','customer_retention_years','drink_claim','duty_gate','invoice_reg_no','invoice_registered_on','mynumber_retention_years','okuri_base_amount','okuri_flat_tiers','okuri_mode','pay_discount_base','pay_discount_rates','pay_fee_rates','payment_methods','payslip_visibility','pin_lock_max_fail','pin_lock_minutes','punch_correction_request','punch_methods','punch_mode','ranking','ranking_show_others','receipt_footer','register_window_after_min','register_window_before_min','reservation_request','settlement_close_day','settlement_cycle','settlement_pay_days_after','settlement_presets','settlement_week_close_dow','shift_auto_confirm_hours','shift_cast_confirm','shift_request_mode','show_open_status','wish_off_deadline_days','wish_off_deadline_hm'/* ★0277: 休みの希望の締切＝2 店目に写す */];   -- ★版 4: シフトの無い打刻・契約の確認を出すも写さない（相談役 11/23 21:20 の ■1）・版 3: 打刻の制限の方式・強制・丸めは写さない   -- ★03ck（丙・相談役 12/9）: daily_pay_cap_tiers を外した（F 0291 で日払いの上限を仕組みごと外した＝食い違い 134）・ar_deduct_cap_quarter を足した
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
    insert into public.pricing_rules (org_id, store_id, fee_kind, seat_kind, dow_mask, time_from_min, time_to_min, rank_id, amount, duration_min, priority, is_active, name, tax_category, category_id, billing_unit, is_default_ext, vip_timing, vip_ext_amount, price_mode, time_end, ext_fee_pct, ext_back_pct)   -- ★0279: 延長の行の割合 2 つも写す・★0210 版 2: 2 つの選択も写す（写さないと 2 店目で同じ行が通常の料金として当たる）
    select v_org, p_dst, r.fee_kind, r.seat_kind, r.dow_mask, r.time_from_min, r.time_to_min, (select m.new from _nox_copy_map m where m.old = r.rank_id), r.amount, r.duration_min, r.priority, r.is_active, r.name, r.tax_category,
           (select m.new from _nox_copy_map m where m.old = r.category_id), r.billing_unit, r.is_default_ext, r.vip_timing, r.vip_ext_amount, r.price_mode, r.time_end, r.ext_fee_pct, r.ext_back_pct
    from public.pricing_rules r where r.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('pricing_rules', v_k);
    update public.stores d set hon_fee = s.hon_fee, jonai_fee = s.jonai_fee, dohan_fee = s.dohan_fee, service_rate = s.service_rate, service_rate_by_seat = s.service_rate_by_seat,
           set_min = s.set_min, set_fee = s.set_fee, ext_min = s.ext_min, ext_fee = s.ext_fee, time_mode = s.time_mode, time_per = s.time_per, round_unit = s.round_unit, round_mode = s.round_mode,
           card_tax_rate = s.card_tax_rate, ext_shimei_enabled = s.ext_shimei_enabled, dohan_auto_hon = s.dohan_auto_hon, free_nom_back = s.free_nom_back,   -- ★0279（裁定568-4）: 無料の指名のバック・★版 2: 席の有無（use_vip・use_counter）は写さない＝席は 2 店目のもの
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
           product_back_fixed_vip, product_back_rate_vip, reservation_back_tiers, back_rate_tiers, advance_loan_agreed, advance_loan_agreed_at, commission_tiers, hon_ext_back, jonai_ext_back)   -- ★0279
    select m.new, v_org, p_dst, c.name, c.base, c.hon_back, c.jonai_back, c.dohan_back, c.sales_slide, c.point_slide, c.is_active, c.hon_back_mode, c.hon_back_rate, c.jonai_back_mode, c.jonai_back_rate, c.dohan_back_mode, c.dohan_back_rate,
           c.product_back_mode, c.product_back_rate, c.product_back_fixed, c.product_back_fixed_hon, c.product_back_fixed_jonai, c.product_back_fixed_free, c.slide_period, c.slide_basis,
           coalesce((select array_agg(m2.new order by o) from unnest(c.slide_rank_ids) with ordinality u(x, o) join _nox_copy_map m2 on m2.old = x), '{}'::uuid[]),   -- ランクを付け替え（★版 2: 付け替えられない ID は残さない・空は空の配列＝NOT NULL）
           c.norm_days_target, c.norm_dohan_target, c.norm_sales_target, c.norm_shimei_target, c.slide_apply, c.slide_method, c.pt_rules, c.pay_rate_tiers, c.slide_streak_n, c.reward_axis, c.assess_grace_months,
           c.hon_back_unit, c.jonai_back_unit, c.dohan_back_unit, c.product_back_rate_by_kind, c.product_back_fixed_vip, c.product_back_rate_vip, c.reservation_back_tiers, c.back_rate_tiers,
           false, null, c.commission_tiers, c.hon_ext_back, c.jonai_ext_back   -- 前借りの同意は店ごと（写さない）・★0279: 延長時のバック額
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
    insert into public.store_business_hours (org_id, store_id, dow, is_closed, open_hm, close_hm, shift_start_hm, shift_end_hm)   -- ★0293（裁定579・T-4）: シフトの時間も写す
    select v_org, p_dst, h.dow, h.is_closed, h.open_hm, h.close_hm, h.shift_start_hm, h.shift_end_hm from public.store_business_hours h where h.store_id = p_src;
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

commit;
