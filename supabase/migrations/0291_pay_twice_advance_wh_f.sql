-- 0291_pay_twice_advance_wh_f（束 F・2026-12-08 夜便の下書き＝当てない・push しない・commit しない）
--   ★載せ直し（12/8 夜・載せ直しの担当）：番号を 0288 → 0291 に取り直した（0287〜0289 は束 E-2 の版 2）。積む順 E-3 版 2（0290）の後。前提の数＝本番の今（E-2 の後）551／137／158（pg_policy）＝pg_policies public 152・E-3 版 2 は数を変えない。翻訳元の md5 は 12/8 夜の読み（E3/v2_1208/live/read_pre_all_1209.out.txt＝v1 の事前確認の md5 の行が NG なし）で同じ。
--   名前：0291_pay_twice_advance_wh_f。紙＝docs/tmp/plan_1203/F/v2_1208/README_F_v2_1208.md・案の紙 docs/tmp/plan_1203/F/PLAN_F_1207.md。作る道具＝gen/gen_f.mjs（DB に繋がない・置き換えは 1 回ずつ assert）。
--   翻訳元：本番の今の定義（12/8 17:44 に読取の取引で読んだ＝live/fn・md5 は下）＋ 月 2 回払い B-1 の起草 docs/tmp/pay_twice_1129/planB1/mig/body.sql（① 表・② set_store_profile・③ first_half_pay_issue_bulk・⑤ の柵）。
--     daily_pay_issue 7682a56c43f1af8dc39a4f78e86f5fb1（0250）・daily_pay_cancel adc3cbf779ed66007a2f069d33a233b3（0274）・withholding_monthly_summary ab09f9027111a6d34188b0f219192e02（0269）・set_store_profile d86db62f22393d579ef0b4ad1989d8ea・withholding_calc 532d05c73d9c9dcba14e6b1fe840411e（変えない）。
--   中身（1 本にまとめた＝束 F Q1：同じ関数を続けて 2 回作り直さない）：
--     ① daily_pays に列 7 つ・CHECK 7 つ・部分一意の索引 1 つ（planB1・区分の写しと日数は前払の行にも＝束 F Q7）。
--     ② set_store_profile：白名単に pay_split・first_half_pay_day（planB1＝裁定560／571）・daily_pay_cap_tiers を白名単と検証から外す（食い違い 134）。
--     ③ 新しい内部関数 advance_withholding_step（前払の源泉の式＝裁定575-1 案 A 累計・差し替え点の SQL の 1 か所・4 ロール revoke）。
--     ④ 新しい関数 first_half_pay_issue_bulk（planB1・service_role だけ・源泉は ③ を呼ぶ＝1〜15 日の前払と同じ累計）。
--     ⑤ daily_pay_issue：上限の塊を外す（134）・前払も渡す時に ③ で源泉を引く（575-1）・前払の行に区分の写しと日数。
--     ⑥ daily_pay_cancel：源泉を引いた前払・前半分の、納付を記録した月（払った日の JST の月）の取消を断る（'advance tax paid'／'first half tax paid'）。
--     ⑦ withholding_monthly_summary：日払いの塊に源泉を引いた前払と前半分を足す（月＝払った日の JST の月＝0269 のまま）・区分は写しで分ける。
--   数：関数 +2（advance_withholding_step・first_half_pay_issue_bulk）・表 0・ポリシー 0。当てる前の数は E-2・E-3 の後に取り直す（12/8 17:44 の本番＝545／137／152）。
--   変えない物：withholding_calc・withholding_rate_of・payroll_finalize・daily_pays_of_run・biz_date_of・withholding_payment_record・store_add の写す鍵の名簿（daily_pay_cap_tiers が残る＝紙に名指し）・表の権限・RLS。今ある行は 1 行も書き換えない。
--   ★税の式で変えるのは裁定575（12/7・仮で進める 3 つ）のうち 575-1（前払の源泉＝累計）だけ。月 2 回払いの式は裁定571／572（B-1）。紙の 3 節。
--   事前確認：m0291/pre.sql（1 文目＝貼り先証明・2 文目の返りが 0 行なら当ててよい）。検証クエリ：m0291/ver.sql（1 文目＝貼り先証明 select 'nox-project-proof', count(*) from public.orgs;・2 文目の各行 k, v, ok）。
begin;
set local lock_timeout = '10s';

-- ① 表 daily_pays（planB1 の ① ＋束 F Q7）
alter table public.daily_pays
  add column purpose text,
  add column suggested_gross integer,
  add column suggested_basis jsonb,
  add column method text,
  add column note text,
  add column calc_days smallint,
  add column withholding_kind text;
comment on column public.daily_pays.purpose is '★0291（planB1 の 0271）（裁定571）: 行の目的。first_half＝前半分の支払い（1〜15 日・発行の時に源泉を引いた行）・null＝今までの行（前払・日次精算）';
comment on column public.daily_pays.suggested_gross is '★0291（planB1 の 0271）: 画面が出した額（額面・円）。店が直したかは gross と比べて分かる。null＝画面が額を出さなかった（月給の人）・今までの行';
comment on column public.daily_pays.suggested_basis is '★0291（planB1 の 0271）: 画面が出した額の内訳の写し（1〜15 日の日計の和・既に渡した額・上限・D1・出した時刻）。発行の時点の値＝後で書き換えない';
comment on column public.daily_pays.method is '★0291（planB1 の 0271）: 払い方。cash／transfer／other・null＝現金の扱い（今までの行）。日報の現金支払は cash と null だけ数える';
comment on column public.daily_pays.note is '★0291（planB1 の 0271）: 直した訳（1〜200 字）';
comment on column public.daily_pays.calc_days is '★0291（裁定571・575-1）: 源泉の日数。前半分＝D1（計算期間のうち 1〜15 日の暦日数）・前払＝累計の窓の初めから渡す日までの暦日数（繰り下げ＝1）。発行の時に決まり、確定で書き換えない';
comment on column public.daily_pays.withholding_kind is '★0291（裁定571・575-1）: 発行の時の源泉区分の写し（hostess／other_204／manual／none）。前半分と前払（0291 より後の行）・後から区分を変えても動かない';
alter table public.daily_pays
  add constraint daily_pays_purpose_ck check (purpose is null or purpose = 'first_half'),
  add constraint daily_pays_first_half_shape_ck check (purpose is null or (kind = 'advance' and settle_period is not null and calc_days is not null and withholding_kind is not null and withholding >= 0)),
  add constraint daily_pays_calc_days_ck check (calc_days is null or (purpose = 'first_half' and calc_days between 1 and 15) or (purpose is null and kind = 'advance' and calc_days between 1 and 31)),   -- ★0291（束 F Q7）: 前払の行にも累計の日数を書く
  add constraint daily_pays_withholding_kind_ck check (withholding_kind is null or (kind = 'advance' and withholding_kind in ('hostess','other_204','manual','none'))),   -- ★0291（束 F Q7）: 前払の行にも区分の写し
  add constraint daily_pays_suggested_gross_ck check (suggested_gross is null or suggested_gross >= 0),
  add constraint daily_pays_method_ck check (method is null or method in ('cash','transfer','other')),
  add constraint daily_pays_note_ck check (note is null or length(note) between 1 and 200);
-- 1 人・1 か月・前半分は 1 行だけ（取消した行は数えない）＝D1 を 1 回しか使わせない柵
create unique index daily_pays_first_half_one on public.daily_pays (cast_id, settle_period) where purpose = 'first_half' and cancelled_at is null;

-- ② set_store_profile（planB1 の ②＝2 鍵 ＋ 食い違い 134＝daily_pay_cap_tiers を外す）
CREATE OR REPLACE FUNCTION public.set_store_profile(p_store_id uuid, p_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org      uuid := public.auth_org_id();
  v_store    record;
  v_keys     text[] := array['name','short','ext_shimei_enabled','dohan_auto_hon',
                             'store_code','display_name','show_open_status','shift_cast_confirm',   -- ★1 0147: 末尾 '];' → ','（12 キーを続ける）
                             'biz_type','billing_mode','setup_done',                                  -- ★1 0147: 裁定269-1 の 12 キー（enum 2・bool 10）
                             'sys_hourly','sys_backs','sys_sales_rate','sys_points','sys_sales_slide',   -- ★1
                             'sys_point_slide','sys_norms','sys_penalties','sys_bonus',                   -- ★1（0151 ★4: 末尾 '];' → ','）
                             'reward_axis',                                                               -- ★0201o（相談役 Y3a）: 店の報酬の軸
                             'sales_basis','sales_back_default_off',                                    -- ★0201q（相談役 ②）: 売上の基準（請求額／小計）・既定の売上歩合を止める
                             'slide_apply',                                                               -- ★4 0151: 裁定287-4 の 1 キー（0154 ★7: 末尾 '];' → ','）
                             'settlement_presets',                                                        -- ★7 0154: 裁定294-7 の 1 キー（0153 ★5: 末尾 '];' → ','）
                             'customer_purpose','customer_retention_years',                               -- ★5 0153: 裁定305-11／293-4 の 2 キー（0155 ★4: 末尾 '];' → ','）
                             -- ★0201b ★4（2026-11-11 相談役）: ar_enabled を白名単から外す（売掛の書き手は set_store_receivable_policy の 1 本＝列と ar_enabled を同時に書く）
                             'okuri_base_amount',                                                         -- ★4 0158: 裁定317 の 1 キー（整数 0〜99999）（0164 ★2: 末尾 '];' → ','）
                             -- ★0201b ★3（2026-11-10）: tax_inclusive_display を白名単から外す（税込の表示は stores.price_display が正本＝計算と凍結の実体）
                             'invoice_registered_on','pay_day','use_vip','use_counter','payment_methods','punch_methods',   -- ★2 0164: 裁定331 C 5 項目＋334 フロア機能（列側 7 キー）（0172 ★3: 末尾 '];' → ','）
                             'settlement_cycle','mid_pay','shift_auto_confirm_hours',   -- ★3 0172: 裁定349 の 2 キー（精算方式・途中払い）＋裁定380 の自動確定時間（0173 ★7: 末尾 '];' → ','）
                             'join_mode','cast_register_device','pay_fee_rates','trial_guarantee_days','default_plan_id',   -- ★7 0173: 裁定386／389／393／396 の 5 キー（0175 ★3: 末尾 '];' → ','）
                             'sys_wage_cut_rule','bonus_tier_mode','sales_split','pt_rules_default',                         -- ★3 0175: X13-I ②（就業規則に減給の定め）・裁定404（達成ボーナスの段）・409（売上の分け方）・405（店の既定 pt ルール）
                             'punch_enforce','punch_restrict_mode','punch_lat','punch_lng','punch_radius_m',                 -- ★8 0175（398 打刻設定・列側）
                             'punch_require_shift','punch_round_unit','punch_round_mode','punch_round_consent_version',       -- ★8 0175（398）: 同意版は列に書かず punch_round_consents に 1 行（v2: 末尾 '];' → ','）
                             'service_rate_by_seat','pay_discount_rates','sys_drink_count_back','sales_subtotal_mode','sales_subtotal_includes_shimei',   -- ★11 0175 v2（CN-R ②③⑨⑩）
                             'settlement_week_close_dow','settlement_pay_days_after',   -- ★0291（食い違い 134・12/8 の決め「日払いの上限は仕組みごと外す」）: 'daily_pay_cap_tiers' を白名単から外した
                             'sys_staff_discount','staff_discount_cap','sys_cast_register',
                             'kiosk_features','kiosk_idle_sec','kiosk_person_idle_minutes',   -- ★0192 M-49
                             'okuri_flat_tiers',
                             'pay_discount_base',
                             'duty_gate',
                             'kind_back_rate','withholding_default_cast','withholding_default_staff','cash_float_default','settlement_close_day',
                             'punch_mode','register_window_before_min','register_window_after_min',
                             'line_notify',
                             'cast_register_scope',
                             -- ★0201f（裁定483）: マイナンバーの廃棄の候補の年数（整数 1〜20・既定 7）
                             'trial_wage','trial_back','mynumber_retention_years','first_visit_in_sales',
                             'pay_split','first_half_pay_day'];   -- ★0210（起票140・Agoora の決め）: 込みの額を報酬の売上に数えるか（boolean・既定 true）   -- ★0200（裁定473）: 会計できる卓＝all（既定）／own   -- ★0199（裁定459・M-114）: LINE 通知の種類ごとの ON／OFF（object）   -- ★0197（裁定455 の 1・5）: 打刻の 3 択目（'punch'／'store'）と確定シフトの前後の窓（分）   -- ★0191（便 OB-2 ⑤）: 初期設定 v5 の器なし 5 項目   -- ★0190（裁定436）: 打刻ゲート（boolean・既定 true＝false の店はレジの check_* で打刻を見ない）   -- ★0187（便 CASH）: 現金割引の基準（total＝合計から・既定／subtotal＝小計から）   -- ★1 0180（裁定414 追補）: 送り 定額の距離区分（配列・最大 3・{code,name,amount}）                                                                -- ★27 0175 v2 追補 2 同乗 R-7（裁定423 候補）                                     -- ★24／★25 0175 v2 追補 2（裁定421 候補・裁定420）                   -- ★11 0175 v2（CN-R ⑳ 週払い・日払いの上限）
  v_k        text;
  v_before   jsonb := '{}'::jsonb;
  v_after    jsonb := '{}'::jsonb;
  v_name     text;
  v_short    text;
  v_code     text;
  v_disp     text;
  v_ext      boolean;
  v_dohan    boolean;
  v_open     boolean;
  v_confirm  boolean;
  v_settings jsonb;
  v_biz      text;      -- ★2 0147: biz_type（enum text 5 値）
  v_bill     text;      -- ★3 0147: billing_mode（enum text 3 値）
  v_setup_done boolean;   -- ★4 0147: setup_done（show_open_status と同型）
  v_s_hourly boolean;   -- ★4 0147: sys_hourly（show_open_status と同型）
  v_s_backs  boolean;   -- ★4 0147: sys_backs（show_open_status と同型）
  v_s_sales_rate boolean;   -- ★4 0147: sys_sales_rate（show_open_status と同型）
  v_s_points boolean;   -- ★4 0147: sys_points（show_open_status と同型）
  v_s_sales_slide boolean;   -- ★4 0147: sys_sales_slide（show_open_status と同型）
  v_s_point_slide boolean;   -- ★4 0147: sys_point_slide（show_open_status と同型）
  v_reward_axis   text;      -- ★0201o: reward_axis（null＝キーを消す）
  v_sales_basis   text;      -- ★0201q: sales_basis（null＝キーを消す）
  v_sb_off        boolean;   -- ★0201q: sales_back_default_off
  v_s_norms  boolean;   -- ★4 0147: sys_norms（show_open_status と同型）
  v_s_penalties boolean;   -- ★4 0147: sys_penalties（show_open_status と同型）
  v_s_bonus  boolean;   -- ★4 0147: sys_bonus（show_open_status と同型）
  v_slide    text;      -- ★4 0151: slide_apply（enum text 2 値・biz_type と同型）
  v_presets  jsonb;     -- ★7 0154: settlement_presets（配列・最大 10）
  v_pe       jsonb;     -- ★7 0154: settlement_presets の要素
  v_purpose  text;      -- ★5 0153: customer_purpose（display_name と同型・≤200）
  v_years    numeric;   -- ★5 0153: customer_retention_years（整数 1〜10）
  v_ar       boolean;   -- ★4 0155: ar_enabled（show_open_status と同型）
  v_okb      numeric;   -- ★4 0158: okuri_base_amount（整数 0〜99999）
  v_inv_on   date;      -- ★2 0164: invoice_registered_on（'YYYY-MM-DD' か null）
  v_pay_day  numeric;   -- ★2 0164: pay_day（整数 1〜31）
  v_tax_inc  boolean;   -- ★2 0164: tax_inclusive_display
  v_use_vip  boolean;   -- ★2 0164: use_vip
  v_use_ctr  boolean;   -- ★2 0164: use_counter
  v_paym     jsonb;     -- ★2 0164: payment_methods（object・cash／card／emoney／qr・boolean・cash は true）
  v_punch    jsonb;     -- ★2 0164: punch_methods（object・self／proxy／kiosk・boolean・1 つ以上 true）
  v_jk       text;      -- ★2 0164: jsonb の検査用キー
  v_cycle    text;      -- ★3 0172: settlement_cycle（enum text 4 値・slide_apply と同型）
  v_midpay   text;      -- ★3 0172: mid_pay（enum text 2 値）
  v_psplit   text;      -- ★560: pay_split（支払いの回数・enum text 2 値）
  v_fhday    numeric;   -- ★560: first_half_pay_day（前半分の支払日・整数 16〜31・null＝鍵を消す）
  v_autoh    numeric;   -- ★3 0172: shift_auto_confirm_hours（整数 0〜168・0＝自動確定しない）
  v_join     text;      -- ★2 0173: join_mode（enum text 2 値）
  v_crdev    text;      -- ★3 0173: cast_register_device（enum text 2 値）
  v_pfr      jsonb;     -- ★6 0173: pay_fee_rates（object・card／emoney／other・整数 0〜100）
  v_pfk      text;      -- ★6 0173: jsonb の検査用キー
  v_pfv      numeric;   -- ★6 0173: 率の検査用
  v_tgd      numeric;   -- ★7 0173: trial_guarantee_days（整数 1〜90）
  v_dpid     uuid;      -- ★7 0173: default_plan_id（自店の有効な comp_plans.id）
  v_wcr      boolean;   -- ★3 0175: sys_wage_cut_rule（show_open_status と同型）
  v_btm      text;      -- ★3 0175: bonus_tier_mode（enum text 2 値 max／sum）
  v_split    text;      -- ★3 0175: sales_split（enum text 2 値 prorate／equal）
  v_ptr      jsonb;     -- ★3 0175: pt_rules_default（object・pt_rules_check）
  v_penf     boolean;   -- ★8 0175: punch_enforce
  v_pmode    text;      -- ★8 0175: punch_restrict_mode（5 値）
  v_plat     double precision;   -- ★8 0175: punch_lat（-90〜90・null 可）
  v_plng     double precision;   -- ★8 0175: punch_lng（-180〜180・null 可）
  v_prad     numeric;   -- ★8 0175: punch_radius_m（整数 10〜100000・null 可）
  -- ★0201g 作り直し（2026-11-12 相談役）: ハードの保存の検査に使う値（patch にキーがあれば patch の値・無ければ店の今の値）
  v_chk_enf  boolean;
  v_chk_mode text;
  v_chk_ip   boolean;
  v_chk_geo  boolean;
  v_preq     text;      -- ★8 0175: punch_require_shift（off／warn／block）
  v_prunit   numeric;   -- ★8 0175: punch_round_unit（1／5／10／15／30）
  v_prmode   text;      -- ★8 0175: punch_round_mode（staff_favor／store_favor／nearest）
  v_pcv      text;      -- ★8 0175: punch_round_consent_version
  v_actor    uuid;      -- ★8 0175: 同意ログの changed_by
  v_srs      jsonb;     -- ★11 v2: service_rate_by_seat
  v_pdr      jsonb;     -- ★11 v2: pay_discount_rates
  v_sdcb     boolean;   -- ★11 v2: sys_drink_count_back
  v_ssm      text;      -- ★11 v2: sales_subtotal_mode
  v_ssis     boolean;   -- ★11 v2: sales_subtotal_includes_shimei
  v_wcd      numeric;   -- ★11 v2: settlement_week_close_dow
  v_pda      numeric;   -- ★11 v2: settlement_pay_days_after
  v_ssd      numeric;   -- ★24 v2 追補 2: sys_staff_discount（0 承認制／1 上限内は即時／2 不可）
  v_sdc      numeric;   -- ★24 v2 追補 2: staff_discount_cap（円・上限内は即時の上限）
  v_scr      numeric;   -- ★25 v2 追補 2: sys_cast_register（0 OFF／1 注文のみ／2 会計まで）
  v_scope    text;
  v_trw      numeric;   -- ★0201c（裁定480）: trial_wage（体入の時給・整数 0〜100000）
  v_trb      text;      -- ★0201c（裁定480）: trial_back（体入中のバック＝same／none）      -- ★0200（裁定473）: cast_register_scope
  -- ★0201f（裁定483）: mynumber_retention_years（整数 1〜20）
  v_myret    numeric;
  v_kf       jsonb;     -- ★27 v2 R-7: kiosk_features {punch, register, shift}
  v_pdb      text;      -- ★0187: pay_discount_base
  v_dg       boolean;   -- ★0190: duty_gate
  v_oft      jsonb;     -- ★1 0180: okuri_flat_tiers（配列・最大 3）
  v_oe       jsonb;     -- ★1 0180: okuri_flat_tiers の要素
  v_ocodes   text[] := '{}';   -- ★1 0180: code の重複検査
  v_kis      numeric;   -- ★27 v2 R-7: kiosk_idle_sec（60〜900・既定 180）
  v_kpi      numeric;   -- ★0192 M-49: kiosk_person_idle_minutes（1〜120・既定 10＝キオスクの本人でログインの無操作で戻す分）
  v_pmd      text;      -- ★0197: punch_mode（'punch'＝既定／'store'＝打刻しない・店が勤怠を付ける）
  v_rwb      numeric;   -- ★0197: register_window_before_min（0〜240・既定 30）
  v_rwa      numeric;   -- ★0197: register_window_after_min（0〜240・既定 60）
  v_kbr      jsonb;     -- ★0191: kind_back_rate {hon, jonai, free}（整数 0〜100）
  v_wdc      text;      -- ★0191: withholding_default_cast（hostess／none）
  v_wds      text;      -- ★0191: withholding_default_staff（none／other_204）
  v_cfd      numeric;   -- ★0191: cash_float_default（整数 0〜9,999,999）
  v_scd      numeric;   -- ★0191: settlement_close_day（15／20／25／31＝末日）
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if public.auth_role() <> 'owner' then raise exception 'forbidden'; end if;   -- 店ポリシー＝owner 限定（cast_register と同格）
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'bad patch'; end if;
  if p_patch = '{}'::jsonb then raise exception 'bad patch'; end if;

  select id, org_id, name, short, ext_shimei_enabled, dohan_auto_hon, settings_json,   -- ★2 0164: 列を 7 つ続ける
         invoice_registered_on, pay_day, tax_inclusive_display, use_vip, use_counter, payment_methods, punch_methods,   -- ★2 0164: before の現値（0175 ★8: 末尾 ','）
         punch_enforce, punch_restrict_mode, punch_lat, punch_lng, punch_radius_m, punch_require_shift, punch_round_unit, punch_round_mode,   -- ★8 0175（398）: 列側 8 の現値（v2: 末尾 ','）
         service_rate_by_seat   -- ★11 0175 v2（CN-R ②）
    into v_store from public.stores where id = p_store_id;
  if v_store.org_id is null or v_store.org_id <> v_org then raise exception 'forbidden'; end if;

  -- 白名単外のキーは黙って無視せず拒否
  for v_k in select jsonb_object_keys(p_patch) loop
    if not (v_k = any(v_keys)) then raise exception 'bad key'; end if;
  end loop;

  v_settings := coalesce(v_store.settings_json, '{}'::jsonb);

  -- ── 列側 ────────────────────────────────────────────────
  if p_patch ? 'name' then
    if jsonb_typeof(p_patch->'name') <> 'string' then raise exception 'bad type'; end if;
    v_name := trim(p_patch->>'name');
    if length(v_name) < 1 or length(v_name) > 50 then raise exception 'bad name'; end if;
    v_before := v_before || jsonb_build_object('name', v_store.name);
    v_after  := v_after  || jsonb_build_object('name', v_name);
  end if;

  if p_patch ? 'short' then
    if jsonb_typeof(p_patch->'short') <> 'string' then raise exception 'bad type'; end if;
    v_short := trim(p_patch->>'short');
    if length(v_short) > 20 then raise exception 'bad short'; end if;
    if v_short = '' then v_short := null; end if;   -- 空欄は null（列は null 可）
    v_before := v_before || jsonb_build_object('short', v_store.short);
    v_after  := v_after  || jsonb_build_object('short', v_short);
  end if;

  if p_patch ? 'ext_shimei_enabled' then
    if jsonb_typeof(p_patch->'ext_shimei_enabled') <> 'boolean' then raise exception 'bad type'; end if;
    v_ext := (p_patch->>'ext_shimei_enabled')::boolean;
    v_before := v_before || jsonb_build_object('ext_shimei_enabled', v_store.ext_shimei_enabled);
    v_after  := v_after  || jsonb_build_object('ext_shimei_enabled', v_ext);
  end if;

  if p_patch ? 'dohan_auto_hon' then
    if jsonb_typeof(p_patch->'dohan_auto_hon') <> 'boolean' then raise exception 'bad type'; end if;
    v_dohan := (p_patch->>'dohan_auto_hon')::boolean;
    v_before := v_before || jsonb_build_object('dohan_auto_hon', v_store.dohan_auto_hon);
    v_after  := v_after  || jsonb_build_object('dohan_auto_hon', v_dohan);
  end if;

  -- ── settings_json 側 ───────────────────────────────────
  if p_patch ? 'store_code' then
    if jsonb_typeof(p_patch->'store_code') <> 'string' then raise exception 'bad type'; end if;
    v_code := trim(p_patch->>'store_code');
    if length(v_code) > 20 then raise exception 'bad store_code'; end if;
    v_before   := v_before || jsonb_build_object('store_code', coalesce(v_settings->>'store_code', ''));
    v_after    := v_after  || jsonb_build_object('store_code', v_code);
    v_settings := jsonb_set(v_settings, '{store_code}', to_jsonb(v_code), true);
  end if;

  if p_patch ? 'display_name' then
    if jsonb_typeof(p_patch->'display_name') <> 'string' then raise exception 'bad type'; end if;
    v_disp := trim(p_patch->>'display_name');
    if length(v_disp) > 50 then raise exception 'bad display_name'; end if;
    v_before   := v_before || jsonb_build_object('display_name', coalesce(v_settings->>'display_name', ''));
    v_after    := v_after  || jsonb_build_object('display_name', v_disp);
    v_settings := jsonb_set(v_settings, '{display_name}', to_jsonb(v_disp), true);
  end if;

  if p_patch ? 'show_open_status' then
    if jsonb_typeof(p_patch->'show_open_status') <> 'boolean' then raise exception 'bad type'; end if;
    v_open := (p_patch->>'show_open_status')::boolean;
    v_before   := v_before || jsonb_build_object('show_open_status',
                    coalesce(v_settings->>'show_open_status', '') = 'true');
    v_after    := v_after  || jsonb_build_object('show_open_status', v_open);
    v_settings := jsonb_set(v_settings, '{show_open_status}', to_jsonb(v_open), true);
  end if;

  if p_patch ? 'shift_cast_confirm' then
    if jsonb_typeof(p_patch->'shift_cast_confirm') <> 'boolean' then raise exception 'bad type'; end if;
    v_confirm := (p_patch->>'shift_cast_confirm')::boolean;
    v_before   := v_before || jsonb_build_object('shift_cast_confirm',
                    coalesce(v_settings->>'shift_cast_confirm', '') = 'true');
    v_after    := v_after  || jsonb_build_object('shift_cast_confirm', v_confirm);
    v_settings := jsonb_set(v_settings, '{shift_cast_confirm}', to_jsonb(v_confirm), true);
  end if;

  -- ── ★2〜★4 0147 追加キー（裁定269-1／270-3）: enum text 2・boolean 10 ────────
  if p_patch ? 'biz_type' then                                                                             -- ★2 0147
    if jsonb_typeof(p_patch->'biz_type') <> 'string' then raise exception 'bad type'; end if;              -- ★2（text 4 キーの行型を写経）
    v_biz := p_patch->>'biz_type';                                                                         -- ★2
    if v_biz is null or v_biz not in ('cabaret','girlsbar','snack','lounge','bar','host') then raise exception 'bad biz_type'; end if;   -- ★0201o（相談役 D）: host（ホストクラブ）を足す  -- ★2（mig0042:92 set_store_norm_config の not in (...) を写経）
    v_before   := v_before || jsonb_build_object('biz_type', coalesce(v_settings->>'biz_type', ''));       -- ★2
    v_after    := v_after  || jsonb_build_object('biz_type', v_biz);                                       -- ★2
    v_settings := jsonb_set(v_settings, '{biz_type}', to_jsonb(v_biz), true);                              -- ★2
  end if;                                                                                                  -- ★2

  if p_patch ? 'billing_mode' then                                                                         -- ★3 0147
    if jsonb_typeof(p_patch->'billing_mode') <> 'string' then raise exception 'bad type'; end if;          -- ★3（text 4 キーの行型を写経）
    v_bill := p_patch->>'billing_mode';                                                                    -- ★3
    if v_bill is null or v_bill not in ('table','individual','mixed') then raise exception 'bad billing_mode'; end if;  -- ★3（mig0042:92 写経・'bad billing_mode'）
    v_before   := v_before || jsonb_build_object('billing_mode', coalesce(v_settings->>'billing_mode', '')); -- ★3
    v_after    := v_after  || jsonb_build_object('billing_mode', v_bill);                                  -- ★3
    v_settings := jsonb_set(v_settings, '{billing_mode}', to_jsonb(v_bill), true);                         -- ★3
  end if;                                                                                                  -- ★3

  if p_patch ? 'setup_done' then                                                                               -- ★4 0147: setup_done（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'setup_done') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_setup_done := (p_patch->>'setup_done')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('setup_done',                                                  -- ★4
                    coalesce(v_settings->>'setup_done', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('setup_done', v_setup_done);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{setup_done}', to_jsonb(v_setup_done), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_hourly' then                                                                               -- ★4 0147: sys_hourly（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_hourly') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_hourly := (p_patch->>'sys_hourly')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_hourly',                                                  -- ★4
                    coalesce(v_settings->>'sys_hourly', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_hourly', v_s_hourly);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_hourly}', to_jsonb(v_s_hourly), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_backs' then                                                                               -- ★4 0147: sys_backs（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_backs') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_backs := (p_patch->>'sys_backs')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_backs',                                                  -- ★4
                    coalesce(v_settings->>'sys_backs', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_backs', v_s_backs);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_backs}', to_jsonb(v_s_backs), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_sales_rate' then                                                                               -- ★4 0147: sys_sales_rate（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_sales_rate') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_sales_rate := (p_patch->>'sys_sales_rate')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_sales_rate',                                                  -- ★4
                    coalesce(v_settings->>'sys_sales_rate', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_sales_rate', v_s_sales_rate);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_sales_rate}', to_jsonb(v_s_sales_rate), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_points' then                                                                               -- ★4 0147: sys_points（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_points') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_points := (p_patch->>'sys_points')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_points',                                                  -- ★4
                    coalesce(v_settings->>'sys_points', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_points', v_s_points);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_points}', to_jsonb(v_s_points), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_sales_slide' then                                                                               -- ★4 0147: sys_sales_slide（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_sales_slide') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_sales_slide := (p_patch->>'sys_sales_slide')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_sales_slide',                                                  -- ★4
                    coalesce(v_settings->>'sys_sales_slide', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_sales_slide', v_s_sales_slide);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_sales_slide}', to_jsonb(v_s_sales_slide), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_point_slide' then                                                                               -- ★4 0147: sys_point_slide（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_point_slide') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_point_slide := (p_patch->>'sys_point_slide')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_point_slide',                                                  -- ★4
                    coalesce(v_settings->>'sys_point_slide', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_point_slide', v_s_point_slide);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_point_slide}', to_jsonb(v_s_point_slide), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sales_basis' then                                                                   -- ★0201q（相談役 ②）: 歩合・スライドの売上の基準（保存だけ＝計算はコードが読み始めるまで請求額のまま）
    if jsonb_typeof(p_patch->'sales_basis') not in ('string','null') then raise exception 'bad type'; end if;
    v_sales_basis := p_patch->>'sales_basis';
    if v_sales_basis is not null and v_sales_basis not in ('due','subtotal') then raise exception 'bad sales_basis'; end if;
    v_before   := v_before || jsonb_build_object('sales_basis', v_settings->'sales_basis');
    v_after    := v_after  || jsonb_build_object('sales_basis', v_sales_basis);
    v_settings := case when v_sales_basis is null then v_settings - 'sales_basis' else jsonb_set(v_settings, '{sales_basis}', to_jsonb(v_sales_basis), true) end;
  end if;

  if p_patch ? 'sales_back_default_off' then                                                        -- ★0201q（相談役 ②）: 既定の売上歩合（3〜10%）だけを止める（各種バックの OFF とは別・保存だけ）
    if jsonb_typeof(p_patch->'sales_back_default_off') <> 'boolean' then raise exception 'bad type'; end if;
    v_sb_off := (p_patch->>'sales_back_default_off')::boolean;
    v_before   := v_before || jsonb_build_object('sales_back_default_off', coalesce(v_settings->>'sales_back_default_off', '') = 'true');
    v_after    := v_after  || jsonb_build_object('sales_back_default_off', v_sb_off);
    v_settings := jsonb_set(v_settings, '{sales_back_default_off}', to_jsonb(v_sb_off), true);
  end if;
  if p_patch ? 'reward_axis' then                                                                   -- ★0201o（相談役 Y3a）: 店の報酬の軸（売上／ポイント／報酬率）
    if jsonb_typeof(p_patch->'reward_axis') not in ('string','null') then raise exception 'bad type'; end if;
    v_reward_axis := p_patch->>'reward_axis';
    if v_reward_axis is not null and v_reward_axis not in ('sales','pt','pay_rate') then raise exception 'bad reward_axis'; end if;
    v_before   := v_before || jsonb_build_object('reward_axis', v_settings->'reward_axis');
    v_after    := v_after  || jsonb_build_object('reward_axis', v_reward_axis);
    v_settings := case when v_reward_axis is null then v_settings - 'reward_axis' else jsonb_set(v_settings, '{reward_axis}', to_jsonb(v_reward_axis), true) end;
  end if;


  if p_patch ? 'sys_norms' then                                                                               -- ★4 0147: sys_norms（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_norms') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_norms := (p_patch->>'sys_norms')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_norms',                                                  -- ★4
                    coalesce(v_settings->>'sys_norms', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_norms', v_s_norms);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_norms}', to_jsonb(v_s_norms), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_penalties' then                                                                               -- ★4 0147: sys_penalties（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_penalties') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_penalties := (p_patch->>'sys_penalties')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_penalties',                                                  -- ★4
                    coalesce(v_settings->>'sys_penalties', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_penalties', v_s_penalties);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_penalties}', to_jsonb(v_s_penalties), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_bonus' then                                                                               -- ★4 0147: sys_bonus（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_bonus') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_bonus := (p_patch->>'sys_bonus')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_bonus',                                                  -- ★4
                    coalesce(v_settings->>'sys_bonus', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_bonus', v_s_bonus);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_bonus}', to_jsonb(v_s_bonus), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'slide_apply' then                                                                          -- ★4 0151（裁定287-4）: biz_type ブロックと同型
    if jsonb_typeof(p_patch->'slide_apply') <> 'string' then raise exception 'bad type'; end if;           -- ★4
    v_slide := p_patch->>'slide_apply';                                                                    -- ★4
    if v_slide is null or v_slide not in ('next','current') then raise exception 'bad slide_apply'; end if; -- ★4（'bad biz_type' と同型）
    v_before   := v_before || jsonb_build_object('slide_apply', coalesce(v_settings->>'slide_apply', ''));  -- ★4
    v_after    := v_after  || jsonb_build_object('slide_apply', v_slide);                                  -- ★4
    v_settings := jsonb_set(v_settings, '{slide_apply}', to_jsonb(v_slide), true);                         -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'settlement_presets' then                                                                   -- ★7 0154（裁定294-7）: 配列・最大 10・要素 {code,name,amount,basis,target}
    v_presets := p_patch->'settlement_presets';                                                            -- ★7
    if jsonb_typeof(v_presets) <> 'array' or jsonb_array_length(v_presets) > 10 then raise exception 'bad type'; end if;   -- ★7
    for v_pe in select e from jsonb_array_elements(v_presets) e loop                                       -- ★7
      if jsonb_typeof(v_pe) <> 'object'                                                                    -- ★7
         or coalesce(jsonb_typeof(v_pe->'code'), '') <> 'string' or length(trim(v_pe->>'code')) = 0       -- ★7: 欠損（null）も拒否
         or coalesce(jsonb_typeof(v_pe->'name'), '') <> 'string'                                           -- ★7
         or coalesce(jsonb_typeof(v_pe->'amount'), '') <> 'number'                                         -- ★7
         or (v_pe->>'amount')::numeric < 0 or (v_pe->>'amount')::numeric <> trunc((v_pe->>'amount')::numeric)   -- ★7: 整数 ≥0
         or coalesce(jsonb_typeof(v_pe->'basis'), '') <> 'string'                                          -- ★7
         or coalesce(jsonb_typeof(v_pe->'target'), '') <> 'string'                                         -- ★7
         or (v_pe->>'target') not in ('late','absent','early','other') then                                -- ★7
        raise exception 'bad type';                                                                        -- ★7
      end if;                                                                                              -- ★7
    end loop;                                                                                              -- ★7
    v_before   := v_before || jsonb_build_object('settlement_presets', coalesce(v_settings->'settlement_presets', '[]'::jsonb));   -- ★7
    v_after    := v_after  || jsonb_build_object('settlement_presets', v_presets);                         -- ★7
    v_settings := jsonb_set(v_settings, '{settlement_presets}', v_presets, true);                          -- ★7
  end if;                                                                                                  -- ★7

  if p_patch ? 'duty_gate' then   -- ★0190（裁定436・相談役案）: 打刻ゲート＝既定 ON（キオスク端末が 0 台の店は client が注意を出す）
    if jsonb_typeof(p_patch->'duty_gate') <> 'boolean' then raise exception 'bad type'; end if;
    v_dg := (p_patch->>'duty_gate')::boolean;
    v_before   := v_before || jsonb_build_object('duty_gate', coalesce((v_settings->>'duty_gate')::boolean, true));
    v_after    := v_after  || jsonb_build_object('duty_gate', v_dg);
    v_settings := jsonb_set(v_settings, '{duty_gate}', to_jsonb(v_dg), true);
  end if;
  if p_patch ? 'first_visit_in_sales' then   -- ★0210（起票140・Agoora の決め）: 初回料金の税・サ込みの額をホストの報酬の売上に数える（既定 true）／数えない（false）
    if jsonb_typeof(p_patch->'first_visit_in_sales') <> 'boolean' then raise exception 'bad type'; end if;
    v_before   := v_before || jsonb_build_object('first_visit_in_sales', coalesce((v_settings->>'first_visit_in_sales')::boolean, true));
    v_after    := v_after  || jsonb_build_object('first_visit_in_sales', (p_patch->>'first_visit_in_sales')::boolean);
    v_settings := jsonb_set(v_settings, '{first_visit_in_sales}', p_patch->'first_visit_in_sales', true);
  end if;
  if p_patch ? 'pay_discount_base' then   -- ★0187（便 CASH・Agoora 確定 10/27）: 割引対象＝合計から（既定）／小計から（税理士 T15 の回答待ちの仮置き）
    if jsonb_typeof(p_patch->'pay_discount_base') <> 'string' then raise exception 'bad type'; end if;
    v_pdb := p_patch->>'pay_discount_base';
    if v_pdb is null or v_pdb not in ('total','subtotal') then raise exception 'bad pay_discount_base'; end if;
    v_before   := v_before || jsonb_build_object('pay_discount_base', coalesce(v_settings->>'pay_discount_base', 'total'));
    v_after    := v_after  || jsonb_build_object('pay_discount_base', v_pdb);
    v_settings := jsonb_set(v_settings, '{pay_discount_base}', to_jsonb(v_pdb), true);
  end if;

  if p_patch ? 'okuri_flat_tiers' then                                                                   -- ★1 0180（裁定414 追補）: 定額徴収の距離区分＝配列・最大 3・要素 {code,name,amount}（settlement_presets と同型）
    v_oft := p_patch->'okuri_flat_tiers';                                                                -- ★1
    if jsonb_typeof(v_oft) <> 'array' or jsonb_array_length(v_oft) > 3 then raise exception 'bad type'; end if;   -- ★1: 最大 3 段
    v_ocodes := '{}';                                                                                     -- ★1
    for v_oe in select e from jsonb_array_elements(v_oft) e loop                                          -- ★1
      if jsonb_typeof(v_oe) <> 'object'                                                                   -- ★1
         or coalesce(jsonb_typeof(v_oe->'code'), '') <> 'string' or length(trim(v_oe->>'code')) = 0 or length(v_oe->>'code') > 32   -- ★1
         or coalesce(jsonb_typeof(v_oe->'name'), '') <> 'string' or length(trim(v_oe->>'name')) = 0 or length(v_oe->>'name') > 40   -- ★1
         or coalesce(jsonb_typeof(v_oe->'amount'), '') <> 'number'                                        -- ★1
         or (v_oe->>'amount')::numeric < 0 or (v_oe->>'amount')::numeric <> trunc((v_oe->>'amount')::numeric) then   -- ★1: 整数 ≥0
        raise exception 'bad type';                                                                       -- ★1
      end if;                                                                                             -- ★1
      if (v_oe->>'code') = any (v_ocodes) then raise exception 'bad type'; end if;                        -- ★1: code 一意
      v_ocodes := v_ocodes || (v_oe->>'code');                                                            -- ★1
    end loop;                                                                                             -- ★1
    v_before   := v_before || jsonb_build_object('okuri_flat_tiers', coalesce(v_settings->'okuri_flat_tiers', '[]'::jsonb));   -- ★1
    v_after    := v_after  || jsonb_build_object('okuri_flat_tiers', v_oft);                              -- ★1
    v_settings := jsonb_set(v_settings, '{okuri_flat_tiers}', v_oft, true);                               -- ★1
  end if;                                                                                                 -- ★1

  if p_patch ? 'customer_purpose' then                                                                     -- ★5 0153（裁定305-11／293-4）: display_name ブロックと同型
    if jsonb_typeof(p_patch->'customer_purpose') <> 'string' then raise exception 'bad type'; end if;      -- ★5
    v_purpose := trim(p_patch->>'customer_purpose');                                                       -- ★5
    if length(v_purpose) > 200 then raise exception 'bad customer_purpose'; end if;                        -- ★5
    v_before   := v_before || jsonb_build_object('customer_purpose', coalesce(v_settings->>'customer_purpose', ''));   -- ★5
    v_after    := v_after  || jsonb_build_object('customer_purpose', v_purpose);                           -- ★5
    v_settings := jsonb_set(v_settings, '{customer_purpose}', to_jsonb(v_purpose), true);                  -- ★5
  end if;                                                                                                  -- ★5

  if p_patch ? 'customer_retention_years' then                                                             -- ★5 0153（裁定305-11）: 整数 1〜10（settlement_presets の数値検査の型）
    if jsonb_typeof(p_patch->'customer_retention_years') <> 'number' then raise exception 'bad type'; end if;   -- ★5
    v_years := (p_patch->>'customer_retention_years')::numeric;                                            -- ★5
    if v_years < 1 or v_years > 10 or v_years <> trunc(v_years) then raise exception 'bad customer_retention_years'; end if;   -- ★5
    v_before   := v_before || jsonb_build_object('customer_retention_years', coalesce((v_settings->>'customer_retention_years')::int, 5));   -- ★5: 既定 5
    v_after    := v_after  || jsonb_build_object('customer_retention_years', v_years::int);                -- ★5
    v_settings := jsonb_set(v_settings, '{customer_retention_years}', to_jsonb(v_years::int), true);       -- ★5
  end if;                                                                                                  -- ★5

  if p_patch ? 'ar_enabled' then                                                                               -- ★4 0155（裁定309-1）: ar_enabled（show_open_status の 4 行型を写経・owner 限定は関数冒頭で担保）
    if jsonb_typeof(p_patch->'ar_enabled') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_ar := (p_patch->>'ar_enabled')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('ar_enabled',                                                  -- ★4
                    coalesce(v_settings->>'ar_enabled', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('ar_enabled', v_ar);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{ar_enabled}', to_jsonb(v_ar), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'okuri_base_amount' then                                                                    -- ★4 0158（裁定317）: 整数 0〜99999（customer_retention_years の数値検査の型）
    if jsonb_typeof(p_patch->'okuri_base_amount') <> 'number' then raise exception 'bad type'; end if;       -- ★4 0158
    v_okb := (p_patch->>'okuri_base_amount')::numeric;                                                       -- ★4 0158
    if v_okb < 0 or v_okb > 99999 or v_okb <> trunc(v_okb) then raise exception 'bad okuri_base_amount'; end if;   -- ★4 0158
    v_before   := v_before || jsonb_build_object('okuri_base_amount', coalesce(nullif(trim(v_settings->>'okuri_base_amount'), '')::int, 0));   -- ★4 0158: 既定 0（未設定）
    v_after    := v_after  || jsonb_build_object('okuri_base_amount', v_okb::int);                           -- ★4 0158
    v_settings := jsonb_set(v_settings, '{okuri_base_amount}', to_jsonb(v_okb::int), true);                  -- ★4 0158
  end if;                                                                                                  -- ★4 0158

  -- ── ★2 0164: 列側 7 キー（裁定331 C 5 項目＋334 フロア機能） ──────────
  if p_patch ? 'invoice_registered_on' then                                                                -- ★2 0164
    if jsonb_typeof(p_patch->'invoice_registered_on') = 'null' then v_inv_on := null;                       -- ★2 0164: null＝未登録／不明
    elsif jsonb_typeof(p_patch->'invoice_registered_on') <> 'string' or (p_patch->>'invoice_registered_on') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'bad type';   -- ★2 0164
    else v_inv_on := (p_patch->>'invoice_registered_on')::date; end if;                                      -- ★2 0164
    v_before := v_before || jsonb_build_object('invoice_registered_on', v_store.invoice_registered_on);      -- ★2 0164
    v_after  := v_after  || jsonb_build_object('invoice_registered_on', v_inv_on);                           -- ★2 0164
  end if;                                                                                                  -- ★2 0164
  if p_patch ? 'pay_day' then                                                                              -- ★2 0164
    if jsonb_typeof(p_patch->'pay_day') <> 'number' then raise exception 'bad type'; end if;                 -- ★2 0164
    v_pay_day := (p_patch->>'pay_day')::numeric;                                                             -- ★2 0164
    if v_pay_day < 1 or v_pay_day > 31 or v_pay_day <> trunc(v_pay_day) then raise exception 'bad pay_day'; end if;   -- ★2 0164
    v_before := v_before || jsonb_build_object('pay_day', v_store.pay_day);                                  -- ★2 0164
    v_after  := v_after  || jsonb_build_object('pay_day', v_pay_day::int);                                   -- ★2 0164
  end if;                                                                                                  -- ★2 0164
  if p_patch ? 'tax_inclusive_display' then                                                                -- ★2 0164
    if jsonb_typeof(p_patch->'tax_inclusive_display') <> 'boolean' then raise exception 'bad type'; end if;  -- ★2 0164
    v_tax_inc := (p_patch->>'tax_inclusive_display')::boolean;                                               -- ★2 0164
    v_before := v_before || jsonb_build_object('tax_inclusive_display', v_store.tax_inclusive_display);      -- ★2 0164
    v_after  := v_after  || jsonb_build_object('tax_inclusive_display', v_tax_inc);                          -- ★2 0164
  end if;                                                                                                  -- ★2 0164
  if p_patch ? 'use_vip' then                                                                              -- ★2 0164
    if jsonb_typeof(p_patch->'use_vip') <> 'boolean' then raise exception 'bad type'; end if;                -- ★2 0164
    v_use_vip := (p_patch->>'use_vip')::boolean;                                                             -- ★2 0164
    v_before := v_before || jsonb_build_object('use_vip', v_store.use_vip);                                  -- ★2 0164
    v_after  := v_after  || jsonb_build_object('use_vip', v_use_vip);                                        -- ★2 0164
  end if;                                                                                                  -- ★2 0164
  if p_patch ? 'use_counter' then                                                                          -- ★2 0164
    if jsonb_typeof(p_patch->'use_counter') <> 'boolean' then raise exception 'bad type'; end if;            -- ★2 0164
    v_use_ctr := (p_patch->>'use_counter')::boolean;                                                         -- ★2 0164
    v_before := v_before || jsonb_build_object('use_counter', v_store.use_counter);                          -- ★2 0164
    v_after  := v_after  || jsonb_build_object('use_counter', v_use_ctr);                                    -- ★2 0164
  end if;                                                                                                  -- ★2 0164
  if p_patch ? 'payment_methods' then                                                                      -- ★2 0164
    v_paym := p_patch->'payment_methods';                                                                    -- ★2 0164
    if jsonb_typeof(v_paym) <> 'object' then raise exception 'bad type'; end if;                             -- ★2 0164
    for v_jk in select jsonb_object_keys(v_paym) loop                                                        -- ★2 0164
      if v_jk not in ('cash','card','emoney','qr') or jsonb_typeof(v_paym->v_jk) <> 'boolean' then raise exception 'bad payment_methods'; end if;   -- ★2 0164
    end loop;                                                                                                -- ★2 0164
    if coalesce((v_paym->>'cash')::boolean, true) <> true then raise exception 'bad payment_methods'; end if;   -- ★2 0164: 現金は常に使う
    v_paym := v_store.payment_methods || v_paym;                                                             -- ★2 0164: 無いキーは現値のまま
    v_before := v_before || jsonb_build_object('payment_methods', v_store.payment_methods);                  -- ★2 0164
    v_after  := v_after  || jsonb_build_object('payment_methods', v_paym);                                   -- ★2 0164
  end if;                                                                                                  -- ★2 0164
  if p_patch ? 'punch_methods' then                                                                        -- ★2 0164
    v_punch := p_patch->'punch_methods';                                                                     -- ★2 0164
    if jsonb_typeof(v_punch) <> 'object' then raise exception 'bad type'; end if;                            -- ★2 0164
    for v_jk in select jsonb_object_keys(v_punch) loop                                                       -- ★2 0164
      if v_jk not in ('self','proxy','kiosk','cast_kiosk') or jsonb_typeof(v_punch->v_jk) <> 'boolean' then raise exception 'bad punch_methods'; end if;   -- ★2 0164 ★0233: cast_kiosk を足す
    end loop;                                                                                                -- ★2 0164
    v_punch := v_store.punch_methods || v_punch;                                                             -- ★2 0164: 無いキーは現値のまま
    -- ★0233（裁定511-10・食い違い #174）: punch_methods に cast_kiosk（店の端末でキャストが打刻するか・無いキーは true）を足す。
    --   kiosk＝店の端末の打刻（スタッフ・店長も）・cast_kiosk＝そのうちキャストの分。「キャストの打刻：使わない」は self と cast_kiosk を OFF にし、kiosk は残す（スタッフの端末の打刻は別に残る）。
    --   「1 つ以上 true」の検査は今のまま（self／proxy／kiosk）。打刻の関数（kiosk_punch・staff_punch・punch_self）は punch_methods.kiosk を見ない（前のまま＝出し分けは画面）。
    if not (coalesce((v_punch->>'self')::boolean, false) or coalesce((v_punch->>'proxy')::boolean, false) or coalesce((v_punch->>'kiosk')::boolean, false)) then raise exception 'bad punch_methods'; end if;   -- ★2 0164: 1 つ以上
    v_before := v_before || jsonb_build_object('punch_methods', v_store.punch_methods);                      -- ★2 0164
    v_after  := v_after  || jsonb_build_object('punch_methods', v_punch);                                    -- ★2 0164
  end if;                                                                                                  -- ★2 0164

  -- ★3 0172（裁定349）: 精算方式＝monthly／half／weekly／daily（源泉の暦日数＝lib/nox/pay.ts periodDays が読む・既定 monthly＝欠損時）
  if p_patch ? 'settlement_cycle' then                                                                     -- ★3 0172
    if jsonb_typeof(p_patch->'settlement_cycle') <> 'string' then raise exception 'bad type'; end if;      -- ★3 0172
    v_cycle := p_patch->>'settlement_cycle';                                                               -- ★3 0172
    if v_cycle is null or v_cycle not in ('monthly','half','weekly','daily') then raise exception 'bad settlement_cycle'; end if;   -- ★3 0172
    v_before   := v_before || jsonb_build_object('settlement_cycle', coalesce(v_settings->>'settlement_cycle', ''));   -- ★3 0172
    v_after    := v_after  || jsonb_build_object('settlement_cycle', v_cycle);                             -- ★3 0172
    v_settings := jsonb_set(v_settings, '{settlement_cycle}', to_jsonb(v_cycle), true);                    -- ★3 0172
  end if;                                                                                                  -- ★3 0172
  -- ★3 0172（裁定349）: 途中払い＝none／advance（advance＝前払・仮払の口を出す・既定 none）
  if p_patch ? 'mid_pay' then                                                                              -- ★3 0172
    if jsonb_typeof(p_patch->'mid_pay') <> 'string' then raise exception 'bad type'; end if;               -- ★3 0172
    v_midpay := p_patch->>'mid_pay';                                                                       -- ★3 0172
    if v_midpay is null or v_midpay not in ('none','advance') then raise exception 'bad mid_pay'; end if;  -- ★3 0172
    v_before   := v_before || jsonb_build_object('mid_pay', coalesce(v_settings->>'mid_pay', ''));         -- ★3 0172
    v_after    := v_after  || jsonb_build_object('mid_pay', v_midpay);                                     -- ★3 0172
    v_settings := jsonb_set(v_settings, '{mid_pay}', to_jsonb(v_midpay), true);                            -- ★3 0172
  end if;                                                                                                  -- ★3 0172
  -- ★560（裁定560・Agoora 2026-11-29）: 支払いの回数＝once（月 1 回・鍵が無い店もこれ）／twice（月 2 回＝1〜15 日の分を月の途中に支払う）。
  --   締め（確定）は月 1 回のまま＝給与の計算・源泉・確定はこの鍵を読まない。読むのは画面と first_half_pay_issue_bulk（twice の店だけ発行できる）。「途中払い」（mid_pay）とは別の軸
  if p_patch ? 'pay_split' then                                                                            -- ★560
    if jsonb_typeof(p_patch->'pay_split') <> 'string' then raise exception 'bad type'; end if;             -- ★560
    v_psplit := p_patch->>'pay_split';                                                                     -- ★560
    if v_psplit is null or v_psplit not in ('once','twice') then raise exception 'bad pay_split'; end if;  -- ★560
    v_before   := v_before || jsonb_build_object('pay_split', coalesce(v_settings->>'pay_split', ''));     -- ★560
    v_after    := v_after  || jsonb_build_object('pay_split', v_psplit);                                   -- ★560
    v_settings := jsonb_set(v_settings, '{pay_split}', to_jsonb(v_psplit), true);                          -- ★560
  end if;                                                                                                  -- ★560
  -- ★560: 前半分の支払日＝当月の 16〜31 日（31＝月末）の整数。表示と案内だけに使う（計算に使わない＝pay_day と同じ扱い）。null＝鍵を消す（案内を出さない）
  if p_patch ? 'first_half_pay_day' then                                                                   -- ★560
    if jsonb_typeof(p_patch->'first_half_pay_day') = 'null' then                                           -- ★560
      v_fhday := null;                                                                                     -- ★560
    else                                                                                                   -- ★560
      if jsonb_typeof(p_patch->'first_half_pay_day') <> 'number' then raise exception 'bad type'; end if;  -- ★560
      v_fhday := (p_patch->>'first_half_pay_day')::numeric;                                                -- ★560
      if v_fhday <> floor(v_fhday) or v_fhday < 16 or v_fhday > 31 then raise exception 'bad first_half_pay_day'; end if;   -- ★560
    end if;                                                                                                -- ★560
    v_before   := v_before || jsonb_build_object('first_half_pay_day', v_settings->'first_half_pay_day');  -- ★560
    v_after    := v_after  || jsonb_build_object('first_half_pay_day', v_fhday::int);                      -- ★560
    v_settings := case when v_fhday is null then v_settings - 'first_half_pay_day'                         -- ★560
                       else jsonb_set(v_settings, '{first_half_pay_day}', to_jsonb(v_fhday::int), true) end;   -- ★560
  end if;                                                                                                  -- ★560
  -- ★3 0172（裁定380）: 送り返しの自動確定時間＝整数 0〜168（0＝自動確定しない・既定 0＝欠損時）。実行器（cron／RPC）は別起票＝ここは設定の器だけ
  if p_patch ? 'shift_auto_confirm_hours' then                                                             -- ★3 0172
    if jsonb_typeof(p_patch->'shift_auto_confirm_hours') <> 'number' then raise exception 'bad type'; end if;   -- ★3 0172
    v_autoh := (p_patch->>'shift_auto_confirm_hours')::numeric;                                            -- ★3 0172
    if v_autoh <> floor(v_autoh) or v_autoh < 0 or v_autoh > 168 then raise exception 'bad shift_auto_confirm_hours'; end if;   -- ★3 0172
    v_before   := v_before || jsonb_build_object('shift_auto_confirm_hours', coalesce((v_settings->>'shift_auto_confirm_hours')::numeric, 0));   -- ★3 0172
    v_after    := v_after  || jsonb_build_object('shift_auto_confirm_hours', v_autoh::int);                -- ★3 0172
    v_settings := jsonb_set(v_settings, '{shift_auto_confirm_hours}', to_jsonb(v_autoh::int), true);       -- ★3 0172
  end if;                                                                                                  -- ★3 0172

  -- ★2 0173（裁定386）: 途中合流＝join_set（セット終了後の＋は合流セット行・既定）／extend_only（延長のみ）
  if p_patch ? 'join_mode' then                                                                            -- ★2 0173
    if jsonb_typeof(p_patch->'join_mode') <> 'string' then raise exception 'bad type'; end if;             -- ★2 0173
    v_join := p_patch->>'join_mode';                                                                       -- ★2 0173
    if v_join is null or v_join not in ('join_set','extend_only') then raise exception 'bad join_mode'; end if;   -- ★2 0173
    v_before   := v_before || jsonb_build_object('join_mode', coalesce(v_settings->>'join_mode', ''));     -- ★2 0173
    v_after    := v_after  || jsonb_build_object('join_mode', v_join);                                     -- ★2 0173
    v_settings := jsonb_set(v_settings, '{join_mode}', to_jsonb(v_join), true);                            -- ★2 0173
  end if;                                                                                                  -- ★2 0173
  -- ★3 0173（裁定389）: キャストのレジ端末＝store_device（店端末のみ＝kiosk_devices purpose 'register' の登録を流用・既定）／own_phone（自分のスマホからも）。cast_register_enabled（set_store_cast_register）が ON のときだけ効く
  if p_patch ? 'cast_register_device' then                                                                 -- ★3 0173
    if jsonb_typeof(p_patch->'cast_register_device') <> 'string' then raise exception 'bad type'; end if;  -- ★3 0173
    v_crdev := p_patch->>'cast_register_device';                                                           -- ★3 0173
    if v_crdev is null or v_crdev not in ('store_device','own_phone') then raise exception 'bad cast_register_device'; end if;   -- ★3 0173
    v_before   := v_before || jsonb_build_object('cast_register_device', coalesce(v_settings->>'cast_register_device', ''));   -- ★3 0173
    v_after    := v_after  || jsonb_build_object('cast_register_device', v_crdev);                         -- ★3 0173
    v_settings := jsonb_set(v_settings, '{cast_register_device}', to_jsonb(v_crdev), true);                -- ★3 0173
  end if;                                                                                                  -- ★3 0173
  -- ★6 0173（裁定393）: 支払方法別の手数料率＝object {card, emoney, other}（整数 0〜100・cash／ar は持たない・欠損キー＝0＝手数料なし。UI の新規店の初期値がカード 10）
  if p_patch ? 'pay_fee_rates' then                                                                        -- ★6 0173
    if jsonb_typeof(p_patch->'pay_fee_rates') <> 'object' then raise exception 'bad type'; end if;         -- ★6 0173
    v_pfr := p_patch->'pay_fee_rates';                                                                     -- ★6 0173
    for v_pfk in select jsonb_object_keys(v_pfr) loop                                                      -- ★6 0173
      if v_pfk not in ('card','emoney','other') then raise exception 'bad pay_fee_rates'; end if;          -- ★6 0173
      if jsonb_typeof(v_pfr->v_pfk) <> 'number' then raise exception 'bad pay_fee_rates'; end if;          -- ★6 0173
      v_pfv := (v_pfr->>v_pfk)::numeric;                                                                   -- ★6 0173
      if v_pfv <> floor(v_pfv) or v_pfv < 0 or v_pfv > 100 then raise exception 'bad pay_fee_rates'; end if;   -- ★6 0173
    end loop;                                                                                              -- ★6 0173
    v_before   := v_before || jsonb_build_object('pay_fee_rates', coalesce(v_settings->'pay_fee_rates', '{}'::jsonb));   -- ★6 0173
    v_after    := v_after  || jsonb_build_object('pay_fee_rates', v_pfr);                                  -- ★6 0173
    v_settings := jsonb_set(v_settings, '{pay_fee_rates}', v_pfr, true);                                   -- ★6 0173
  end if;                                                                                                  -- ★6 0173
  -- ★7 0173（裁定396）: 体入の保証日数＝整数 1〜90（既定 3＝欠損時・「体入を追加」の期限付き保証の日数）
  if p_patch ? 'trial_guarantee_days' then                                                                 -- ★7 0173
    if jsonb_typeof(p_patch->'trial_guarantee_days') <> 'number' then raise exception 'bad type'; end if;  -- ★7 0173
    v_tgd := (p_patch->>'trial_guarantee_days')::numeric;                                                  -- ★7 0173
    if v_tgd <> floor(v_tgd) or v_tgd < 1 or v_tgd > 90 then raise exception 'bad trial_guarantee_days'; end if;   -- ★7 0173
    v_before   := v_before || jsonb_build_object('trial_guarantee_days', coalesce((v_settings->>'trial_guarantee_days')::numeric, 3));   -- ★7 0173
    v_after    := v_after  || jsonb_build_object('trial_guarantee_days', v_tgd::int);                      -- ★7 0173
    v_settings := jsonb_set(v_settings, '{trial_guarantee_days}', to_jsonb(v_tgd::int), true);             -- ★7 0173
  end if;                                                                                                  -- ★7 0173
  -- ★7 0173（裁定396）: 本採用（体入→在籍）時の既定プラン＝自店の有効な comp_plans.id（null＝未設定＝UI は切替しない）
  if p_patch ? 'default_plan_id' then                                                                      -- ★7 0173
    if jsonb_typeof(p_patch->'default_plan_id') = 'null' then                                              -- ★7 0173
      v_dpid := null;                                                                                      -- ★7 0173
    else                                                                                                   -- ★7 0173
      if jsonb_typeof(p_patch->'default_plan_id') <> 'string' then raise exception 'bad type'; end if;     -- ★7 0173
      begin v_dpid := (p_patch->>'default_plan_id')::uuid; exception when others then raise exception 'bad default_plan_id'; end;   -- ★7 0173
      if not exists (select 1 from public.comp_plans c where c.id = v_dpid and c.store_id = p_store_id and c.org_id = v_org and c.is_active) then   -- ★7 0173
        raise exception 'bad default_plan_id';                                                             -- ★7 0173
      end if;                                                                                              -- ★7 0173
    end if;                                                                                                -- ★7 0173
    v_before   := v_before || jsonb_build_object('default_plan_id', v_settings->'default_plan_id');        -- ★7 0173
    v_after    := v_after  || jsonb_build_object('default_plan_id', v_dpid);                               -- ★7 0173
    v_settings := jsonb_set(v_settings, '{default_plan_id}', coalesce(to_jsonb(v_dpid), 'null'::jsonb), true);   -- ★7 0173
  end if;                                                                                                  -- ★7 0173

  -- ★3 0175（X13-I ②・便 SH-UI-a A-1）: 就業規則に減給の定めがある（雇用のノルマ未達の懲戒減給の提案を出す）＝boolean・既定 false＝欠損時
  if p_patch ? 'sys_wage_cut_rule' then
    if jsonb_typeof(p_patch->'sys_wage_cut_rule') <> 'boolean' then raise exception 'bad type'; end if;
    v_wcr := (p_patch->>'sys_wage_cut_rule')::boolean;
    v_before   := v_before || jsonb_build_object('sys_wage_cut_rule', coalesce((v_settings->>'sys_wage_cut_rule')::boolean, false));
    v_after    := v_after  || jsonb_build_object('sys_wage_cut_rule', v_wcr);
    v_settings := jsonb_set(v_settings, '{sys_wage_cut_rule}', to_jsonb(v_wcr), true);
  end if;
  -- ★3 0175（裁定404）: 達成ボーナス多段の計算＝max（到達した最上段のみ・既定＝欠損時）／sum（到達した全段の合計）
  if p_patch ? 'bonus_tier_mode' then
    if jsonb_typeof(p_patch->'bonus_tier_mode') <> 'string' then raise exception 'bad type'; end if;
    v_btm := p_patch->>'bonus_tier_mode';
    if v_btm is null or v_btm not in ('max','sum') then raise exception 'bad bonus_tier_mode'; end if;
    v_before   := v_before || jsonb_build_object('bonus_tier_mode', coalesce(v_settings->>'bonus_tier_mode', 'max'));
    v_after    := v_after  || jsonb_build_object('bonus_tier_mode', v_btm);
    v_settings := jsonb_set(v_settings, '{bonus_tier_mode}', to_jsonb(v_btm), true);
  end if;
  -- ★3 0175（裁定409）: 複数指名の卓の売上の分け方＝prorate（伝票ごとの分配率・既定＝欠損時）／equal（指名した全員で等分＝cast_sales_aggregate が ratio_weight>0 を 1 と読む）
  if p_patch ? 'sales_split' then
    if jsonb_typeof(p_patch->'sales_split') <> 'string' then raise exception 'bad type'; end if;
    v_split := p_patch->>'sales_split';
    if v_split is null or v_split not in ('prorate','equal') then raise exception 'bad sales_split'; end if;
    v_before   := v_before || jsonb_build_object('sales_split', coalesce(v_settings->>'sales_split', 'prorate'));
    v_after    := v_after  || jsonb_build_object('sales_split', v_split);
    v_settings := jsonb_set(v_settings, '{sales_split}', to_jsonb(v_split), true);
  end if;
  -- ★3 0175（裁定405）: 店の既定 pt 付与ルール（新規プランがコピーする）＝object（pt_rules_check と同じ形）
  if p_patch ? 'pt_rules_default' then
    if jsonb_typeof(p_patch->'pt_rules_default') <> 'object' then raise exception 'bad type'; end if;
    v_ptr := p_patch->'pt_rules_default';
    perform public.pt_rules_check(v_ptr);
    v_before   := v_before || jsonb_build_object('pt_rules_default', coalesce(v_settings->'pt_rules_default', '{}'::jsonb));
    v_after    := v_after  || jsonb_build_object('pt_rules_default', v_ptr);
    v_settings := jsonb_set(v_settings, '{pt_rules_default}', v_ptr, true);
  end if;

  -- ★8 0175（398 打刻設定＝BZ-R）: 列側 8 キー。判定は TS（route /api/punch/self）・DB は値の形だけ見る（BANZEN と同じ）
  if p_patch ? 'punch_enforce' then
    if jsonb_typeof(p_patch->'punch_enforce') <> 'boolean' then raise exception 'bad type'; end if;
    v_penf := (p_patch->>'punch_enforce')::boolean;
    v_before := v_before || jsonb_build_object('punch_enforce', v_store.punch_enforce);
    v_after  := v_after  || jsonb_build_object('punch_enforce', v_penf);
  end if;
  if p_patch ? 'punch_restrict_mode' then
    if jsonb_typeof(p_patch->'punch_restrict_mode') <> 'string' then raise exception 'bad type'; end if;
    v_pmode := p_patch->>'punch_restrict_mode';
    if v_pmode is null or v_pmode not in ('gps','ip','either','both','tablet') then raise exception 'bad punch_restrict_mode'; end if;
    v_before := v_before || jsonb_build_object('punch_restrict_mode', v_store.punch_restrict_mode);
    v_after  := v_after  || jsonb_build_object('punch_restrict_mode', v_pmode);
  end if;
  if p_patch ? 'punch_lat' then
    if jsonb_typeof(p_patch->'punch_lat') not in ('number','null') then raise exception 'bad type'; end if;
    v_plat := (p_patch->>'punch_lat')::double precision;
    if v_plat is not null and (v_plat < -90 or v_plat > 90) then raise exception 'bad punch_lat'; end if;
    v_before := v_before || jsonb_build_object('punch_lat', v_store.punch_lat);
    v_after  := v_after  || jsonb_build_object('punch_lat', v_plat);
  end if;
  if p_patch ? 'punch_lng' then
    if jsonb_typeof(p_patch->'punch_lng') not in ('number','null') then raise exception 'bad type'; end if;
    v_plng := (p_patch->>'punch_lng')::double precision;
    if v_plng is not null and (v_plng < -180 or v_plng > 180) then raise exception 'bad punch_lng'; end if;
    v_before := v_before || jsonb_build_object('punch_lng', v_store.punch_lng);
    v_after  := v_after  || jsonb_build_object('punch_lng', v_plng);
  end if;
  if p_patch ? 'punch_radius_m' then
    if jsonb_typeof(p_patch->'punch_radius_m') not in ('number','null') then raise exception 'bad type'; end if;
    v_prad := (p_patch->>'punch_radius_m')::numeric;
    if v_prad is not null and (v_prad <> floor(v_prad) or v_prad < 10 or v_prad > 100000) then raise exception 'bad punch_radius_m'; end if;
    v_before := v_before || jsonb_build_object('punch_radius_m', v_store.punch_radius_m);
    v_after  := v_after  || jsonb_build_object('punch_radius_m', v_prad::int);
  end if;
  if p_patch ? 'punch_require_shift' then
    if jsonb_typeof(p_patch->'punch_require_shift') <> 'string' then raise exception 'bad type'; end if;
    v_preq := p_patch->>'punch_require_shift';
    if v_preq is null or v_preq not in ('off','warn','block') then raise exception 'bad punch_require_shift'; end if;
    v_before := v_before || jsonb_build_object('punch_require_shift', v_store.punch_require_shift);
    v_after  := v_after  || jsonb_build_object('punch_require_shift', v_preq);
  end if;
  -- ★8 0175（398）: 勤務時間の丸め＝単位 1／5／10／15／30 と方向。単位を 1 より大きくする・方向を変える＝同意版（punch_round_consent_version）必須→punch_round_consents に 1 行（append-only）
  if p_patch ? 'punch_round_unit' or p_patch ? 'punch_round_mode' then
    v_prunit := coalesce((p_patch->>'punch_round_unit')::numeric, v_store.punch_round_unit);
    v_prmode := coalesce(p_patch->>'punch_round_mode', v_store.punch_round_mode);
    if p_patch ? 'punch_round_unit' and jsonb_typeof(p_patch->'punch_round_unit') <> 'number' then raise exception 'bad type'; end if;
    if p_patch ? 'punch_round_mode' and jsonb_typeof(p_patch->'punch_round_mode') <> 'string' then raise exception 'bad type'; end if;
    if v_prunit is null or v_prunit not in (1,5,10,15,30) then raise exception 'bad punch_round_unit'; end if;
    if v_prmode is null or v_prmode not in ('staff_favor','store_favor','nearest') then raise exception 'bad punch_round_mode'; end if;
    if v_prunit::int <> v_store.punch_round_unit or v_prmode <> v_store.punch_round_mode then
      v_pcv := nullif(trim(coalesce(p_patch->>'punch_round_consent_version', '')), '');
      if v_prunit > 1 and v_pcv is null then raise exception 'consent required'; end if;
      select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
      insert into public.punch_round_consents (org_id, store_id, changed_by, old_unit, old_mode, new_unit, new_mode, consent_version)
      values (v_org, p_store_id, v_actor, v_store.punch_round_unit, v_store.punch_round_mode, v_prunit::int, v_prmode, v_pcv);
      v_before := v_before || jsonb_build_object('punch_round_unit', v_store.punch_round_unit, 'punch_round_mode', v_store.punch_round_mode);
      v_after  := v_after  || jsonb_build_object('punch_round_unit', v_prunit::int, 'punch_round_mode', v_prmode, 'punch_round_consent_version', v_pcv);
    end if;
  end if;
  -- ★8 0175（398）: ハード×位置を使う方法は位置と半径が必須（BANZEN の保存検証を DB にも）。Wi-Fi の必須は UI（store_wifi_add は別 RPC）
  -- ★0201g（相談役 ■3d の訂正・2026-11-11／作り直し 2026-11-12 相談役）: ハードの保存の検査は patch が打刻のキー（punch_enforce・punch_restrict_mode・punch_lat・punch_lng・punch_radius_m）を含む保存だけ
  --   値＝patch にキーがあれば patch の値（明示の null も含む＝null で検査をすり抜けない）・無ければ店の今の値。restrict_mode が null は gps（punch_self_impl と同じ）
  --   方法ごとの必須＝ip：店の IP（punch_allow_ip）1 件以上／gps：位置（lat・lng）と半径／both：両方／either：IP 1 件以上か位置と半径（どちらも無ければ 'ip required'）／tablet：検査しない。ハードでなければ検査しない
  if p_patch ?| array['punch_enforce','punch_restrict_mode','punch_lat','punch_lng','punch_radius_m'] then
    v_chk_enf  := case when p_patch ? 'punch_enforce' then v_penf else v_store.punch_enforce end;
    v_chk_mode := coalesce(case when p_patch ? 'punch_restrict_mode' then v_pmode else v_store.punch_restrict_mode end, 'gps');
    v_chk_geo  := (case when p_patch ? 'punch_lat' then v_plat else v_store.punch_lat end) is not null
              and (case when p_patch ? 'punch_lng' then v_plng else v_store.punch_lng end) is not null
              and (case when p_patch ? 'punch_radius_m' then v_prad else v_store.punch_radius_m end) is not null;
    -- 店の IP は v_store に無い（読んだ列だけの record）＝行から読む（for update＝store_wifi_remove と同じ行の錠で順に並べる）
    select coalesce(cardinality(s2.punch_allow_ip), 0) > 0 into v_chk_ip from public.stores s2 where s2.id = p_store_id for update;
    if coalesce(v_chk_enf, false) then
      if v_chk_mode in ('ip','both') and not v_chk_ip then raise exception 'ip required'; end if;
      if v_chk_mode = 'either' and not v_chk_ip and not v_chk_geo then raise exception 'ip required'; end if;
      if v_chk_mode in ('gps','both') and not v_chk_geo then raise exception 'range required'; end if;
    end if;
  end if;

  -- ★11 0175 v2（CN-R ②）: 卓種別のサービス率＝object {"VIP":35}（席種 卓／カウンター／VIP・0〜100 の整数・無い席種は service_rate）＝列側。checks への凍結は開卓時に席種で選ぶ（check_open＝P175）
  if p_patch ? 'service_rate_by_seat' then
    if jsonb_typeof(p_patch->'service_rate_by_seat') <> 'object' then raise exception 'bad type'; end if;
    v_srs := p_patch->'service_rate_by_seat';
    for v_jk in select jsonb_object_keys(v_srs) loop
      if v_jk not in ('卓','カウンター','VIP') or jsonb_typeof(v_srs->v_jk) <> 'number' then raise exception 'bad service_rate_by_seat'; end if;
      if (v_srs->>v_jk)::numeric < 0 or (v_srs->>v_jk)::numeric > 100 or (v_srs->>v_jk)::numeric <> floor((v_srs->>v_jk)::numeric) then raise exception 'bad service_rate_by_seat'; end if;
    end loop;
    v_before := v_before || jsonb_build_object('service_rate_by_seat', v_store.service_rate_by_seat);
    v_after  := v_after  || jsonb_build_object('service_rate_by_seat', v_srs);
  end if;
  -- ★11 0175 v2（CN-R ③）: 支払方法による割引＝object {cash, card, emoney, other}（%・0〜100・小数 1 桁・393 の pay_fee_rates の裏返し＝別キー）。check_pay が cash 等で割引行（fee_kind 'pay_discount'）を立てる
  if p_patch ? 'pay_discount_rates' then
    if jsonb_typeof(p_patch->'pay_discount_rates') <> 'object' then raise exception 'bad type'; end if;
    v_pdr := p_patch->'pay_discount_rates';
    for v_jk in select jsonb_object_keys(v_pdr) loop
      if v_jk not in ('cash','card','emoney','other') or jsonb_typeof(v_pdr->v_jk) <> 'number' then raise exception 'bad pay_discount_rates'; end if;
      if (v_pdr->>v_jk)::numeric < 0 or (v_pdr->>v_jk)::numeric > 100 or (v_pdr->>v_jk)::numeric <> round((v_pdr->>v_jk)::numeric, 1) then raise exception 'bad pay_discount_rates'; end if;
    end loop;
    v_before   := v_before || jsonb_build_object('pay_discount_rates', coalesce(v_settings->'pay_discount_rates', '{}'::jsonb));
    v_after    := v_after  || jsonb_build_object('pay_discount_rates', v_pdr);
    v_settings := jsonb_set(v_settings, '{pay_discount_rates}', v_pdr, true);
  end if;
  -- ★11 0175 v2（CN-R ⑨）: ドリンクバック（本数）の店スイッチ＝既定 true。false＝設定項目・レジの「誰のドリンクか」を出さず、ドリンクは小計の一部として指名種別の率で返る
  if p_patch ? 'sys_drink_count_back' then
    if jsonb_typeof(p_patch->'sys_drink_count_back') <> 'boolean' then raise exception 'bad type'; end if;
    v_sdcb := (p_patch->>'sys_drink_count_back')::boolean;
    v_before   := v_before || jsonb_build_object('sys_drink_count_back', coalesce((v_settings->>'sys_drink_count_back')::boolean, true));
    v_after    := v_after  || jsonb_build_object('sys_drink_count_back', v_sdcb);
    v_settings := jsonb_set(v_settings, '{sys_drink_count_back}', to_jsonb(v_sdcb), true);
  end if;
  -- ★11 0175 v2（CN-R ⑩）: 「売上小計」の範囲＝due（今＝サ料込・丸め後・手数料除く）／pre_tax_service（税サ前・割引前・セット含む）＋指名料を含む（既定 true）
  if p_patch ? 'sales_subtotal_mode' then
    if jsonb_typeof(p_patch->'sales_subtotal_mode') <> 'string' then raise exception 'bad type'; end if;
    v_ssm := p_patch->>'sales_subtotal_mode';
    if v_ssm is null or v_ssm not in ('due','pre_tax_service') then raise exception 'bad sales_subtotal_mode'; end if;
    v_before   := v_before || jsonb_build_object('sales_subtotal_mode', coalesce(v_settings->>'sales_subtotal_mode', 'due'));
    v_after    := v_after  || jsonb_build_object('sales_subtotal_mode', v_ssm);
    v_settings := jsonb_set(v_settings, '{sales_subtotal_mode}', to_jsonb(v_ssm), true);
  end if;
  if p_patch ? 'sales_subtotal_includes_shimei' then
    if jsonb_typeof(p_patch->'sales_subtotal_includes_shimei') <> 'boolean' then raise exception 'bad type'; end if;
    v_ssis := (p_patch->>'sales_subtotal_includes_shimei')::boolean;
    v_before   := v_before || jsonb_build_object('sales_subtotal_includes_shimei', coalesce((v_settings->>'sales_subtotal_includes_shimei')::boolean, true));
    v_after    := v_after  || jsonb_build_object('sales_subtotal_includes_shimei', v_ssis);
    v_settings := jsonb_set(v_settings, '{sales_subtotal_includes_shimei}', to_jsonb(v_ssis), true);
  end if;
  -- ★11 0175 v2（CN-R ⑳ 週払い）: settlement_cycle 'weekly' のときの締日（曜日 0〜6）と支払日（締日から n 日後 0〜31）。monthly は pay_day（既存）
  if p_patch ? 'settlement_week_close_dow' then
    if jsonb_typeof(p_patch->'settlement_week_close_dow') <> 'number' then raise exception 'bad type'; end if;
    v_wcd := (p_patch->>'settlement_week_close_dow')::numeric;
    if v_wcd <> floor(v_wcd) or v_wcd < 0 or v_wcd > 6 then raise exception 'bad settlement_week_close_dow'; end if;
    v_before   := v_before || jsonb_build_object('settlement_week_close_dow', v_settings->'settlement_week_close_dow');
    v_after    := v_after  || jsonb_build_object('settlement_week_close_dow', v_wcd::int);
    v_settings := jsonb_set(v_settings, '{settlement_week_close_dow}', to_jsonb(v_wcd::int), true);
  end if;
  if p_patch ? 'settlement_pay_days_after' then
    if jsonb_typeof(p_patch->'settlement_pay_days_after') <> 'number' then raise exception 'bad type'; end if;
    v_pda := (p_patch->>'settlement_pay_days_after')::numeric;
    if v_pda <> floor(v_pda) or v_pda < 0 or v_pda > 31 then raise exception 'bad settlement_pay_days_after'; end if;
    v_before   := v_before || jsonb_build_object('settlement_pay_days_after', v_settings->'settlement_pay_days_after');
    v_after    := v_after  || jsonb_build_object('settlement_pay_days_after', v_pda::int);
    v_settings := jsonb_set(v_settings, '{settlement_pay_days_after}', to_jsonb(v_pda::int), true);
  end if;
  -- ★11 0175 v2（CN-R ⑳ 日払いの上限）: 勤務時間で上限が変わる表＝array [{hours_min, cap}]（hours_min 昇順・cap 円・最大 10 段・空＝上限なし）。daily_pay_issue が p_worked_hours で読む
  -- ★24 0175 v2（裁定421 候補）: スタッフの割引・手数料カット＝0 承認制（既定）／1 上限内は即時／2 不可。上限＝staff_discount_cap（円・整数 ≥0）
  if p_patch ? 'sys_staff_discount' then
    if jsonb_typeof(p_patch->'sys_staff_discount') <> 'number' then raise exception 'bad type'; end if;
    v_ssd := (p_patch->>'sys_staff_discount')::numeric;
    if v_ssd <> floor(v_ssd) or v_ssd < 0 or v_ssd > 2 then raise exception 'bad sys_staff_discount'; end if;
    v_before   := v_before || jsonb_build_object('sys_staff_discount', v_settings->'sys_staff_discount');
    v_after    := v_after  || jsonb_build_object('sys_staff_discount', v_ssd::int);
    v_settings := jsonb_set(v_settings, '{sys_staff_discount}', to_jsonb(v_ssd::int), true);
  end if;
  if p_patch ? 'staff_discount_cap' then
    if jsonb_typeof(p_patch->'staff_discount_cap') <> 'number' then raise exception 'bad type'; end if;
    v_sdc := (p_patch->>'staff_discount_cap')::numeric;
    if v_sdc <> floor(v_sdc) or v_sdc < 0 or v_sdc > 10000000 then raise exception 'bad staff_discount_cap'; end if;
    v_before   := v_before || jsonb_build_object('staff_discount_cap', v_settings->'staff_discount_cap');
    v_after    := v_after  || jsonb_build_object('staff_discount_cap', v_sdc::int);
    v_settings := jsonb_set(v_settings, '{staff_discount_cap}', to_jsonb(v_sdc::int), true);
  end if;
  -- ★25 0175 v2（裁定420）: キャストのレジ使用＝0 OFF／1 注文のみ／2 会計まで（旧 cast_register_enabled は互換で残す＝set_store_cast_register が両方を書く）
  if p_patch ? 'sys_cast_register' then
    if jsonb_typeof(p_patch->'sys_cast_register') <> 'number' then raise exception 'bad type'; end if;
    v_scr := (p_patch->>'sys_cast_register')::numeric;
    if v_scr <> floor(v_scr) or v_scr < 0 or v_scr > 2 then raise exception 'bad sys_cast_register'; end if;
    v_before   := v_before || jsonb_build_object('sys_cast_register', v_settings->'sys_cast_register');   -- ★0200（裁定473）: 旧キー cast_register_enabled は廃止（書かない・消す）
    v_after    := v_after  || jsonb_build_object('sys_cast_register', v_scr::int);
    v_settings := jsonb_set(v_settings, '{sys_cast_register}', to_jsonb(v_scr::int), true) - 'cast_register_enabled';
  end if;
  -- ★27 0175 v2（裁定423 候補）: キオスクで使える機能＝{punch, register, shift}（boolean・無いキーは true）・無操作で自動ロックする秒数（60〜900・既定 180）
  if p_patch ? 'kiosk_features' then
    if jsonb_typeof(p_patch->'kiosk_features') <> 'object' then raise exception 'bad type'; end if;
    v_kf := p_patch->'kiosk_features';
    if exists (select 1 from jsonb_each(v_kf) e where e.key not in ('punch','register','shift','inventory','report') or jsonb_typeof(e.value) <> 'boolean') then raise exception 'bad kiosk_features'; end if;   -- ★0201o（相談役 D）: inventory・report を足す（無い鍵は今までどおり）
    v_before   := v_before || jsonb_build_object('kiosk_features', v_settings->'kiosk_features');
    v_after    := v_after  || jsonb_build_object('kiosk_features', v_kf);
    v_settings := jsonb_set(v_settings, '{kiosk_features}', v_kf, true);
  end if;
  if p_patch ? 'kiosk_idle_sec' then
    if jsonb_typeof(p_patch->'kiosk_idle_sec') <> 'number' then raise exception 'bad type'; end if;
    v_kis := (p_patch->>'kiosk_idle_sec')::numeric;
    if v_kis <> floor(v_kis) or v_kis < 60 or v_kis > 900 then raise exception 'bad kiosk_idle_sec'; end if;
    v_before   := v_before || jsonb_build_object('kiosk_idle_sec', v_settings->'kiosk_idle_sec');
    v_after    := v_after  || jsonb_build_object('kiosk_idle_sec', v_kis::int);
    v_settings := jsonb_set(v_settings, '{kiosk_idle_sec}', to_jsonb(v_kis::int), true);
  end if;
  if p_patch ? 'punch_mode' then   -- ★0197（裁定455 の 1）: 打刻の 3 択目＝'store' のとき punch_methods は無視（白名単は触らない）
    if jsonb_typeof(p_patch->'punch_mode') <> 'string' then raise exception 'bad type'; end if;
    v_pmd := p_patch->>'punch_mode';
    if v_pmd is null or v_pmd not in ('punch','store') then raise exception 'bad punch_mode'; end if;
    v_before   := v_before || jsonb_build_object('punch_mode', coalesce(v_settings->>'punch_mode', 'punch'));
    v_after    := v_after  || jsonb_build_object('punch_mode', v_pmd);
    v_settings := jsonb_set(v_settings, '{punch_mode}', to_jsonb(v_pmd), true);
  end if;
  if p_patch ? 'register_window_before_min' then   -- ★0197（裁定455 の 5）: 確定シフトの開始の何分前からレジを開けるか
    if jsonb_typeof(p_patch->'register_window_before_min') <> 'number' then raise exception 'bad type'; end if;
    v_rwb := (p_patch->>'register_window_before_min')::numeric;
    if v_rwb <> floor(v_rwb) or v_rwb < 0 or v_rwb > 240 then raise exception 'bad register_window_before_min'; end if;
    v_before   := v_before || jsonb_build_object('register_window_before_min', v_settings->'register_window_before_min');
    v_after    := v_after  || jsonb_build_object('register_window_before_min', v_rwb::int);
    v_settings := jsonb_set(v_settings, '{register_window_before_min}', to_jsonb(v_rwb::int), true);
  end if;
  if p_patch ? 'register_window_after_min' then   -- ★0197（裁定455 の 5）: 終了の何分後まで
    if jsonb_typeof(p_patch->'register_window_after_min') <> 'number' then raise exception 'bad type'; end if;
    v_rwa := (p_patch->>'register_window_after_min')::numeric;
    if v_rwa <> floor(v_rwa) or v_rwa < 0 or v_rwa > 240 then raise exception 'bad register_window_after_min'; end if;
    v_before   := v_before || jsonb_build_object('register_window_after_min', v_settings->'register_window_after_min');
    v_after    := v_after  || jsonb_build_object('register_window_after_min', v_rwa::int);
    v_settings := jsonb_set(v_settings, '{register_window_after_min}', to_jsonb(v_rwa::int), true);
  end if;
  if p_patch ? 'kiosk_person_idle_minutes' then   -- ★0192 M-49（kiosk_idle_sec と同型）
    if jsonb_typeof(p_patch->'kiosk_person_idle_minutes') <> 'number' then raise exception 'bad type'; end if;
    v_kpi := (p_patch->>'kiosk_person_idle_minutes')::numeric;
    if v_kpi <> floor(v_kpi) or v_kpi < 1 or v_kpi > 120 then raise exception 'bad kiosk_person_idle_minutes'; end if;
    v_before   := v_before || jsonb_build_object('kiosk_person_idle_minutes', v_settings->'kiosk_person_idle_minutes');
    v_after    := v_after  || jsonb_build_object('kiosk_person_idle_minutes', v_kpi::int);
    v_settings := jsonb_set(v_settings, '{kiosk_person_idle_minutes}', to_jsonb(v_kpi::int), true);
  end if;
  -- ★0291（食い違い 134）: daily_pay_cap_tiers の検証の塊を外した（白名単に無い鍵は上の柵で断る）

  -- ★0191（便 OB-2 ⑤）: 初期設定 v5 の器なし 5 項目（settings_json）
  if p_patch ? 'kind_back_rate' then
    if jsonb_typeof(p_patch->'kind_back_rate') <> 'object' then raise exception 'bad type'; end if;
    v_kbr := p_patch->'kind_back_rate';
    if exists (select 1 from jsonb_each(v_kbr) e where e.key not in ('hon','jonai','free') or jsonb_typeof(e.value) <> 'number' or (e.value::text)::numeric < 0 or (e.value::text)::numeric > 100 or (e.value::text)::numeric <> floor((e.value::text)::numeric)) then raise exception 'bad kind_back_rate'; end if;
    v_before   := v_before || jsonb_build_object('kind_back_rate', coalesce(v_settings->'kind_back_rate', '{}'::jsonb));
    v_after    := v_after  || jsonb_build_object('kind_back_rate', v_kbr);
    v_settings := jsonb_set(v_settings, '{kind_back_rate}', v_kbr, true);
  end if;
  if p_patch ? 'withholding_default_cast' then
    if jsonb_typeof(p_patch->'withholding_default_cast') <> 'string' then raise exception 'bad type'; end if;
    v_wdc := p_patch->>'withholding_default_cast';
    if v_wdc is null or v_wdc not in ('hostess','none') then raise exception 'bad withholding_default_cast'; end if;
    v_before   := v_before || jsonb_build_object('withholding_default_cast', coalesce(v_settings->>'withholding_default_cast', 'hostess'));
    v_after    := v_after  || jsonb_build_object('withholding_default_cast', v_wdc);
    v_settings := jsonb_set(v_settings, '{withholding_default_cast}', to_jsonb(v_wdc), true);
  end if;
  if p_patch ? 'withholding_default_staff' then
    if jsonb_typeof(p_patch->'withholding_default_staff') <> 'string' then raise exception 'bad type'; end if;
    v_wds := p_patch->>'withholding_default_staff';
    if v_wds is null or v_wds not in ('none','other_204') then raise exception 'bad withholding_default_staff'; end if;
    v_before   := v_before || jsonb_build_object('withholding_default_staff', coalesce(v_settings->>'withholding_default_staff', 'none'));
    v_after    := v_after  || jsonb_build_object('withholding_default_staff', v_wds);
    v_settings := jsonb_set(v_settings, '{withholding_default_staff}', to_jsonb(v_wds), true);
  end if;
  if p_patch ? 'cash_float_default' then
    if jsonb_typeof(p_patch->'cash_float_default') <> 'number' then raise exception 'bad type'; end if;
    v_cfd := (p_patch->>'cash_float_default')::numeric;
    if v_cfd <> floor(v_cfd) or v_cfd < 0 or v_cfd > 9999999 then raise exception 'bad cash_float_default'; end if;
    v_before   := v_before || jsonb_build_object('cash_float_default', coalesce(v_settings->'cash_float_default', '0'::jsonb));
    v_after    := v_after  || jsonb_build_object('cash_float_default', v_cfd::int);
    v_settings := jsonb_set(v_settings, '{cash_float_default}', to_jsonb(v_cfd::int), true);
  end if;
  if p_patch ? 'settlement_close_day' then
    if jsonb_typeof(p_patch->'settlement_close_day') <> 'number' then raise exception 'bad type'; end if;
    v_scd := (p_patch->>'settlement_close_day')::numeric;
    if v_scd not in (15, 20, 25, 31) then raise exception 'bad settlement_close_day'; end if;
    v_before   := v_before || jsonb_build_object('settlement_close_day', coalesce(v_settings->'settlement_close_day', '31'::jsonb));
    v_after    := v_after  || jsonb_build_object('settlement_close_day', v_scd::int);
    v_settings := jsonb_set(v_settings, '{settlement_close_day}', to_jsonb(v_scd::int), true);
  end if;

  -- ★0199（裁定459・M-114）: LINE 通知の種類ごとの ON／OFF＝settings_json.line_notify＝{notice, shift_published, shift_changed, remind} の boolean だけ（client の lib/nox/line/notify-kinds.ts と同じ鍵名）。
  --   知らない鍵／boolean 以外／object 以外＝'bad line_notify'。送られた object で置換（鍵の欠けは client の既定＝お知らせだけ ON）。DB 既定値なし。
  if p_patch ? 'line_notify' then
    if jsonb_typeof(p_patch->'line_notify') <> 'object' then raise exception 'bad line_notify'; end if;
    for v_jk in select jsonb_object_keys(p_patch->'line_notify') loop
      if v_jk not in ('notice','shift_published','shift_changed','remind') or jsonb_typeof(p_patch->'line_notify'->v_jk) <> 'boolean' then raise exception 'bad line_notify'; end if;
    end loop;
    v_before   := v_before || jsonb_build_object('line_notify', coalesce(v_settings->'line_notify', 'null'::jsonb));
    v_after    := v_after  || jsonb_build_object('line_notify', p_patch->'line_notify');
    v_settings := jsonb_set(v_settings, '{line_notify}', p_patch->'line_notify', true);
  end if;

  -- ★0200（裁定473・M-131）: 会計できる卓＝cast_register_scope＝'all'（既定＝全卓）／'own'（自分が着卓中／指名されている卓だけ）。キャストの RPC と RLS は auth_cast_check_allowed で判定
  if p_patch ? 'cast_register_scope' then
    if jsonb_typeof(p_patch->'cast_register_scope') <> 'string' then raise exception 'bad type'; end if;
    v_scope := p_patch->>'cast_register_scope';
    if v_scope is null or v_scope not in ('all','own') then raise exception 'bad cast_register_scope'; end if;
    v_before   := v_before || jsonb_build_object('cast_register_scope', coalesce(v_settings->>'cast_register_scope', ''));
    v_after    := v_after  || jsonb_build_object('cast_register_scope', v_scope);
    v_settings := jsonb_set(v_settings, '{cast_register_scope}', to_jsonb(v_scope), true);
  end if;

  -- ── 1 回で書く（patch に無い列は現値のまま） ──────────
  -- ★0201c（裁定480 の 1）: 体験入店の条件＝体入の時給（trial_wage）・体入中のバック（trial_back＝same＝本採用の既定プランと同じ／none＝なし）。日数は既存の trial_guarantee_days（出勤日数として読む＝裁定480 の 4）・本採用時のプランは既存の default_plan_id。
  if p_patch ? 'trial_wage' then
    if jsonb_typeof(p_patch->'trial_wage') <> 'number' then raise exception 'bad type'; end if;
    v_trw := (p_patch->>'trial_wage')::numeric;
    if v_trw <> floor(v_trw) or v_trw < 0 or v_trw > 100000 then raise exception 'bad trial_wage'; end if;
    v_before   := v_before || jsonb_build_object('trial_wage', v_settings->'trial_wage');
    v_after    := v_after  || jsonb_build_object('trial_wage', v_trw::int);
    v_settings := jsonb_set(v_settings, '{trial_wage}', to_jsonb(v_trw::int), true);
  end if;
  if p_patch ? 'trial_back' then
    if jsonb_typeof(p_patch->'trial_back') <> 'string' then raise exception 'bad type'; end if;
    v_trb := p_patch->>'trial_back';
    if v_trb is null or v_trb not in ('same','none') then raise exception 'bad trial_back'; end if;
    v_before   := v_before || jsonb_build_object('trial_back', coalesce(v_settings->>'trial_back', ''));
    v_after    := v_after  || jsonb_build_object('trial_back', v_trb);
    v_settings := jsonb_set(v_settings, '{trial_back}', to_jsonb(v_trb), true);
  end if;
  -- ★0201f（裁定483）: マイナンバーの廃棄の候補の年数＝お店の運用の目安（法律の決まりとしては見せない）・整数 1〜20・既定 7（cast_mynumber_discard_candidates が読む）
  if p_patch ? 'mynumber_retention_years' then
    if jsonb_typeof(p_patch->'mynumber_retention_years') <> 'number' then raise exception 'bad type'; end if;
    v_myret := (p_patch->>'mynumber_retention_years')::numeric;
    if v_myret <> floor(v_myret) or v_myret < 1 or v_myret > 20 then raise exception 'bad mynumber_retention_years'; end if;
    v_before   := v_before || jsonb_build_object('mynumber_retention_years', coalesce(nullif(trim(v_settings->>'mynumber_retention_years'), '')::int, 7));
    v_after    := v_after  || jsonb_build_object('mynumber_retention_years', v_myret::int);
    v_settings := jsonb_set(v_settings, '{mynumber_retention_years}', to_jsonb(v_myret::int), true);
  end if;

  update public.stores set
    name               = case when p_patch ? 'name'               then v_name  else name end,
    short              = case when p_patch ? 'short'              then v_short else short end,
    ext_shimei_enabled = case when p_patch ? 'ext_shimei_enabled' then v_ext    else ext_shimei_enabled end,
    dohan_auto_hon     = case when p_patch ? 'dohan_auto_hon'     then v_dohan  else dohan_auto_hon end,
    invoice_registered_on = case when p_patch ? 'invoice_registered_on' then v_inv_on  else invoice_registered_on end,   -- ★2 0164
    pay_day            = case when p_patch ? 'pay_day'            then v_pay_day::int else pay_day end,                   -- ★2 0164
    tax_inclusive_display = case when p_patch ? 'tax_inclusive_display' then v_tax_inc else tax_inclusive_display end,   -- ★2 0164
    use_vip            = case when p_patch ? 'use_vip'            then v_use_vip else use_vip end,                        -- ★2 0164
    use_counter        = case when p_patch ? 'use_counter'        then v_use_ctr else use_counter end,                    -- ★2 0164
    payment_methods    = case when p_patch ? 'payment_methods'    then v_paym    else payment_methods end,                -- ★2 0164
    punch_methods      = case when p_patch ? 'punch_methods'      then v_punch   else punch_methods end,                  -- ★2 0164
    punch_enforce       = case when p_patch ? 'punch_enforce'       then v_penf  else punch_enforce end,                     -- ★8 0175（398）
    punch_restrict_mode = case when p_patch ? 'punch_restrict_mode' then v_pmode else punch_restrict_mode end,               -- ★8 0175
    punch_lat           = case when p_patch ? 'punch_lat'           then v_plat  else punch_lat end,                         -- ★8 0175
    punch_lng           = case when p_patch ? 'punch_lng'           then v_plng  else punch_lng end,                         -- ★8 0175
    punch_radius_m      = case when p_patch ? 'punch_radius_m'      then v_prad::int else punch_radius_m end,                -- ★8 0175
    punch_require_shift = case when p_patch ? 'punch_require_shift' then v_preq  else punch_require_shift end,               -- ★8 0175
    punch_round_unit    = case when p_patch ? 'punch_round_unit' or p_patch ? 'punch_round_mode' then v_prunit::smallint else punch_round_unit end,   -- ★8 0175
    punch_round_mode    = case when p_patch ? 'punch_round_unit' or p_patch ? 'punch_round_mode' then v_prmode else punch_round_mode end,   -- ★8 0175
    service_rate_by_seat = case when p_patch ? 'service_rate_by_seat' then v_srs else service_rate_by_seat end,                      -- ★11 0175 v2（CN-R ②）
    settings_json      = v_settings
  where id = p_store_id;

  perform public.audit_log_write('set_store_profile', 'stores:' || p_store_id::text,
    v_before, v_after, p_store_id);
end $function$;
revoke execute on function public.set_store_profile(uuid, jsonb) from public, anon;
grant execute on function public.set_store_profile(uuid, jsonb) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

-- ③ 新しい内部関数 advance_withholding_step（裁定575-1・式の差し替え点）
create or replace function public.advance_withholding_step(p_kind text, p_gross integer, p_prev_gross integer, p_prev_wh integer, p_days_to_date integer, p_days_since_prev integer, p_pay_date date)
 returns integer
 language plpgsql
 stable
 set search_path to 'public'
as $function$
-- ★0291（裁定575-1＝前払の源泉 案 A・束 F・2026-12-08）: 前払（と前半分）を渡す時に引く源泉＝式の差し替え点（SQL の 1 か所・TS は lib/nox/pay.ts の advanceSettleWithholdingOf と withholding-kind.ts の advanceWithholdingStepOf）。
--   札 'cumulative'（今）：least(今回の額面, greatest(0, withholding_calc(区分, 前の累計 + 今回, 期の初めから渡す日までの暦日数, 支払日) − もう引いた分))。
--   札 'per_payment'（差し替える時はこの本文の return の 1 行だけ）：least(今回の額面, withholding_calc(区分, 今回, 前の前払の次の日から渡す日までの暦日数, 支払日))。
--   両方の式が使う物を引数に全部持つ（p_days_since_prev は 'cumulative' では使わない）。manual／none・額面 0 以下は 0（withholding_calc と同じ）。0 以上・その回の額面以下に挟む（束 F Q9・紹介料の累計 0256 と同じ挟み方）。
--   内部専用（4 ロール revoke・grant なし）。渡された数で計算するだけ＝null の柵は要らない型（CLAUDE.md 二重防御 8）。呼ぶ所＝daily_pay_issue（前払）・first_half_pay_issue_bulk（前半分）。
begin
  if p_kind is null or p_kind in ('manual','none') then return 0; end if;
  if p_gross is null or p_gross <= 0 then return 0; end if;
  return least(p_gross, greatest(0, public.withholding_calc(p_kind, coalesce(p_prev_gross, 0) + p_gross, greatest(1, coalesce(p_days_to_date, 1)), p_pay_date) - coalesce(p_prev_wh, 0)));   -- 'cumulative'
end $function$;
revoke all on function public.advance_withholding_step(text, integer, integer, integer, integer, integer, date) from public, anon, authenticated, service_role;   -- 内部専用（CLAUDE.md 二重防御 2）

-- ④ 新しい関数 first_half_pay_issue_bulk（planB1 の ③・源泉は ③ の関数）
create or replace function public.first_half_pay_issue_bulk(p_org_id uuid, p_actor uuid, p_store_id uuid, p_period text, p_items jsonb, p_idem_key uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
-- ★0291（planB1 の 0271）（裁定571・案 B-1＝半月ごとの独立計算・Agoora 2026-12-02 12:32）: 前半分の支払い（1〜15 日）を、選んだ人の分まとめて 1 取引で発行する。
--   源泉はこの時に引く＝withholding_calc(区分, 額面 P1, D1, 発行の営業日)。D1＝計算期間（p_period の 1 日〜月末を入店日・退店日で切った物）のうち 1〜15 日の暦日数。
--   行に額面・源泉 W1・お渡し（net＝P1 − W1）・D1（calc_days）・区分（withholding_kind）を書く＝発行の時に決まり、確定で書き換えない（確定の route も payroll_finalize も daily_pays に書かない）。
--   後半分の源泉は月末の給与（lib/nox/pay.ts の firstHalf）＝(残り − 5,000×D2)×10.21%・使い残しの控除は回さない。区分 manual（給与）・none は 0（daily_pay_issue と同じ）・指定額は使わない。
--   行は kind 'advance'（期の精算＝月末の差引から額面を引く道）＋ purpose 'first_half'。月 2 回の店（settings_json.pay_split = 'twice'）だけ・精算方式 daily の店は断る（毎日の日次精算で源泉を引いている）。
--   「途中払い」（mid_pay）は読まない。対象の月は引数（p_period 'YYYY-MM'）・営業日は発行した時の店の営業日（biz_date_of）＝源泉の納付の月（withholding_monthly_summary）。
--   1 人・1 か月・前半分は 1 行だけ（取消した行は数えない＝'already issued'・最後の守りは部分一意の索引 daily_pays_first_half_one）。確定済み・支払済みの月は断る（'period closed'）。
--   p_items＝[{cast_id, gross, suggested_gross, suggested_basis, method, note}]：gross＝額面（店が直せる）・suggested_*＝画面が出した額とその内訳の写し（route がサーバで計算し直して渡す）。
--     ★裁定572-3: suggested_basis.sum_daily（1〜15 日の日計の和＝課税の基礎の実績）を超える額は断る（'over actual'・訳でも通さない・先に渡す時は前借り）。
--     suggested_basis.cap（その時点の下書きの差引）を超える額は、訳が無ければ 'note required'（案 A の決め 7 のまま）。
--   ★呼べるのは service_role だけ（payroll_finalize と同じ形・相談役 12/2 13:33）＝発行の route（app/api/payroll/first-half/issue/route.ts）が、ログイン・役（owner／自店 manager）・店が会社の中か・
--     内訳（sum_daily＝1〜15 日の実績）をサーバで計算し直してから、p_org_id（auth_org_id から）・p_actor（users.id）を渡して呼ぶ。authenticated・anon は直に呼べない＝内訳を省いて実績の柵を外す道は無い。
--     関数の中でも、p_org_id／p_actor が null なら断り、p_actor の有効な所属（owner は会社の全店・manager は自店）を memberships で照らし直す（二重防御）。監査は audit_log_write_service（actor を明示）。
--   冪等＝件ごとの鍵 md5(p_idem_key:cast_id)・同じ鍵の再送は今の行を返す。部分成功なし（1 件でも断れば全件戻る）。件ごとに監査（first_half_pay_issue）。キャストだけ（スタッフは対象外＝11/30 の決め）。
declare
  v_org    uuid := p_org_id;
  v_role   text;
  v_mstore uuid;
  v_store  record;
  v_cast   record;
  v_actor  uuid;
  v_item   jsonb;
  v_castid uuid;
  v_gross  integer;
  v_sug    integer;
  v_basis  jsonb;
  v_cap    integer;
  v_act    integer;
  v_method text;
  v_note   text;
  v_idem   uuid;
  v_row    public.daily_pays;
  v_mode   text;
  v_kind   text;
  v_wh     integer;
  v_biz    date;
  v_ps     date;
  v_h1e    date;
  v_s      date;
  v_e      date;
  v_d1     integer;
  v_ids    uuid[] := '{}';
  v_total  bigint := 0;
  v_wtotal bigint := 0;
  v_new    integer := 0;
  v_pg     integer;   -- ★0291（束 F Q2）: 1〜15 日の前払（purpose なし）の額面の和
  v_pw     integer;   -- ★0291: その源泉の和
begin
  if p_org_id is null or p_actor is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if p_idem_key is null then raise exception 'idem required'; end if;
  if p_period is null or p_period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'bad period'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 500 then raise exception 'bad items'; end if;
  select id, org_id, settings_json into v_store from public.stores where id = p_store_id;
  if v_store.id is null or v_store.org_id <> v_org then raise exception 'forbidden'; end if;
  -- 渡された actor の有効な所属を照らし直す（auth_role／auth_store_id と同じ読み＝admin は owner と同じ）
  select u.id, case when m.role = 'admin' then 'owner' else m.role end, m.store_id into v_actor, v_role, v_mstore
    from public.users u join public.memberships m on m.user_id = u.id and m.is_active
   where u.id = p_actor and u.is_active and u.org_id = v_org;
  if v_actor is null then raise exception 'forbidden'; end if;
  if not (v_role = 'owner' or (v_role = 'manager' and p_store_id = v_mstore)) then raise exception 'forbidden'; end if;
  -- 月 2 回の店だけ（鍵が無い店＝月 1 回＝断る）・精算方式 daily の店は断る（日次精算と前半分の源泉の日数が重なる）
  if coalesce(v_store.settings_json->>'pay_split', 'once') <> 'twice' then raise exception 'first half not enabled'; end if;
  if coalesce(nullif(v_store.settings_json->>'settlement_cycle', ''), 'monthly') = 'daily' then raise exception 'daily cycle'; end if;
  v_biz := public.biz_date_of(p_store_id, now());
  if p_period > to_char(v_biz, 'YYYY-MM') then raise exception 'bad period'; end if;   -- 先の月の分は出せない
  v_ps := to_date(p_period || '-01', 'YYYY-MM-DD');
  v_h1e := v_ps + 14;   -- 15 日（1〜15 日は固定＝決め 5）
  -- 対象の月の給与が確定済み・支払済みなら断る（前半分の源泉の日数 D1 はその月の物＝確定した後に足せない）
  if exists (select 1 from public.payroll_runs r where r.store_id = p_store_id and r.period = p_period and r.status in ('finalized','paid')) then raise exception 'period closed'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) e where jsonb_typeof(e) <> 'object') then raise exception 'bad items'; end if;
  if (select count(*) <> count(distinct e->>'cast_id') from jsonb_array_elements(p_items) e) then raise exception 'duplicate cast'; end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    begin
      v_castid := (v_item->>'cast_id')::uuid;
      v_gross  := (v_item->>'gross')::integer;
      v_sug    := (v_item->>'suggested_gross')::integer;
    exception when others then raise exception 'bad items';
    end;
    if v_castid is null then raise exception 'bad cast'; end if;
    if v_gross is null or v_gross <= 0 then raise exception 'bad amount'; end if;
    if v_sug is not null and v_sug < 0 then raise exception 'bad suggested'; end if;
    v_basis := case when jsonb_typeof(v_item->'suggested_basis') = 'null' then null else v_item->'suggested_basis' end;
    if v_basis is not null and jsonb_typeof(v_basis) <> 'object' then raise exception 'bad suggested'; end if;
    v_method := coalesce(nullif(v_item->>'method', ''), 'cash');
    if v_method not in ('cash','transfer','other') then raise exception 'bad method'; end if;
    v_note := nullif(trim(coalesce(v_item->>'note', '')), '');
    if v_note is not null and length(v_note) > 200 then raise exception 'bad note'; end if;
    -- ★裁定572-3: 1〜15 日の実績（日計の和＝sum_daily）を超える額は断る（訳でも通さない）。上限（その時点の下書きの差引＝cap）を超える額は訳が要る（案 A の決め 7）
    v_cap := case when v_basis is not null and jsonb_typeof(v_basis->'cap') = 'number' then floor((v_basis->>'cap')::numeric)::integer end;
    v_act := case when v_basis is not null and jsonb_typeof(v_basis->'sum_daily') = 'number' then floor((v_basis->>'sum_daily')::numeric)::integer end;
    if v_act is not null and v_gross > v_act then raise exception 'over actual'; end if;
    if v_cap is not null and v_gross > v_cap and v_note is null then raise exception 'note required'; end if;
    -- キャストは会社と店の一致をサーバで照合（入店日・退店日＝D1 の元）
    select id, is_active, joined_on, left_on into v_cast from public.casts where id = v_castid and org_id = v_org and store_id = p_store_id;
    if v_cast.id is null then raise exception 'bad cast'; end if;
    -- 冪等（会社・役・店の照合の後）: 件ごとの鍵の再送は今の行を返す（別の人・別の店・別の月・前半分でない行の鍵の使い回しは断る）
    v_idem := md5(p_idem_key::text || ':' || v_castid::text)::uuid;
    select * into v_row from public.daily_pays where idem_key = v_idem;
    if v_row.id is not null then
      if v_row.cast_id <> v_castid or v_row.store_id <> p_store_id or v_row.purpose is distinct from 'first_half' or v_row.settle_period is distinct from p_period then raise exception 'bad idem key'; end if;
      v_ids := v_ids || v_row.id; v_total := v_total + v_row.gross; v_wtotal := v_wtotal + v_row.withholding;
      continue;
    end if;
    if not v_cast.is_active then raise exception 'inactive cast'; end if;
    if exists (select 1 from public.daily_pays d where d.cast_id = v_castid and d.settle_period = p_period and d.purpose = 'first_half' and d.cancelled_at is null) then raise exception 'already issued'; end if;
    -- D1＝計算期間（入店日・退店日で切る＝lib/nox/payroll/assemble.ts の calcPeriodOf と同じ）のうち 1〜15 日の暦日数。16 日より後に入った人は前半分なし
    v_s := greatest(v_ps, coalesce(v_cast.joined_on, v_ps));
    v_e := least(v_h1e, coalesce(v_cast.left_on, v_h1e));
    v_d1 := greatest(0, (v_e - v_s) + 1);
    if v_d1 < 1 then raise exception 'no first half days'; end if;
    -- 区分の写し（daily_pay_issue と同じ読み）と源泉 W1（税率表は支払日＝発行の営業日の行・直書きなし）
    select coalesce(t.mode, '委託'), coalesce(t.withholding_kind, case when t.mode = '雇用' then 'manual' else 'hostess' end)
      into v_mode, v_kind from (select 1) x left join public.cast_tax_profiles t on t.cast_id = v_castid;
    -- ★0291（裁定575-1・束 F Q2）: 前半分＝1〜15 日の累計の最後の 1 回＝その月の 1〜15 日に渡した前払（源泉を引いた分）と同じ累計で式を当てる（advance_withholding_step・日数 D1）。前払が無い人は withholding_calc(区分, P1, D1, 営業日) と同じ値
    perform 1 from public.casts where id = v_castid for update;
    select coalesce(sum(d.gross), 0)::int, coalesce(sum(d.withholding), 0)::int into v_pg, v_pw from public.daily_pays d
     where d.cast_id = v_castid and d.kind = 'advance' and d.purpose is null and d.cancelled_at is null
       and coalesce(d.settle_period, to_char(d.biz_date, 'YYYY-MM')) = p_period and d.biz_date between v_ps and v_h1e;
    v_wh := public.advance_withholding_step(v_kind, v_gross, v_pg, v_pw, v_d1, v_d1, v_biz);
    insert into public.daily_pays (org_id, store_id, cast_id, biz_date, gross, withholding, withholding_category, net, paid_by, idem_key, settle_period, kind, purpose, suggested_gross, suggested_basis, method, note, calc_days, withholding_kind)
    values (v_org, p_store_id, v_castid, v_biz, v_gross, v_wh, v_mode, v_gross - v_wh, v_actor, v_idem, p_period, 'advance', 'first_half', v_sug, v_basis, v_method, v_note, v_d1, v_kind)
    returning * into v_row;
    perform public.audit_log_write_service(v_org, v_actor, 'first_half_pay_issue', 'daily_pays:' || v_row.id::text, null,
      jsonb_build_object('cast_id', v_castid, 'period', p_period, 'biz_date', v_biz, 'gross', v_gross, 'withholding', v_wh, 'net', v_gross - v_wh,
                         'calc_days', v_d1, 'calc_range', jsonb_build_array(v_s, v_e), 'prev_advance_gross', v_pg, 'prev_advance_withholding', v_pw, 'withholding_kind', v_kind, 'withholding_category', v_mode,
                         'kind', 'advance', 'purpose', 'first_half', 'method', v_method,
                         'suggested_gross', v_sug, 'edited', (v_sug is not null and v_sug <> v_gross), 'note', v_note, 'suggested_basis', v_basis,
                         'bulk_idem', p_idem_key), p_store_id);
    v_ids := v_ids || v_row.id; v_total := v_total + v_gross; v_wtotal := v_wtotal + v_wh; v_new := v_new + 1;
  end loop;
  return jsonb_build_object('ids', to_jsonb(v_ids), 'n', coalesce(array_length(v_ids, 1), 0), 'created', v_new, 'total', v_total, 'withholding_total', v_wtotal, 'net_total', v_total - v_wtotal, 'period', p_period, 'biz_date', v_biz);
end $function$;
revoke all on function public.first_half_pay_issue_bulk(uuid, uuid, uuid, text, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.first_half_pay_issue_bulk(uuid, uuid, uuid, text, jsonb, uuid) to service_role;   -- ★payroll_finalize と同じ（0265 の 332-333 行）＝service_role だけ・authenticated／anon は直に呼べない

-- ⑤ daily_pay_issue（134＋575-1）
CREATE OR REPLACE FUNCTION public.daily_pay_issue(p_cast_id uuid, p_biz_date date, p_gross integer, p_idem_key uuid, p_kind text DEFAULT 'settlement'::text, p_worked_hours numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cast    record;
  v_actor   uuid;
  v_mode    text;
  v_wh      integer;
  v_warn    text;
  v_row     public.daily_pays;
  v_settle  text;   -- ★1 0158（裁定312）→ ★0239c（裁定511-8a・決め c）: 控除する期（既定＝biz_date の月・その月が確定済み・支払済みなら次の確定していない月）
  v_carry   text;   -- ★1 0158: 繰り下げ先（繰り下げたときだけ）
  v_kind    text;    -- ★0188（裁定434）: 源泉区分（withholding_kind・null＝既定＝委託 hostess／雇用 manual）
  v_cycle   text;    -- ★0188（裁定434 ④）: 店の精算方式（settlement_cycle・欠損＝monthly）
  -- ★0291（食い違い 134）: v_cap（日払いの上限）を外した。引数 p_worked_hours は署名を変えないために残す（読まない）
  v_split   text;    -- ★0291（束 F Q2）: 店の支払いの回数（pay_split・'twice'＝半月ごとに前払の累計を区切る）
  v_join    date;    -- ★0291: 入店日（累計の日数の始まり）
  v_left    date;    -- ★0291: 退店日
  v_ps      date;    -- ★0291: 控除する月の 1 日
  v_ws      date;    -- ★0291: 累計の窓の初め（月の 1 日／月 2 回の店の 16 日）
  v_half    integer; -- ★0291: 0＝月 1 回の店か繰り下げ・1＝1〜15 日・2＝16 日〜
  v_days    integer; -- ★0291: 窓の初め（入店日の遅い方）から渡す日までの暦日数（繰り下げ＝1＝束 F Q8）
  v_dsp     integer; -- ★0291: 前の前払の次の日から渡す日までの暦日数（'per_payment' の式だけが使う）
  v_pg      integer; -- ★0291: 窓の中の前の前払の額面の和
  v_pw      integer; -- ★0291: 窓の中の前の前払で引いた源泉の和
  v_pd      date;    -- ★0291: 窓の中の前の前払の最後の営業日
  v_mid     text;    -- ★0250（Agoora の決め 6・#130）: 店の設定「途中払い」（settings_json.mid_pay・'none'＝なし／'advance'＝前払・鍵が無い店＝null＝今までどおり）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_idem_key is null then raise exception 'idem required'; end if;
  if p_biz_date is null then raise exception 'bad date'; end if;
  if p_gross is null or p_gross <= 0 then raise exception 'bad amount'; end if;
  if p_kind is null or p_kind not in ('settlement','advance') then raise exception 'bad kind'; end if;   -- ★1 0172
  select id, org_id, store_id, is_active into v_cast from public.casts where id = p_cast_id;
  if v_cast.id is null or v_cast.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_cast.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  if not v_cast.is_active then raise exception 'inactive cast'; end if;
  -- ★0188（裁定434 ④・Agoora 確定 10/27（2））: kind 'settlement'（日次精算＝計算期間 1 日・5,000 円×1 日を控除）は settlement_cycle＝'daily' の店だけ。それ以外の店の日払いは 'advance'（前払・仮払＝その場で源泉なし・期の精算で源泉）だけ＝二重控除を DB でも防ぐ
  select coalesce(nullif(s.settings_json->>'settlement_cycle', ''), 'monthly') into v_cycle from public.stores s where s.id = v_cast.store_id;
  if p_kind = 'settlement' and v_cycle <> 'daily' then raise exception 'settlement not allowed'; end if;
  -- ★0291（食い違い 134・12/8 の決め）: 日払いの上限（店設定 daily_pay_cap_tiers と p_worked_hours）の塊を外した＝'over cap' は出ない
  -- 冪等（org／ロール照合の後）: 同キー再送は既存行を返す（別 cast のキー再利用は拒否）
  select * into v_row from public.daily_pays where idem_key = p_idem_key;
  if v_row.id is not null then
    if v_row.cast_id <> p_cast_id then raise exception 'bad idem key'; end if;
    return jsonb_build_object('id', v_row.id, 'cast_id', v_row.cast_id, 'biz_date', v_row.biz_date, 'gross', v_row.gross,
      'withholding', v_row.withholding, 'withholding_category', v_row.withholding_category, 'net', v_row.net, 'warn', null, 'replay', true, 'kind', v_row.kind,   -- ★1 0172
      'settle_period', coalesce(v_row.settle_period, to_char(v_row.biz_date, 'YYYY-MM')),                                           -- ★1 0158
      'carried_to', case when v_row.settle_period is not null and v_row.settle_period <> to_char(v_row.biz_date, 'YYYY-MM') then v_row.settle_period end);   -- ★1 0158
  end if;
  -- ★0250（Agoora の決め 6・#130・相談役 11/28 11:50）: 店の設定「途中払い」が「なし」（settings_json.mid_pay = 'none'）の店は、前払（仮払・kind 'advance'）の新しい発行を断る。
  --   鍵が無い店（一度も保存していない既定）と 'advance' の店は今までどおり（null = 'none' は真にならない）。日次精算（kind 'settlement'）はこの設定を見ない（0188 の柵＝精算方式 daily の店だけ のまま）。
  --   置き場所＝権限・店の照合と冪等リプレイの後：発行済みの行の再送は、後から「なし」に変えても今の行を返す（発行済みの行は変えない）。止めるのは新しく行を作る道だけ＝断ったときは行も監査も書かない。
  select s.settings_json->>'mid_pay' into v_mid from public.stores s where s.id = v_cast.store_id;   -- ★0250
  if p_kind = 'advance' and v_mid = 'none' then raise exception 'advance not allowed'; end if;         -- ★0250
  -- ★0239c（裁定511-8a・#70・決め c＝相談役の推し）: 営業日の月の給与が確定済み（finalized）か支払済み（paid）なら、控除する期（settle_period）を次の「確定していない月」へ
  --   （断らない・確定済みが続けば飛ばす）。送り・前借りと同じ 1 か所の決め（payroll_carry_period_of）。営業日の月が確定していなければ null＝今までどおり営業日の月。
  --   旧（0158・裁定312）: paid のときだけ翌月へ・翌月も paid なら 'paid period'・finalized は素通り＝確定した月に残り、どの月の給与からも引かれなかった（#70 と同じ根）。
  --   源泉（withholding_calc の日付＝biz_date）・日払いの月（営業日の月＝源泉の納付の月）は変えない。
  v_carry := public.payroll_carry_period_of(v_cast.store_id, to_char(p_biz_date, 'YYYY-MM'));
  v_settle := coalesce(v_carry, to_char(p_biz_date, 'YYYY-MM'));
  -- 源泉区分＝cast_tax_profiles.mode（無ければ '委託'）。委託＝月次 run と同式（lib/nox/pay.ts withholdingOf）を日数 1 で写経＝
  --   floor(max(0, gross − 5,000 × 1) × 1021 ÷ 10000)・整数（★0184 裁定431 ②・旧＝double precision の小数式）・1 円未満切捨て（309 追補2 (c)）。雇用＝0（T10 回答まで）＋warn
  -- ★0188（裁定434・裁定433）: 区分＝cast_tax_profiles.withholding_kind（null＝既定＝委託 hostess／雇用 manual）。税額＝withholding_calc（税率表の支払日＝biz_date の行・日数 1・直書きなし）
  select coalesce(t.mode, '委託'), coalesce(t.withholding_kind, case when t.mode = '雇用' then 'manual' else 'hostess' end)
    into v_mode, v_kind from (select 1) x left join public.cast_tax_profiles t on t.cast_id = p_cast_id;
  if p_kind = 'advance' then
    -- ★0291（裁定575-1＝前払の源泉 案 A 累計・束 F）: 前払も渡す時に源泉を引く＝期（月 2 回の店は半月）の初めから渡す日までの暦日数で、前払の累計に月の式を当て、もう引いた分との差（advance_withholding_step）。
    --   月末の給与は「月の式 − 前払で引いた源泉」を引く（負は返す＝lib/nox/pay.ts advanceSettleWithholdingOf）。同じ人の前払が同時に来ても累計がずれないよう、人の行を先に握る。
    perform 1 from public.casts where id = p_cast_id for update;
    select c.joined_on, c.left_on into v_join, v_left from public.casts c where c.id = p_cast_id;
    select coalesce(nullif(s.settings_json->>'pay_split', ''), 'once') into v_split from public.stores s where s.id = v_cast.store_id;
    v_ps := to_date(v_settle || '-01', 'YYYY-MM-DD');
    if v_settle <> to_char(p_biz_date, 'YYYY-MM') then v_half := 0; v_ws := v_ps; v_days := 1;   -- 繰り下げた前払（束 F Q8）＝日数 1・控除する月の前払の累計に入れる・月末で精算
    elsif v_split = 'twice' and p_biz_date <= v_ps + 14 then v_half := 1; v_ws := v_ps;            -- 月 2 回の店の 1〜15 日（束 F Q2）＝前半分の行と同じ累計
    elsif v_split = 'twice' then v_half := 2; v_ws := v_ps + 15;                                    -- 月 2 回の店の 16 日〜＝16 日から累計
    else v_half := 0; v_ws := v_ps;                                                                  -- 月 1 回の店＝月の初めから累計
    end if;
    if v_days is null then v_days := greatest(1, (least(p_biz_date, coalesce(v_left, p_biz_date)) - greatest(v_ws, coalesce(v_join, v_ws))) + 1); end if;
    select coalesce(sum(d.gross), 0)::int, coalesce(sum(d.withholding), 0)::int, max(d.biz_date) into v_pg, v_pw, v_pd
      from public.daily_pays d
     where d.cast_id = p_cast_id and d.kind = 'advance' and d.cancelled_at is null
       and coalesce(d.settle_period, to_char(d.biz_date, 'YYYY-MM')) = v_settle
       and case v_half when 1 then (d.purpose = 'first_half' or (d.purpose is null and d.biz_date between v_ps and v_ps + 14))
                       when 2 then (d.purpose is null and d.biz_date between v_ws and (v_ps + interval '1 month' - interval '1 day')::date)
                       else d.purpose is null end;
    v_dsp := greatest(1, p_biz_date - greatest(coalesce(v_pd, v_ws - 1), coalesce(v_join, v_ws) - 1));
    v_wh := public.advance_withholding_step(v_kind, p_gross, v_pg, v_pw, v_days, v_dsp, p_biz_date); v_warn := null;
  elsif v_kind = 'manual' then
    v_wh := 0; v_warn := case when v_mode = '雇用' then 'T10 pending' else 'manual' end;   -- 給与＝NOX は税額を計算しない（従来の雇用と同じ warn）
  elsif v_kind = 'none' then
    v_wh := 0; v_warn := null;   -- 対象外
  else
    v_wh := public.withholding_calc(v_kind, p_gross, 1, p_biz_date); v_warn := null;   -- hostess＝floor((gross − 5,000×1)×1021÷10000)（従来と同値）・other_204＝1 回の支払金額の段階
  end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  insert into public.daily_pays (org_id, store_id, cast_id, biz_date, gross, withholding, withholding_category, net, paid_by, idem_key, settle_period, kind, withholding_kind, calc_days)   -- ★1 0158: +settle_period・★1 0172: +kind・★0291: 前払だけ +区分の写し・日数（束 F Q7）
  values (v_cast.org_id, v_cast.store_id, p_cast_id, p_biz_date, p_gross, v_wh, v_mode, p_gross - v_wh, v_actor, p_idem_key, v_settle, p_kind,
          case when p_kind = 'advance' then v_kind end, case when p_kind = 'advance' then v_days end)   -- ★0291
  returning * into v_row;
  perform public.audit_log_write('daily_pay_issue', 'daily_pays:' || v_row.id::text, null,
    jsonb_build_object('cast_id', p_cast_id, 'biz_date', p_biz_date, 'gross', p_gross, 'withholding', v_wh,
                       'withholding_category', v_mode, 'net', p_gross - v_wh, 'warn', v_warn,
                       'settle_period', v_settle, 'carried_to', v_carry, 'kind', p_kind, 'withholding_kind', v_kind, 'settlement_cycle', v_cycle)
                       || case when p_kind = 'advance' then jsonb_build_object('calc_days', v_days, 'prev_gross', v_pg, 'prev_withholding', v_pw, 'half', v_half, 'formula', 'cumulative') else '{}'::jsonb end, v_cast.store_id);   -- ★0291（裁定575-1）: 前払の累計の材料を監査に   -- ★1 0158・★1 0172: +kind・★0188: +区分・精算方式
  return jsonb_build_object('id', v_row.id, 'cast_id', p_cast_id, 'biz_date', p_biz_date, 'gross', p_gross,
    'withholding', v_wh, 'withholding_category', v_mode, 'net', p_gross - v_wh, 'warn', v_warn, 'replay', false,
    'settle_period', v_settle, 'carried_to', v_carry, 'kind', p_kind, 'withholding_kind', v_kind);   -- ★1 0158・★1 0172: +kind・★0188: +区分
end $function$;
revoke all on function public.daily_pay_issue(uuid, date, integer, uuid, text, numeric) from public, anon;
grant execute on function public.daily_pay_issue(uuid, date, integer, uuid, text, numeric) to authenticated, service_role;   -- 今の ACL と同じ（0250）

-- ⑥ daily_pay_cancel（0274 の本文の上・束 F Q5／Q6）
CREATE OR REPLACE FUNCTION public.daily_pay_cancel(p_id uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★4 0175（X13-I ⑤）: 日払い（精算・前払）の取消＝行を消さず cancelled_at／cancelled_by／cancel_reason を書く（控除の集計（collect.ts）は cancelled_at is null だけ読む＝P175）。
--   owner／自店 manager・控除する期（settle_period）の run が paid なら 'paid period'・★0274（133）finalized なら 'finalized period'・二重取消は 'already cancelled'・audit（reason 付き）
declare
  v_org    uuid := public.auth_org_id();
  v_role   text := public.auth_role();
  v_actor  uuid;
  v_row    record;
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if v_role is null or v_role not in ('owner','manager') then raise exception 'forbidden'; end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  if not found then raise exception 'forbidden'; end if;
  if p_reason is null or length(trim(p_reason)) not between 1 and 200 then raise exception 'reason required'; end if;
  select * into v_row from public.daily_pays d where d.id = p_id and d.org_id = v_org;
  if not found then raise exception 'not found'; end if;
  if v_role = 'manager' and v_row.store_id is distinct from public.auth_store_id() then raise exception 'forbidden'; end if;
  if v_row.cancelled_at is not null then raise exception 'already cancelled'; end if;
  if exists (select 1 from public.payroll_runs r where r.store_id = v_row.store_id
              and r.period = coalesce(v_row.settle_period, to_char(v_row.biz_date, 'YYYY-MM')) and r.status = 'paid') then
    raise exception 'paid period';
  end if;
  -- ★0274（裁定573-1・133）: 確定済み（finalized）で未払いの月の日払い・前払も断る＝確定は明細を凍結する（日払い済みの控除がそのまま残り、取り消しても明細は変わらない）。確定を解除してから取り消す
  if exists (select 1 from public.payroll_runs r where r.store_id = v_row.store_id
              and r.period = coalesce(v_row.settle_period, to_char(v_row.biz_date, 'YYYY-MM')) and r.status = 'finalized') then
    raise exception 'finalized period';
  end if;
  -- ★0291（裁定572-8・束 F Q5／Q6）: 源泉を引いた前払・前半分の行（kind 'advance'・withholding > 0）は、その源泉が入る月（払った日＝created_at の JST の月＝0269 の 249 と同じ）・区分の納付を記録済み（withholding_payments）なら断る。
  --   前半分（purpose 'first_half'）＝'first half tax paid'・前払＝'advance tax paid'。確定済みの月の前半分は上の 'finalized period'（0274）が先に断る＝planB1 の 'first half closed' は置かない（束 F Q5）。
  --   日次精算（kind 'settlement'）と源泉 0 の前払（0291 の前の行）は今までどおり（この塊に入らない＝249 の 1-C のまま）。
  if v_row.kind = 'advance' and coalesce(v_row.withholding, 0) > 0 and exists (
       select 1 from public.withholding_payments wp
        where wp.org_id = v_org and wp.target_month = to_char(v_row.created_at at time zone 'Asia/Tokyo', 'YYYY-MM')
          and wp.tax_category = case when v_row.withholding_kind = 'manual' then '雇用' when v_row.withholding_kind in ('hostess','other_204') then '委託' else v_row.withholding_category end) then
    if v_row.purpose = 'first_half' then raise exception 'first half tax paid'; else raise exception 'advance tax paid'; end if;
  end if;
  update public.daily_pays set cancelled_at = now(), cancelled_by = v_actor, cancel_reason = trim(p_reason) where id = p_id;
  perform public.audit_log_write('daily_pay_cancel', 'daily_pays:' || p_id::text,
    to_jsonb(v_row), (select to_jsonb(d) from public.daily_pays d where d.id = p_id), v_row.store_id, p_reason);
end $function$;
revoke execute on function public.daily_pay_cancel(uuid, text) from public, anon;
grant execute on function public.daily_pay_cancel(uuid, text) to authenticated, service_role;   -- 今の ACL と同じ（本番＝postgres／authenticated／service_role）

-- ⑦ withholding_monthly_summary（0269 の本文の上）
CREATE OR REPLACE FUNCTION public.withholding_monthly_summary()
 RETURNS TABLE(target_month text, tax_category text, headcount integer, gross_total bigint, withholding_total bigint, deadline date, paid_on date)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
begin
  -- ★0238（段ウ・#247・#248）: 集計に 3 つを足す＝(a) 給与（キャスト）の区分「給与」（manual）の人が「社員の控除」に手で入れた源泉所得税（employeeDeductions の kind income_tax）、
  --   (b) スタッフの給与の源泉（0237 で凍結した staff_labor_confirmed.withholding／manual は deductions の income_tax・支払い済み＝staff_labor_payments の paid_on の月）、
  --   (c) 紹介料の源泉（referral_payouts の status paid・withholding > 0・paid_at の JST の月＝外交員報酬＝報酬・料金）。
  --   区分（tax_category）は源泉の区分で分ける＝manual は「雇用」（給与の納付書）・hostess／other_204（旧 other_fee）は「委託」（報酬・料金の納付書）。区分の無い古い明細は今のまま taxMode。
  --   キャストの給与の月（支払済みにした日時の月）は変えない。
  -- ★0269（#249・税理士の答え 2026-12-02「原則として実際に支払った月で統一する。日払いだけ営業日基準とする現在の仕様は修正が必要」）:
  --   日次精算の源泉の月を、営業日（daily_pays.biz_date）の月から、支払った日（daily_pays.created_at＝発行の時刻）の JST の月に替える。ほかの塊・区分・人数・額・期限の式は変えない。
  -- ★0291（束 F・2026-12-08）: 日払いの塊に、源泉を引いた前払（kind 'advance'・purpose なし）と前半分の支払い（purpose 'first_half'）を足す（月＝払った日の JST の月・翌月 10 日）。
  --   月末の給与の源泉（明細の pay.withholding）は「月の式 − 前払で引いた源泉」（負もある）＝足すと月の合計。今の前払（源泉 0）は数えない。
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if v_role <> 'owner' then raise exception 'forbidden'; end if;

  return query
  select
    m.pay_month,
    m.cat,
    m.cnt,
    m.g,
    m.w,
    (to_date(m.pay_month || '-01', 'YYYY-MM-DD') + interval '1 month' + interval '9 days')::date,
    wp.paid_on
  from (
    select
      x.pay_month,
      x.cat,
      sum(x.n)::integer as cnt,
      coalesce(sum(x.gross), 0)::bigint as g,
      coalesce(sum(x.wh), 0)::bigint as w
    from (
      -- ★0201e ★8（税理士の回答 ③・相談役 11/11）: 月末の残り＝支払済みにした月（今のまま）＋日次精算で引いた源泉＝実際に日払いをした日（★0269: daily_pays.created_at の JST の日・旧 biz_date）の月
      select to_char(r.paid_at at time zone 'Asia/Tokyo', 'YYYY-MM') as pay_month,
             case when s.breakdown_json->'pay'->>'withholdingKind' = 'manual' then '雇用'   -- ★0238（#247）: 源泉の区分で分ける
                  when s.breakdown_json->'pay'->>'withholdingKind' in ('hostess','other_204','other_fee') then '委託'
                  else coalesce(s.breakdown_json->'pay'->>'taxMode', '(未凍結)') end as cat,
             1 as n,
             coalesce((s.breakdown_json->'pay'->>'gross')::bigint, 0) as gross,
             coalesce((s.breakdown_json->'pay'->>'withholding')::bigint, 0)
               + coalesce((select sum((e->>'amount')::bigint) from jsonb_array_elements(case when jsonb_typeof(s.breakdown_json->'pay'->'employeeDeductions') = 'array' then s.breakdown_json->'pay'->'employeeDeductions' else '[]'::jsonb end) e
                            where e->>'kind' = 'income_tax' and jsonb_typeof(e->'amount') = 'number'), 0) as wh   -- ★0238（#247）: 社員の控除の源泉所得税（手入力）
        from public.payslips s
        join public.payroll_runs r on r.id = s.run_id
       where r.org_id = v_org
         and r.status = 'paid'
      union all
      -- ★0201e ★8（相談役 11/12）: 日次精算の区分＝払った時点の区分（daily_pays.withholding_category・NOT NULL・daily_pay_issue が cast_tax_profiles.mode＝委託／雇用 を書く）＝後から区分を変えても動かない
      select to_char(d.created_at at time zone 'Asia/Tokyo', 'YYYY-MM'),   -- ★0269（#249）: 支払った日の JST の月（旧: to_char(d.biz_date, 'YYYY-MM')＝営業日の月）
             case when d.withholding_kind = 'manual' then '雇用'   -- ★0291（裁定571・575-1）: 前払・前半分の行は区分の写し（withholding_kind）で分ける＝明細と同じ分け方（日次精算の行は写しが無い＝今のまま）
                  when d.withholding_kind in ('hostess','other_204') then '委託'
                  else d.withholding_category end,
             0,
             0,
             coalesce(d.withholding, 0)::bigint
        from public.daily_pays d
       where d.org_id = v_org
         and d.kind in ('settlement','advance')   -- ★0291（裁定575-1・裁定571）: 前払と前半分で引いた源泉も、払った日（created_at の JST＝0269）の月に数える（源泉 0 の前払は下の柵で数えない＝今と同じ）
         and d.cancelled_at is null
         and coalesce(d.withholding, 0) > 0
      union all
      -- ★0238（#248 (b)）: スタッフの給与＝支払い済み（staff_labor_payments の paid_on の月）・0237 で凍結した区分と源泉（凍結の無い 0237 より前の行・区分 none は数えない）
      select to_char(p.paid_on, 'YYYY-MM'),
             case when c.withholding_kind = 'manual' then '雇用' else '委託' end,
             1,
             c.amount::bigint,
             case when c.withholding_kind = 'manual'
                  then coalesce((select sum((e->>'amount')::bigint) from jsonb_array_elements(c.deductions) e where e->>'kind' = 'income_tax' and jsonb_typeof(e->'amount') = 'number'), 0)
                  else coalesce(c.withholding, 0)::bigint end
        from public.staff_labor_confirmed c
        join public.staff_labor_payments p on p.store_id = c.store_id and p.period = c.period
       where c.org_id = v_org
         and c.withholding_kind in ('manual','hostess','other_204')
      union all
      -- ★0238（#248 (c)）: 紹介料の源泉（外交員報酬＝報酬・料金）＝支払った日時（paid_at）の JST の月
      select to_char(rp.paid_at at time zone 'Asia/Tokyo', 'YYYY-MM'),
             '委託',
             0,
             0,
             rp.withholding::bigint
        from public.referral_payouts rp
       where rp.org_id = v_org
         and rp.status = 'paid'
         and rp.paid_at is not null
         and coalesce(rp.withholding, 0) > 0
    ) x
    group by 1, 2
  ) m
  left join public.withholding_payments wp
    on wp.org_id = v_org
   and wp.target_month = m.pay_month
   and wp.tax_category = m.cat
  order by m.pay_month desc, m.cat;
end $function$;
revoke execute on function public.withholding_monthly_summary() from public, anon;
grant execute on function public.withholding_monthly_summary() to authenticated, service_role;   -- 今の ACL と同じ（本番＝postgres／authenticated／service_role）

commit;
