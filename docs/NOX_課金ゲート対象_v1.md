# NOX 課金ゲート対象 v1（正式収蔵版・2026-08-17）

正本規約: 本書が **段47（verify:nox-billing）の照合正本**。課金設計 v1.2 §4.5 と一対一で対応し、
mig0088（ゲート挿入87本）の適用範囲を定義する。作業台帳（docs/tmp/billing_gate_list_draft.md）から
昇格・内容は同一（下記 v1.2 表記は作業版の版番号を保持したもの）。

- 実装状況: mig0087（org_billing＋述語2本）・mig0088（対象87本へゲート挿入）とも dev 適用済み。
  live 実測＝`prosrc like '%billing locked%'` が **87**・`'%billing_writable_of%'` が **88**
  （87 ＋ `auth_org_billing_writable` 自身の本文1本）。
- ★**mig0089 追随（2026-08-18）**: `check_extension_add` 新設（manual 店の延長行＝金銭記録の作成・
  kiosk 腕あり・規則A形でゲート内蔵）→ **対象 88 本**へ改訂。live 実測＝'billing locked' **88**・
  'billing_writable_of' **89**。全数 = A 88 ＋ B 83 ＝ **171**（live pg_proc 171 定義と一致）。
- ★**mig0090 追随（2026-08-18）**: `check_set_people` 新設（開卓後の人数修正＝金銭記録の改変・
  kiosk 腕あり・規則A形でゲート内蔵）→ **対象 89 本**へ改訂。live 実測＝'billing locked' **89**・
  'billing_writable_of' **90**。全数 = A 89 ＋ B 83 ＝ **172**（live pg_proc 172 定義と一致）。
- ★**mig0091 追随（2026-08-18）**: `check_line_set_group` 新設（明細の会計分け付け替え＝金銭記録の
  改変・kiosk 腕あり・規則A形でゲート内蔵・グループは '^[A-F]$'）→ **対象 90 本**へ改訂。
  live 実測＝'billing locked' **90**・'billing_writable_of' **91**。全数 = A 90 ＋ B 83 ＝ **173**。
- ★**mig0095 追随（2026-08-19）**: `staffing_need_remove` 新設（バンド削除＝set_staffing_need と対称の
  設定系書込・kiosk 腕なし・ゲート内蔵）→ **対象 91 本**へ改訂。live 実測＝'billing locked' **91**・
  'billing_writable_of' **92**。全数 = A 91 ＋ B 83 ＝ **174**。
- ★**mig0096 追随（2026-08-19）**: `store_sales_target_set` 新設（月間売上目標の書込＝設定系・
  kiosk 腕なし・ゲート内蔵・null=削除）→ **対象 92 本**へ改訂。live 実測＝'billing locked' **92**・
  'billing_writable_of' **93**。全数 = A 92 ＋ B 83 ＝ **175**。★同 mig の読取集計3本
  （store_hourly_aggregate / store_category_aggregate / store_cohort_aggregate）は裁定 E8-6-7 で
  **非ゲート**（B(f) 相当）だが名簿への追補は未裁定＝下記 E 節の注記参照。
- ★**E8-6c 追補（2026-08-19・裁定 E8-6-9）**: 教訓20 の残差10本を B 名簿へ収載＝
  B(f) 39本化（mig0096 読取3本＋課金述語 billing_writable_of／zero-arg ラッパ auth_org_billing_writable）
  ＋B(k) 新設5本（0093 receivable_set_due・0094 の4本）→ **B 93 本**へ改訂。
  全数 = A 92 ＋ B 93 ＝ **185** ＝ live pg_proc 実列挙と一致。以後は verify:nox-billing の
  「live 全数 = 正本 A∪B」機械 assert が silent drift を赤にする（教訓21＝手動追補の腐りを構造排除）。
- ★**mig0099 追随（2026-08-20・R2-c）**: `receipt_issue`／`receipt_issue_void` 新設（領収書＝金銭受領証の
  発行・取消＝A4 へ・kiosk 腕なし・ゲート内蔵）→ **対象 94 本**へ改訂。live 実測＝'billing locked' **94**・
  'billing_writable_of' **95**。同 mig の `nox_receipt_public` は**非ゲート読取（anon 白名単1号・
  裁定 R2-11 改訂）＝B(f) へ同時追補**（裁定 E8-6-9 の運用どおり）→ B **94 本**。
  全数 = A 94 ＋ B 94 ＝ **188** ＝ live pg_proc 実列挙と一致（機械 assert が係留）。
- ★**mig0101/0102 追随（2026-08-21・SD シフト深部）**: 新 RPC **7本**を A5 へ収載＝
  `shift_period_set`／`shift_period_remove`／`shift_propose`／`shift_cast_confirm`／
  `shift_auto_apply`／`shift_auto_clear`／`shift_rules_set`（全て規則A形でゲート内蔵・kiosk 腕なし・
  `shift_set` は status 3値化の改修のみで**既収載**）→ **対象 101 本**へ改訂。
  ★設計書 §6 は「新6」だが**実測は新7**（period_remove を含む）＝実測を正とする（SD-2 の流儀）。
  live 実測＝'billing locked' **101**・'billing_writable_of' **102**。
  全数 = A 101 ＋ B 94 ＝ **195** ＝ live pg_proc 実列挙と一致（機械 assert が係留）。
- ★**mig0131 追随（2026-09-03・#54/#55/#56）**: 新 RPC **1本**を B(f) へ収載＝
  `pricing_categories_for_register`（STABLE 読取・非ゲート・kiosk 腕あり）。reorder/set_pricing_rule は
  再作成のみ＝本数不動。対象 **113 不変**・除外 **99→100**・全数 **212→213**。
  ★f0 実走の教訓21 assert が名簿漏れとして検知→収載した実例（6例目・0131 手貼りと f0 並走で検知）。
- ★**mig0132 追随（2026-09-04・裁定113）**: 新関数 **1本**を B(f) へ収載＝`biz_date_of`（営業日 date ヘルパー・
  STABLE definer・**クライアント grant なし＝内部呼び専用**・非ゲート・`biz_minutes_of` の鏡像）。check_close は
  再作成のみ＝本数不動。対象 **113 不変**・除外 **100→101**・全数 **213→214**。
  ★「grant なしの内部関数は名簿対象外」の想定は誤り＝assert は live pg_proc 全数と A∪B の照合（教訓21・**7例目**）。
- ★**mig0148 追随（2026-09-18・裁定272）**: 新 RPC **4本**＝ゲート内蔵 3 本を A へ（`check_add_referral`→A1[K]・`set_cast_norm_self`→A7・
  `set_store_receivable_policy`→A8）・非ゲート 1 本を B(e) へ（`payroll_carryover_sync`＝前期 payslip の adjustOverflow を carryover 行へ upsert／削除する繰越消費＝給与の清算・
  owner∨manager 自店・draft のみ）。`set_product`／`product_bulk_insert`（白名単 +food/other）／`check_group_due`（referral 除外・内部専用）は CREATE OR REPLACE のみ＝名前不変で本数不動。
  対象 **125→128**・除外 **116→117**・全数 **241→245**。★教訓21 トリップワイヤの先回り収載（mig 手貼りと同一レーンで名簿＋pin を同時更新・dev 適用済み 9/18 11:1x JST）。
- ★**mig0151 追随（2026-09-24・裁定287／289）**: 新 RPC **3本**＝ゲート内蔵 2 本を A へ（`set_cast_guarantee`→A7・`staff_shift_cancel`→A8）・非ゲート読取 1 本を B(f) へ
  （`shift_open_periods_mine`＝cast 本人の自店 open 期間 3 列・書込なし・名簿 B(f)＝裁定287-2）。`set_store_profile`（白名単 +slide_apply）は CREATE OR REPLACE のみ＝名前不変で本数不動。
  対象 **128→130**・除外 **118→119**・全数 **246→249**（live 実測 2026-09-24 14:00＝総数 249・'billing locked' 130）。
- ★**mig0154 追随（2026-09-24・裁定294／295）**: 新関数 **5本**＝ゲート内蔵 4 本を A へ（`punch_correction_request`／`punch_correction_decide`／`punch_correction_ack`→A5・`set_cast_employment`→A10）・
  内部専用 1 本を B(a) へ（`punch_correction_apply`＝承認済み申請を punches へ写すヘルパー・4 ロール revoke）。`set_cast_plan`（白名単 +3）・`payroll_adjustment_add`（8→11 引数・旧署名 DROP）・
  `set_store_profile`（白名単 +settlement_presets）・`payroll_finalize`（calc_period_* を写す）は CREATE OR REPLACE のみ＝名前不変で本数不動。
  対象 **130→134**・除外 **119→120**・全数 **249→254**（live 実測 2026-09-24 18:35＝総数 254・'billing locked' 134）。
- ★**mig0152 追随（2026-09-25・裁定298／299）**: 新関数 **7本**＝ゲート内蔵 6 本を A へ（`check_referral_set`[K]／`check_referral_remove`[K]→A1・`set_referrer`→A8・
  `referral_payout_pay`／`referral_payouts_pay_bulk`／`referral_payouts_unpaid`→A4）・内部専用 1 本を B(a) へ（`referral_recalc`＝紹介料の現在値を更新するヘルパー・4 ロール revoke）。
  `check_add_referral`（0148）は **drop**＝A1 から除去。改稿 7 本（会計の group due／recalc／close／void／merge・日報 close・デモ reset）は CREATE OR REPLACE のみ＝名前不変で本数不動。
  対象 **134→139**・除外 **120→121**・全数 **254→260**（live 実測 2026-09-25 12:2x＝総数 260・'billing locked' 139）。
- ★**mig0157 追随（2026-09-25・裁定302／304）**: 新関数 **2本**＝`adv_issue_bulk`／`transport_issue_bulk` を A4 へ（adv_issue／transport_issue の検査部を写経＝'billing locked' を持つ・件ごと idem・1 tx）。
  列追加 2（advances.idem_key／transport.idem_key）＋ partial unique 2 は本数非関与。既存 4 本（adv_issue／adv_cancel／transport_issue／transport_cancel）は不触＝md5 不変。
  対象 **139→141**・除外 **121 不変**・全数 **260→262**（live 実測 2026-09-25 16:46＝A-0／A 検証 ALL OK）。
- ★**mig0153 追随（2026-09-25・裁定305／307）**: 新関数 **6本**＝ゲート内蔵 4 本を A1 へ（`check_customer_add`／`check_customer_remove`／`check_line_set_customer`・`bottle_keep_out`[K]）・読取 2 本を B(f) へ（`check_customer_names`／`customer_sales_summary`＝ゲート行なし・裁定307-1）。
  改稿 9 本（check_open／check_merge／check_close／set_comp_plan／set_cast_plan／set_store_profile／demo_org_reset／bottle_keep_register／bottle_keep_update）は名前不変で本数不動（register 7→9 引数・update 6→7 引数・set_comp_plan 19→22 引数＝旧署名 drop）。
  新表 check_customers（authenticated=SELECT のみ）・列追加 10・kind CHECK +'keep_out' は本数非関与。
  対象 **141→145**・除外 **121→123**・全数 **262→268**（live 実測 2026-09-25 18:5x＝A-0／A 検証 ALL OK・'billing locked' 145）。
- ★**mig0155 追随（2026-09-28・裁定309-1〜5・10／309 追補1）**: 新関数 **6本**＝全て非ゲート＝`audit_purge`（service_role 専用・7 年保持の削除＋記録）を B(a) へ・
  `kiosk_check_keeps`／`cast_mynumber_discard_candidates`／`customer_anonymize_candidates`（STABLE 読取）を B(f) へ・`cast_mynumber_discard`／`customer_anonymize`（法定履行の書込・ゲート行なし）を
  **新区分 B(m)「非ゲート書込・法定履行」**へ（309 追補1 (b)）。`referral_payouts_unpaid` はゲート行 1 行を除去して **A4→B(f)**（307-1／309-5）。
  改稿 3 本（`check_pay`＝ar_policy_ok 結線・`set_store_profile`＝白名単 +ar_enabled・`ar_policy_ok`＝本体差替）は名前不変で本数不動。列追加 3（cast_sensitive）・stores.settings_json.ar_enabled 全店 true は本数非関与。
  対象 **145→144**・除外 **123→130**・全数 **268→274**（live 実測 2026-09-28 13:38＝総数 274・'billing locked' 144・md5 12 本一致）。
- ★**mig0156 追随（2026-09-28・裁定309-6〜9／309 追補2・起票84／85）**: 新関数 **9本**＝ゲート内蔵 1 本を A4 へ（`daily_pay_issue`＝日払いの支払＝金銭発行・'billing locked' あり）・
  非ゲート書込 2 本を B(e) へ（`payroll_run_deduction_override_set`／`payroll_run_deduction_override_clear`＝run 別控除上書き＝給与の清算・payroll_adjustment 同型）・
  読取 5 本を B(f) へ（`daily_pays_of_run`／`payroll_run_deduction_overrides_of`／`okuri_today_summary`／`advances_open_balance`／`cast_mynumber_discard_status`＝STABLE・非ゲート）・
  内部 1 本を B(a) へ（`okuri_default_of`＝送り既定の純ヘルパー・4 ロール revoke）。改稿 4 本（`punch_self`／`punch_proxy`／`kiosk_punch`＝+p_okuri・旧 3 引数署名 drop／`kiosk_register_state`＝'ar_enabled'）は名前不変で本数不動。
  新表 2（daily_pays 12 列／payroll_run_deduction_overrides 10 列・authenticated=SELECT のみ）・punches.okuri は本数非関与。`get_cast_mynumber_masked` は不触（309 追補2 (f)）。
  対象 **144→145**・除外 **130→138**・全数 **274→283**（live 実測 2026-09-28 15:54＝総数 283・'billing locked' 145・md5 13 本一致）。
- ★**mig0158 追随（2026-09-29・裁定312／315／316／317／319＋追補1・起票87）**: 新関数 **5本**＝ゲート内蔵 3 本を A へ（`transport_issue_self`／`kiosk_transport_issue`＝送り実費の発行＝金銭発行＝A4・
  `payroll_attention_resolve`＝確定後の打刻修正の要対応を解決済みにする運用の書込＝A8・いずれも 'billing locked' あり）・読取 2 本を B(f) へ（`payroll_attentions_of`／`kiosk_punch_state`＝STABLE・非ゲート）。
  改稿 11 本（`adv_issue`／`adv_issue_bulk`／`daily_pay_issue`／`daily_pays_of_run`／`punch_correction_request`／`punch_correction_decide`／`punch_correction_apply`／`payroll_finalize`／`set_store_profile`／`kiosk_register_state`／`bottle_keep_register`）は名前不変で本数不動。
  新表 1（payroll_attentions 10 列・authenticated=SELECT のみ・policy 1）・列 3（daily_pays.settle_period／bottle_keeps.check_line_id／transport.created_by の null 可）は本数非関与。
  ★`kiosk_transport_issue` のゲート行は引数が端末の org（v_device.org_id）＝verify:nox-billing の「挿入行の形」（v_org／auth_org_id() の 2 種）に当たらない＝形の pin は 147・ゲート済み 148（起票91＝0159 で v_org 形へ）。
  md5 控え（先頭 8 桁・docs/tmp/0158_post_full.json＝live 読取 2026-09-29T09:32:12.796Z から機械生成）: payroll_attentions_of 04d88b37・payroll_attention_resolve 01b27881・transport_issue_self 2eebb64f・kiosk_transport_issue 76412c7e・kiosk_punch_state 48300293。
  対象 **145→148**・除外 **138→140**・全数 **283→288**（live 実測 2026-09-29＝総数 288・'billing locked' 148・md5 16 本一致）。
- ★**mig0159 追随（2026-09-30・裁定324＋追補1〜3・起票89／91／92）**: 新関数 **2本**＝ゲート内蔵 1 本を A8 へ（`set_store_pay_time_basis`＝勤務時間の計算基準の店設定・owner／manager 自店・'billing locked' あり）・
  非ゲート 1 本を B(e) へ（`payroll_shortfall_sync`＝不就労控除の同期＝給与は過去労働の清算・payroll_carryover_sync と同列＝324 追補3-1）。
  改稿 3 本（`customer_register`＝staff 分岐に can_register／`kiosk_transport_issue`＝ゲート行を v_org 形（起票91 解消）／`demo_org_reset`＝c_wipe／c_load に 3 表）は名前不変で本数不動。
  表 79 不変（payroll_adjustments +biz_date・source_ck +'shortfall'・shortfall_ck・部分 unique shortfall_uidx）。'billing locked' 148→149・挿入行の形 147→149（規約外 0 本）・述語参照 149→150。
  md5 控え（先頭 8 桁・docs/tmp/0159_post_live.json＝live 読取 2026-09-30T04:54:05.478Z から機械生成）: set_store_pay_time_basis 7b8e7fb1・payroll_shortfall_sync 0cc27ae4・customer_register e165599a・kiosk_transport_issue 08c5dbc3・demo_org_reset 7b6070a6。
  対象 **148→149**・除外 **140→141**・全数 **288→290**（live 実測 2026-09-30＝総数 290・'billing locked' 149・md5 5 本一致）。
- ★**mig0160 追随（2026-09-30・裁定326＋追補1・2・起票95／96）**: 新関数 **7本**＝ゲート内蔵 6 本を A へ（`set_cast_quota`／`set_store_mine_settings`／`staff_pattern_disable`／`staff_pattern_enable`＝A8 店設定・`reservation_request`／`reservation_decide`＝A3 予約）・
  非ゲート 1 本を B(f) へ（`notice_mark_read`＝cast セルフの既読・書込は自分の既読行だけ＝326 追補1-6）。削除 1 本＝A7 の `set_cast_norm_self`（cast の自己設定は 326-3 で廃止＝drop）。
  改稿 5 本（`shift_wish_submit`＝4 引数（p_kind default 'work'・旧 3 引数は drop）／`shift_wish_decide`／`shift_auto_apply`＝'off' の wish を拒否／`staff_pattern_effective`＝disabled_from／`demo_org_reset`＝c_wipe／c_load +2 表）は名前不変で本数不動。
  新表 2（cast_quotas 11 列／cast_notice_reads 5 列・authenticated=SELECT のみ・policy 1）・列 +6（reservations +4／shift_wishes +kind／staff_shift_patterns +disabled_from）は本数非関与。
  md5 控え（先頭 8 桁・docs/tmp/0160_post_live.json＝live 読取 2026-09-30T07:15:51.139Z から機械生成）: set_cast_quota 1987d03d・set_store_mine_settings 5aaecb0f・staff_pattern_disable cb1d4a34・staff_pattern_enable e768f710・reservation_request f0c51a0a・reservation_decide a0088416・notice_mark_read b1329e24。
  対象 **149→154**・除外 **141→142**・全数 **290→296**（live 実測 2026-09-30＝総数 296・'billing locked' 154・md5 12 本一致）。
- ★**mig0161 追随（2026-09-30・裁定327＋追補1）**: 新関数 **1本**＝内部専用を B(a) へ（`punch_seq_check`＝打刻の順序検査（'already in'／'already out'／'no open punch'）と前営業日以前の未閉鎖 in の注意行 'open_punch'・4 ロール revoke で authenticated／service_role とも実行不可）。
  改稿 4 本（`punch_self`／`punch_proxy`／`kiosk_punch`＝insert 直前に順序検査 1 行・`payroll_attentions_of`＝run 未作成時に積んだ open_punch を期間で拾う）は名前不変で本数不動。payroll_attentions の run_id null 可・kind CHECK 2 値・部分 unique は本数非関与。
  md5 控え（先頭 8 桁・docs/tmp/0161_post_live.json＝live 読取 2026-09-30T08:26:03Z から機械生成）: punch_seq_check f5fd8b84・punch_self 952f18a4・punch_proxy a760e1a4・kiosk_punch 5a1d5f10・payroll_attentions_of 3721bf4e。
  対象 **154 不変**・除外 **142→143**・全数 **296→297**（live 実測 2026-09-30＝総数 297・'billing locked' 154・md5 5 本一致）。
- ★**mig0162 追随（2026-10-01・裁定329／326 追補7-6・329 追補1）**: 新関数 **5本**＝全て非ゲートを B(a) へ（写真 3 本＝`set_user_photo_updated_at`（スタッフ写真の打刻・owner∨manager 自店∨本人）／`clear_cast_photo`／`clear_user_photo`（photo_updated_at の null 戻し・実体削除は client から delete policy 経由）＝写真は課金ゲート外（0065 の set_cast_photo_updated_at と同区分）・契約確認 2 本＝`cast_contract_ack_needed`／`cast_contract_ack_self`（cast セルフ・店の contract_ack ON と contract_ack_rev が有るときだけ・冪等））。
  改稿 2 本（`set_store_mine_settings`＝contract_ack の OFF→ON で contract_ack_rev＝clock_timestamp() を併せて保存・白名単 8 不変／`demo_org_reset`＝c_wipe／c_load に cast_contract_acks）は名前不変で本数不動。新表 1（cast_contract_acks 5 列・authenticated=SELECT のみ・policy 1）・users.photo_updated_at・storage policy 4 本（delete 新設）は本数非関与。
  md5 控え（先頭 8 桁・docs/tmp/0162_post_live.json＝live 読取 2026-10-01T05:54:02Z から機械生成）: set_user_photo_updated_at 97a3da84・clear_cast_photo 22c0d2b2・clear_user_photo 372b28e5・cast_contract_ack_needed a7b2ca2f・cast_contract_ack_self e9dc61dd・set_store_mine_settings 09595c7e・demo_org_reset a4bd6a18。
  対象 **154 不変**・除外 **143→148**・全数 **297→302**（live 実測 2026-10-01＝総数 302・'billing locked' 154・md5 7 本一致）。
- ★**mig0163 追随（2026-10-08・裁定328 追補1・便 D1-6・便 P163 で収載）**: 新関数 **1本**＝非ゲートを B(a) へ（`demo_entries_purge`＝デモ入場ログ demo_entries の 30 日 purge・service_role 専用の grant 型＝audit_purge 0155 と同型・pg_cron 'nox-demo-entries-purge' から呼ぶ）。
  改稿なし（demo_org_reset a4bd6a18／audit_purge f2946b95 不触）。新表 1（demo_entries 7 列・RLS 有効・policy 0・anon／authenticated grant 0・service_role の INSERT／SELECT のみ）・拡張 2（pg_cron／pg_net）・cron.job 8 本（Vault 参照）は本数非関与。
  md5 控え（先頭 8 桁・docs/tmp/0163_0164_post_live.json＝live 読取 2026-10-08T02:20:44Z から機械生成）: demo_entries_purge fdc33bb7・demo_org_reset a4bd6a18・audit_purge f2946b95。
  対象 **154 不変**・除外 **148→149**・全数 **302→303**（live 実測 2026-10-08＝総数 303・'billing locked' 154・述語参照 155・md5 3 本一致）。
- ★**mig0164 追随（2026-10-08・裁定331 C 5 項目＋裁定334・334 追補1・便 P163 で収載）**: 新関数 **0本**。改稿 1 本（`set_store_profile`＝白名単 +7 列側＝invoice_registered_on／pay_day／tax_inclusive_display／use_vip／use_counter／payment_methods／punch_methods・型検査・cash は常に true・打刻は 1 つ以上・before/after 監査・owner 限定と課金ゲートは不変）は名前不変で本数不動。stores +7 列（既定付き・CHECK 3 本）は本数非関与。
  md5 控え（同上）: set_store_profile 4f2e9f82→**2e7b4963**・demo_org_reset a4bd6a18。
- ★**mig0173／0174 追随（2026-10-16 便 M173 起草／本番適用 2026-10-16 15:27（0173）・15:30（0174）JST（Agoora 手貼り・verify_0173_0174.sql 31 行 ok）／便 P173 で収載）**: 新関数 **3本**＝ゲート内蔵 1 本を A1 へ（`check_set_ext_rule`[K]＝自動延長後の延長パターン切替＝checks.ext_min／ext_fee／ext_unit を ext_menu_snap の別パターンへ・確定済み延長ブロックを新単価で引き直し・kiosk 腕あり・課金ゲート・監査＝裁定385 追補）・非ゲート 2 本を B へ（`kiosk_staff_list`＝打刻端末（purpose 'punch'）から自店の manager／staff と当営業日の最後の打刻・STABLE 読取＝B(d)／`staff_punch`＝打刻端末からのスタッフ打刻（staff_pin の crypt 照合・ロック閾値＝店設定・順序検査・staff_punches 書込・audit_logs 直 insert）＝B(c)）。改稿 27 本（0173: check_group_due 3 引数・pricing_resolve_core・set_pricing_rule 17 引数・check_open・check_time_charge_apply・check_set_people・set_store_profile 白名単 +5・report_can_close・daily_report_reclose・cash_diff_approve・daily_report_close・kiosk_login・kiosk_operator_list・staff_pin_status・set_staff_pin・daily_report_aggregate・bottle_keep_register 10 引数・check_line_set_customer 3 引数・check_close・check_void・customer_summary +pending_bottles・check_pay 8 引数・cast_sales_aggregate／0174: comp_plan_slide_check・set_penalty_config 17 引数・set_comp_plan 30 引数・demo_org_reset）＝ゲートの有無は不変。
  md5 控え（先頭 8 桁・docs/demo/verify_0173_0174.sql の pin＝live 読取 2026-10-16）: 0173 24 本＝check_group_due 5c667792・pricing_resolve_core 4779acc3・set_pricing_rule d41e22d9・check_open 82dfd091・check_time_charge_apply 8305089f・check_set_people 1f6b9fd8・set_store_profile 45012c75・report_can_close 12b4ad7a・daily_report_reclose a140f36c・cash_diff_approve 12810b5f・daily_report_close f599bd09・kiosk_login 90ab95a4・kiosk_operator_list e9c868bf・staff_pin_status ba37ee08・set_staff_pin 3888295f・daily_report_aggregate ca2dd22d・bottle_keep_register 6cce7d77・check_line_set_customer 644cd7ba・check_close f94dc8c3・check_void 4eb77409・customer_summary c83aa2af・check_pay c11691b8・cast_sales_aggregate 34a0bf1e・check_set_ext_rule 02b145a6／0174 6 本＝comp_plan_slide_check 8aedb6d7・set_penalty_config d6c05607・set_comp_plan 21afb3f5・demo_org_reset 3cdf7a30・kiosk_staff_list 53e9d7a7・staff_punch 250c61b0。対象 **159→160**・除外 **152→154**・全数 **311→314**（live 実測 2026-10-16＝総数 314・'billing locked' 160・述語参照 161・形 160・kiosk 腕 20）。
- ★**mig0172 追随（2026-10-15 便 GV-B W-11 起草／本番適用 2026-10-16 10:25 JST（Agoora 手貼り・検証 12 項目すべて期待値）／便 P172 で収載）**: 新関数 **3本**＝ゲート内蔵 1 本を A10 へ（`set_cast_dependents_form`＝扶養控除等申告書（雇用の甲／乙）・owner∨manager 自店・税区分の行が先・課金ゲート・監査）・非ゲート 2 本を B へ（`terms_accept`＝店舗向け規約の同意記録・owner のみ・冪等・billing lock を見ない＝開通前の同意＝B(m)／`terms_accepted_version_ok`＝現行版の同意の有無（デモ org は常に true）・STABLE・読取＝B(f)）。改稿 5 本（`daily_pay_issue`＝5 引数 p_kind settlement／advance・`daily_pays_of_run`＝戻りに kind 別 3 列・`set_store_profile`＝白名単 +3（settlement_cycle／mid_pay／shift_auto_confirm_hours）・`staff_create`＝7 引数 p_tel／p_line_id・`staff_update_profile`＝4 引数）は名前不変で本数不動（旧 overload は drop）。表 +4（terms_acceptances／staff_contracts／staff_punches／staff_payroll_runs＝authenticated SELECT のみ・RLS select 1 本）・列 +5。
  md5 控え（先頭 8 桁・live 読取 2026-10-16＝docs/tmp/q1016_p172_q0.mjs）: daily_pay_issue 7e9d29d0→**94f989f9**・daily_pays_of_run b81e8659→**37ff6ed0**・set_store_profile 2e7b4963→**67e96c04**・staff_create e69adbe4→**8c2fef04**・staff_update_profile f6633371→**b710ebae**。対象 **158→159**・除外 **150→152**・全数 **308→311**（live 実測 2026-10-16＝総数 311・'billing locked' 159・述語参照 160・形 159）。
- ★**mig0171 追随（2026-10-14・便 N1013b 起草／便 V1014 再起草／本番適用 2026-10-14（時刻は Agoora 記入待ち・Success 表示のみ）・便 DM-1 の f0 で収載）**: 新関数 **2本**＝ゲート内蔵 1 本を A8 へ（`set_store_norm_axes`＝ノルマの採用軸・owner∨manager 自店・課金ゲート・監査）・読取 1 本を B(f) へ（`get_cast_sales_rank`＝売上軸の順位・cast は自分の 1 行だけ・STABLE・非ゲート）。改稿 1 本（`set_comp_plan`＝29 引数・末尾 p_norm_days／dohan／sales／shimei_target default null・25 引数版 drop・名前不変で本数不動）。列 +4（comp_plans.norm_*_target integer null）は本数非関与。
  md5 控え（先頭 8 桁・live 読取 2026-10-14＝docs/tmp/q1014_p171_q0.mjs）: set_comp_plan 1cddaa0e→**4fa34575**。対象 **157→158**・除外 **149→150**・全数 **306→308**（live 実測 2026-10-14＝総数 308・'billing locked' 158）。
- ★**mig0169 追随（2026-10-09・便 P168 起草／便 P169 で収載・本番適用 2026-10-13 11:34 JST）**: 新関数 **1本**＝ゲート内蔵を A1 へ（`check_nomination_rate_apply`＝裁定341 場内→本指名の切替記録を消す＝既出のドリンクも本指名の率・owner∨manager 自店・open のみ・課金ゲート・監査）。改稿 2 本（`check_set_nominations`＝場内→本指名の遷移で prev_kind／kind_changed_at を記録・`check_close`＝行の created_at < kind_changed_at なら旧区分で unit4 キーと pt）は名前不変で本数不動・ACL 不変。列 +2（check_nominations.prev_kind text null＋CHECK／kind_changed_at timestamptz null）は本数非関与。
  md5 控え（先頭 8 桁・live 読取 2026-10-13＝docs/tmp/q1013_p0_0169c.mjs）: check_set_nominations 1dbd13ca→**97dd24bb**・check_close 3f4e73b5→**69cf2a19**・check_nomination_rate_apply **84f6f80e**・不触 set_comp_plan 3ebd1624／set_cast_shift_request_mode ee7f7243。
  対象 **156→157**・除外 **149 不変**・全数 **305→306**（live 実測 2026-10-13＝総数 306・'billing locked' 157・述語参照 158・形 157）。
- ★**mig0168 追随（2026-10-09・便 X-13d-2b 起草／便 P168 で収載）**: 新関数 **0本**。改稿 1 本（`set_comp_plan`＝23 引数・末尾 p_slide_period text default 'daily'・22 引数版 drop・名前不変で本数不動・ゲート行の形 auth_org_id() 不変）。列 +1（comp_plans.slide_period text not null default 'daily'＋CHECK）は本数非関与。
  md5 控え（先頭 8 桁・live 読取 2026-10-09＝便 P168 proof）: set_comp_plan 3fdd6e81→**3ebd1624**。対象 **156 不変**・除外 149 不変・全数 **305 不変**（'billing locked' 156・述語参照 157・形 156）。
- ★**mig0167 追随（2026-10-09・便 X-13d-2a 起草／便 P167 で収載）**: 新関数 **1本**＝ゲート内蔵を A10 へ（`set_cast_shift_request_mode`＝裁定337 シフト希望の方式のキャスト個別上書き・owner ∨ manager 自店・課金ゲート・監査）。列 +1（casts.shift_request_mode text null＋CHECK）は本数非関与。改稿なし。
  md5 控え（先頭 8 桁・live 読取 2026-10-09＝docs/tmp/q1009_p167.mjs）: set_cast_shift_request_mode **ee7f7243**・不触 set_comp_plan 3fdd6e81／demo_org_reset a4bd6a18／cast_sales_aggregate e232dac8／set_product_track_stock 594c5e98。
  対象 **155→156**・除外 **149 不変**・全数 **304→305**（live 実測 2026-10-09＝総数 305・'billing locked' 156・述語参照 157・形 156）。
- ★**mig0166 追随（2026-10-08・便 X-13a 起草／便 P166 で収載）**: 新関数 **1本**＝ゲート内蔵を A6 へ（`set_product_track_stock`＝商品の「在庫を管理する」の切替・owner∨manager 自店・課金ゲート・監査）。列 +1（products.track_stock boolean not null default true）は本数非関与。改稿なし。
  md5 控え（先頭 8 桁・docs/tmp/0166_post_live.json＝live 読取 2026-10-08T08:48:32Z）: set_product_track_stock **594c5e98**・不触 set_product／demo_org_reset a4bd6a18／cast_sales_aggregate e232dac8。
  対象 **154→155**・除外 **149 不変**・全数 **303→304**（live 実測 2026-10-08＝総数 304・'billing locked' 155・述語参照 156・形 155）。
  対象 **154 不変**・除外 **149 不変**・全数 **303 不変**（live 実測 2026-10-08＝総数 303・'billing locked' 154・述語参照 155）。
- ★**mig0146 追随（2026-09-15・裁定258）**: 新 RPC **2本**を B(e) へ収載＝`payroll_adjustment_add`／`payroll_adjustment_delete`（run 別調整控除の入力・owner∨manager 自店・
  ゲート行（'billing locked'）を持たない＝給与は過去労働の清算で非ゲート。A に載せると対象→live assert が赤になる・dev 適用済み 9/15 14:4x）。
  対象 **125 不変**・除外 **114→116**・全数 **239→241**。★教訓21 トリップワイヤが f0 実走（本日 2 走目・段47-1 liveOnly=2）で検知→収載（8例目）。
- ★**mig0145 追随（2026-09-14・裁定255）**: 新 RPC **1本**を A6 へ収載＝`seat_reorder`（席の並べ替え 1..N 再採番＝既存 reorder 4 本と同契約・
  owner∨manager 自店・規則A形でゲート内蔵（`billing_writable_of(public.auth_org_id())`）・kiosk 腕なし・dev 適用済み 9/14 18:09）。
  対象 **124→125**・除外 **114 不変**・全数 **238→239**。★教訓21 トリップワイヤの先回り収載（mig 収蔵と同一レーンで名簿＋pin を同時更新）。
- ★**mig0144 追随（2026-09-14・店舗設定 setter mig（小））**: 新 RPC **1本**を A8 へ収載＝`set_store_profile`
  （店舗設定の統合 setter＝白名単 8 キーの patch 型・owner 限定・規則A形でゲート内蔵（`billing_writable_of(v_org)`）・
  kiosk 腕なし・dev 適用済み＝本文一字一致を 9/14 に機械照合）。対象 **123→124**・除外 **114 不変**・全数 **237→238**。
  ★教訓21 トリップワイヤの先回り収載（mig 収蔵と同一レーンで名簿＋verify:nox-billing の 4 pin を同時更新）。
- ★**mig0127 追随（2026-09-02・裁定116-1）**: 新 RPC **1本**を A6 へ収載＝`set_pricing_category`
  （料金区分の upsert・唯一の書込経路・規則A形でゲート内蔵・kiosk 腕なし）。対象 **112→113**・
  全数 **211→212**（pricing_categories 器＋pricing_rules.category_id 列は本数非関与）。
  ★教訓21 トリップワイヤの**先回り収載**（v23 恒久注意#2＝f0 実走検知を待たず名簿と pin を同時更新）。
- ★**mig0126 追随（2026-09-02・裁定114）**: 新 RPC **1本**を A5 へ収載＝`shift_confirm_bulk`
  （planned/proposed→confirmed 一括・shift_propose 相似の raise 型・上限62・規則A形でゲート内蔵・
  kiosk 腕なし）。対象 **111→112**・全数 **210→211**。★この +1 も f0 実走の教訓21 assert
  （live 全数=A∪B）が名簿漏れとして検知→収載した実例（5例目）。
- ★**mig0125 追随（2026-09-02・裁定112）**: 新 RPC **3本**を A5 へ収載＝`cast_unavailable_set`／
  `cast_unavailable_remove`（出勤不可の事前宣言＝shift_set 同型の owner/manager 書込・ゲート内蔵）／
  `shift_bulk_set_daily`（日別時刻の一括・スキップ返却型・ゲート内蔵・kiosk 腕なし）。
  読取 `cast_unavailable_list`（STABLE・非ゲート）は **B(f) へ同時追補**（E8-6-9 運用）。
  `shift_set` は 6→7引数化（p_override_reason・名前不変＝本数不動・旧署名 DROP 済み）。
  対象 **108→111**・除外 **98→99**・全数 **206→210**。
- ★**mig0122 追随（2026-09-01・裁定109）**: 新 RPC **1本**を A10 へ収載＝`set_cast_profile`
  （源氏名・入店日の更新・`billing_writable_of` ゲート内蔵・owner=org 全店/manager=自店）。
  対象 **107→108**・全数 **205→206**。
- ★**mig0115 追随（2026-08-28・C1 §6-3）**: 新 RPC **1本**を A7 へ収載＝`set_comp_component`
  （ゲート内蔵）。`set_comp_plan` は 14→16引数化（名前不変＝本数不動・旧署名 DROP 済み）。
  対象 **106→107**・全数 **202→203**。
- ★**mig0113 追随（2026-08-28・C3/C4 挙動段）**: 新設 `check_tax_round`（内部ヘルパー・非ゲート）を
  B の内部関数群へ収載。除外 **95→96**・全数 **201→202**。★この漏れは f0 の教訓21 assert
  （live 全数=A∪B）が実走で検知した＝仕組みが機能した実例。
- ★**mig0112 追随（2026-08-28・C3/C4 §6-3）**: 新 RPC **1本**を A8 へ収載＝`set_store_tax_config`
  （税設定4分離＋card_surcharge・ゲート内蔵・裁定90）。`set_pricing_rule` は 13→14引数化（名前不変＝
  本数不動・旧署名 DROP 済み）。対象 **105→106**・全数 **200→201**。
- ★**mig0108 追随（2026-08-27・M-11b）**: `set_store_pin_policy` を A8（ゲート済み）へ、
  `staff_pin_status` を B(f)（読取・非ゲート）へ収載。対象 **104→105**・全数 **198→200**。
- ★**mig0106 追随（2026-08-27・M-9 A1）**: 新 RPC **1本**を A8 へ収載＝`set_store_biz_cutoff`
  （営業日切替時刻・`billing_writable_of` ゲートあり）。対象 **103→104**・全数 **197→198**。
- ★**mig0103 追随（2026-08-24・SC シフト作成 v3）**: 新 RPC **2本**を A5 へ収載＝
  `shift_bulk_set`（複数日一括 planned/manual）／`shift_remove`（個別削除・confirmed は attendance
  無しのみ・wish は pending 復元）。**ともに規則A形でゲート内蔵・kiosk 腕なし**→ **対象 103 本**へ改訂。
  改修5本（period_set/set/wish_submit/wish_decide/auto_apply）は**既収載 or B(i) 据え置き**＝
  wish_submit は 0103 後もゲート無し（事実記録＝B(i) のまま・open 期間ガードは課金と無関係）。
  全数 = A 103 ＋ B 94 ＝ **197** ＝ live pg_proc 実列挙と一致（機械 assert が係留）。

## 作業版ヘッダ（v1.2・履歴として保持）

★**live 突合 完了（2026-08-17 02:22 UTC 採取・SUPABASE_DB_URL 直結）**
- orgs / stores の DDL・制約・index・RLS・grants ＝ **backup 2026-07-27 と差分ゼロ**（機械 diff）。
- pg_proc 実列挙 = **170 定義／170 名（overload ゼロ）**。v1.1 母集団 169 との差分2件を本 v1.2 で是正:
  1. **set_cast_photo_updated_at（mig0065）が母集団から欠落**していた（0065 は backup 採取 2026-07-27 より後に適用＝
     補完を 0066 起点にしたための取りこぼし）→ B(j) へ仕分け。
  2. product_stock_totals の「(x2) overload」注記は誤り＝**live は1定義**（0079 は同一シグネチャの
     CREATE OR REPLACE＝role parity supersede であって overload ではない）→ B(f) の注記を訂正。
- 是正後の全数 = **A 87 ＋ B 83 ＝ 170**（live と一致・保留ゼロ）。

★**判定原理（裁定固定・迷ったらこの2行に還元する）**
- **除外** = 清算・事実記録・セキュリティ・給与前提
- **対象** = 新規営業・拡大・金銭記録の作成改変

- 母集団 = docs/tmp/rpc_inventory.txt（**live pg_proc 直読・2026-08-17 採取・170 定義**）。
  v1.1 までの backup ベース暫定母集団（169）は本 v1.2 で live 実体に置き換え済み。
- 挿入仕様 = 課金設計 v1.1 §4（read-only 失効／入口 RPC 冒頭・v_org 確定直後・auth ガードの後）。
- 補助基準（v1 起案時・裁定で維持）: B-補1=専用縮退 RPC（*_deactivate）は除外（セキュリティ）／B-補2=kiosk_login/logout は除外（打刻導線）／A-補1=汎用 set_*（is_active トグル内包）は対象。
- ★付随裁定: **open のまま失効を跨いだ伝票の check_pay / check_close もゲート対象**（read-only の徹底＝失効中は決済・是正とも不能・閲覧のみ。writable 復帰後に処理する）。

## A. 対象（104本）— 冒頭に `if not public.billing_writable_of(v_org) then raise exception 'billing locked'`

### A1. レジ・会計（26本・[K]=kiosk 腕あり＝v_org 直渡しで挿入）
**check_merge**（mig0138＋0139＝open 伝票 2 枚→1 枚の統合・owner∨manager 自店・課金ゲート＋flag reopen_flow＋理由必須・kiosk 腕なし・C層③＝裁定 C③-6〜8） /
check_open[K] / check_add_line[K] / check_remove_line[K] / check_add_seat[K] / check_remove_seat[K] /
check_move_seat[K] / check_set_nominations[K] / check_time_charge_apply[K] / check_shimei_add[K] /
check_dohan_add[K] / check_pay[K] / check_close[K] / **check_void**（裁定D1＝金銭記録の改変） /
**check_nomination_rate_apply**（mig0169＝場内→本指名の切替記録（prev_kind／kind_changed_at）を消す＝この伝票の既出ドリンクも本指名の率・owner∨manager 自店・open のみ・課金ゲート内蔵（v_org 形）・監査 note「指名切替に伴う率変更」・記録なしは no-op・kiosk 腕なし・裁定341） /
approval_request / approval_direct / approval_decide / bottle_keep_register[K] / **check_set_ext_rule[K]**（mig0173＝自動延長後の延長パターン切替・確定ブロックの差額引き直し・裁定385 追補） /
**check_customer_add / check_customer_remove / check_line_set_customer**（mig0153＝伝票の顧客の付け外し（position・remove は行の注文者を null に戻し checks.customer_id を追従）・注文行の顧客（'not on check'）・check_open と同じ腕・kiosk 腕なし・裁定305-1〜3／307-3） /
**bottle_keep_out[K]**（mig0153＝キープ出し＝kind 'keep_out'・¥0・バック 0・在庫不変・冪等（check_lines.idem_key）・last_used_at 更新・kiosk 腕あり・裁定305-5／305-7） /
**check_extension_add[K]**（mig0089 新設＝manual 店の延長行の作成・ゲートは mig 本文に内蔵） /
**check_set_people[K]**（mig0090 新設＝開卓後の人数修正・ゲートは mig 本文に内蔵） /
**check_line_set_group[K]**（mig0091 新設＝会計分けの付け替え・ゲートは mig 本文に内蔵） /
**check_referral_set[K]**（mig0152 新設＝伝票への紹介の付与（1 伝票 1 紹介・method 4 値・value＝bp／円・burden 2 値）・会計行追加の冒頭〜role 判定を逐語＝kiosk 腕あり・
ゲート内蔵・idem＝同キー再送は既存行を返す・'exists'／'bad referrer'／'inactive referrer'／'no people'・裁定298-3／299-1） /
**check_referral_remove[K]**（mig0152 新設＝伝票の紹介の取消・会計行削除の骨格を逐語（'has payments'・'not open'）＋ 'frozen'・裁定298-3／299-4）
（0148 の check_add_referral は mig0152 で drop＝裁定280-1・298-2）

### A2. ドリンク申告（4本）
drink_claim_submit / drink_claim_submit_proxy / drink_claim_decide /
**drink_claim_void**（裁定D2＝金銭記録（バック申告）の改変）

### A3. 予約（6本）
reservation_create / reservation_update / reservation_set_status / reservation_to_check /
**reservation_request**（mig0160＝cast 本人の指名・同伴の予約申請＝自店・自分の担当客のみ・status 'pending'・ゲート内蔵（reservation_create と同区分）・裁定326-4／追補1-1・5／追補2-3） /
**reservation_decide**（mig0160＝申請の承認（'booked'）／却下（'rejected'＋理由）・owner∨manager 自店∨staff can_crm・pending 以外 'not pending'・ゲート内蔵・裁定326-4）

### A4. 金銭発行・取消（15本）
adv_issue / transport_issue / incentive_publish /
**adv_issue_bulk / transport_issue_bulk**（mig0157＝一括発行・p_items jsonb・件ごと idem＝md5(p_idem_key‖cast_id)・同キー再送は既存 id・'duplicate cast'（裁定304-1）・1 tx で部分成功なし・owner∨manager 自店・裁定302／304・写経で 'billing locked' を持つ） /
**adv_cancel / transport_cancel / incentive_cancel**（裁定D3＝金銭記録の改変。BANZEN de-escalation 前例より判定原理を優先）/
**receipt_issue / receipt_issue_void**（mig0099＝領収書の発行・取消＝金銭受領証の作成/改変・R2-9/R2-10・E8-6） /
**referral_payout_pay**（mig0152＝紹介料の支払確定 1 件・paid_via 2 値・源泉は支払時に確定（外交員報酬＝支払月の累計で差分計上）・冪等・owner∨manager 自店・裁定298-6／7） /
**referral_payouts_pay_bulk**（mig0152＝同 一括・1 tx で部分成功なし・派生 idem・裁定298-6／299-5） /
**daily_pay_issue**（mig0156＝日払いの支払＝金銭発行・owner∨manager 自店・源泉は月次と同式を日数 1 で（委託 floor(max(0, 額−5,000)×10.21%)・雇用 0＋warn）・paid period・冪等・ゲート内蔵・裁定309-6／309 追補2 (c)）
**transport_issue_self**（mig0158＝退勤直後の送り実費の本人発行＝金額は店設定の送りベース額（サーバ側で決定）・打刻 1 件につき 1 回（idem は打刻 id から派生）・cast 本人のみ・ゲート内蔵・裁定317／319） /
**kiosk_transport_issue**（mig0158＝同 打刻端末から・端末の腕のみ・端末で打った退勤打刻のみ・打刻から 10 分以内（'punch expired'）・created_by は cast の user（無ければ null）・ゲート内蔵（引数は端末の org）・裁定317／319 追補1）
（未払一覧の読取 RPC は mig0152 で A4 に載っていたが 0152 の写経の名残＝裁定307-1／309-5・mig0155 でゲート行を除去し B(f) へ移動）

### A5. シフト（17本＋0154 の 3 本・owner/manager の確定系＋SD 深部＝設計 v1.1 §4 文言修正・SD 設計書 §3）
shift_set / shift_wish_decide / set_staffing_need /
**staffing_need_remove**（mig0095 新設＝バンド削除・ゲートは mig 本文に内蔵）/
**shift_period_set / shift_period_remove / shift_propose / shift_auto_apply / shift_auto_clear /
shift_rules_set**（mig0102 新設＝SD 深部の owner/manager 系6本・ゲート内蔵）/
**shift_cast_confirm**（mig0102 新設＝★cast 本人の proposed→confirmed 一方向・cast 初の shifts 書込 RPC）/
**shift_bulk_set / shift_remove**（mig0103 新設＝SC シフト作成 v3・一括作成と個別削除・ゲート内蔵・kiosk 腕なし）/
**cast_unavailable_set / cast_unavailable_remove / shift_bulk_set_daily**（mig0125 新設＝裁定112・
出勤不可の事前宣言2本と日別時刻一括＝いずれも規則A形でゲート内蔵・kiosk 腕なし・shift_set は
7引数化のみで既収載）/
**shift_confirm_bulk**（mig0126 新設＝裁定114・planned/proposed→confirmed 一括・上限62・ゲート内蔵・kiosk 腕なし）
※shift_cast_confirm は書込ゆえゲート対象＝失効中は確認も止まる。希望提出（B(i) の事実記録2本）とは性質が異なる。

**punch_correction_request** / **punch_correction_decide** / **punch_correction_ack**（mig0154＝打刻の修正申請・決裁・本人確認＝cast 本人／staff 本人／owner∨manager 自店。owner／manager の申請は同 tx で approved・
確定は punches の update／insert／delete（B(a) の内部ヘルパー経由）・'period finalized'／'reason required'・ack は本人のみ（decided 行）・ゲート内蔵・監査 6 引数形・裁定294-1〜4／295）

### A6. 商品・料金マスタ（15本）
set_product / set_product_active / set_product_category / product_category_reorder / product_bulk_insert /
**seat_reorder**（mig0145＝席の並べ替え 1..N 再採番・owner∨manager 自店・課金ゲート・監査 seat_reorder・kiosk 腕なし・裁定255） /
product_reorder / product_stock_add / set_seat / set_pricing_rule / delete_pricing_rule /
pricing_rule_reorder / set_store_pricing / set_store_time_pricing /
**set_pricing_category**（mig0127 新設＝裁定116-1・料金区分の upsert＝唯一の書込経路・停止=is_active false・ゲート内蔵・kiosk 腕なし） /
**set_product_track_stock**（mig0166＝便 X-13a／P166・商品の「在庫を管理する」の切替＝products.track_stock・owner∨manager 自店・cast／他店 forbidden・同値は no-op・監査 set_product_track_stock・規則A形 v_org・kiosk 腕なし・2026-10-08）

### A7. 待遇・報酬マスタ（12本）
set_cast_rank / set_cast_rank_of / cast_rank_reorder / delete_cast_rank / set_comp_plan / set_cast_plan /
set_cast_norm / set_custom_back_def / set_deduction / set_penalty_config / set_store_norm_config /
**set_comp_component**（mig0115＝comp_plan_components の唯一の書き手・owner のみ・ゲート内蔵・裁定86） /
（set_cast_norm_self＝mig0148 の cast 自己設定は mig0160（裁定326-3／追補1-2）で drop＝名簿から除去・cast_norms 表と set_cast_norm は不変）
**set_cast_guarantee**（mig0151＝期限つきの保証時給＝cast_plan の現在行 C を割って保証行（overrides_json に base／guarantee=true）と戻し行を作る・owner∨manager 自店・
ゲート内蔵・監査 set_cast_guarantee・'guarantee exists' は重なり OR 後続の予定＝裁定287-3／289-6）

### A8. 店設定・日報運用（31本）
**report_reopen**（mig0138＝日報の締め解除・owner∨manager 自店∨staff∧can_reopen・理由必須・監査 report_reopen・C層③＝裁定 C③-1） /
**cash_diff_approve**（mig0138＝現金差異の承認・owner∨manager∨staff∧can_close・理由必須・監査 cash_diff_approve・C層③＝裁定 C③-4／18） /
set_store_okuri_base / set_store_okuri_mode / set_store_business_hours / set_store_receipt_profile /
set_store_cast_register / set_cast_register / set_printer_config / set_cast_pin / set_staff_pin /
**set_store_profile**（mig0144＝店舗設定の統合 setter・白名単 8 キー（name／short／ext_shimei_enabled／dohan_auto_hon／store_code／display_name／show_open_status／shift_cast_confirm）の patch 型・owner 限定・課金ゲート・監査 set_store_profile・kiosk 腕なし・裁定245-1／N3／N4(b) の setter） /
**store_sales_target_set**（mig0096＝月間売上目標・null=削除・E8-6） /
**set_store_biz_cutoff**（mig0106＝営業日切替時刻・owner 限定・裁定82／起票#14） /
**set_store_pin_policy**（mig0108＝PIN ロック閾値・owner 限定・起票#31） /
**set_store_tax_config**（mig0112＝税設定4分離＋card_surcharge・owner∨manager 自店・裁定90） /
**flag_set**（mig0135＝機能フラグの upsert・org 既定と店舗上書きの二層・owner 限定・課金ゲート・監査 action flag_toggle・理由は任意・C層①＝裁定182） /
**staff_pattern_set** / **staff_pattern_delete** / **staff_deadline_set**（mig0136＋0137＝黒服の勤務パターン枠と締切＝effective_from 型の店設定・owner∨manager 自店・flag gate の直後に課金ゲート＝裁定233） /
**staff_shift_propose** / **staff_shift_override** / **staff_shift_confirm**（mig0136＋0137＝黒服シフト行の作成・時刻上書き・確定・owner∨manager 自店・課金ゲート＝裁定233。cast の A5 と同列だが店設定と同じ mig のため A8 に置く） /
**set_referrer**（mig0152＝紹介者マスタの upsert・external／staff・withholding_category 3 値（none／salesperson／employee）・is_active・同名重複は許す・owner∨manager 自店・ゲート内蔵・裁定280-2／292-3／298-5） /
**set_store_receivable_policy**（mig0148＝stores.receivable_policy 実列の setter・CHECK 3 値（disabled／customer_only／cast_liability_allowed）・
okuri_mode setter の骨格逐語・owner 限定・ゲート内蔵・監査 set_store_receivable_policy・裁定272-5） /
**staff_shift_cancel**（mig0151＝黒服シフト行の取消＝delete・proposed は理由不要・confirmed は 'reason required'・過去日 'biz_date_past'・不在 'not_found'・
owner∨manager 自店判定（0137 のヘルパー）・flag gate の直後に課金ゲート・監査 before 行全体／after null＝裁定287-1／289-1・教訓90＝説明文に他の関数名を裸で書かない）
**payroll_attention_resolve**（mig0158＝確定済み・支払済み期の打刻修正で立った要対応を解決済みにする・理由必須・owner∨manager 自店・凍結給与は動かさない・ゲート内蔵・監査あり・裁定315）
**set_store_pay_time_basis**（mig0159＝勤務時間の計算基準（'punch'＝実打刻／'shift'＝確定シフトどおり）の店設定・'next'＝次の暦月の 1 日から・'now'＝給与 run が無い店だけ即時・owner∨manager 自店・ゲート内蔵・裁定324-1／324-5／追補2-1・追補3-1）
**set_cast_quota**（mig0160＝キャスト別・月別のノルマ 4 項目（本指名・場内・同伴・売上・NULL 可）の upsert・owner∨manager 自店・'bad cast'／'bad month'／'bad quota'・ゲート内蔵・裁定326-3／追補1-2） /
**set_store_mine_settings**（mig0160＝/mine の店設定 8 キー（payslip_visibility／drink_claim／punch_correction_request／ranking／ranking_show_others／reservation_request／shift_request_mode／contract_ack）の白名単＋enum 検証＝settings_json に merge・owner∨manager 自店・ゲート内蔵・裁定326-1／326-7／追補1-4・起票96） /
**staff_pattern_disable / staff_pattern_enable**（mig0160＝スタッフの枠マスタの無効化（disabled_from）と解除・owner∨manager 自店（スタッフシフトの管理権限ヘルパー＝0137 で判定）・過去日 'effective_from_past'・ゲート内蔵・起票95／裁定326 追補2-2・5）

### A9. 顧客・告知（6本）
customer_register / customer_update / customer_assign_cast / notice_create / notice_update / notice_delete

### A10. スタッフ・キャスト管理（13本＋0154 の 1 本）
staff_create / staff_change_role / staff_update_profile / staff_transfer_store / staff_reactivate /
set_staff_perms / cast_create / cast_invite / **cast_rejoin**（裁定D8＝復帰は拡大操作。leave とは割る） /
trial_register / trial_update / trial_hire / trial_reject /
**set_cast_profile**（mig0122＝源氏名・入店日の更新・ゲート内蔵・裁定109）
**set_cast_shift_request_mode**（mig0167＝裁定337 シフト希望の方式のキャスト個別上書き（null＝店の既定に従う／shift／off_only）・owner ∨ manager 自店・ゲート内蔵・監査・便 P167）
（cast_create は [R] 判定だが実体は cast_create_apply（service）へ委譲する書込入口＝対象）

**set_cast_employment**（mig0154＝雇用区分（委託／雇用）の変更＝owner のみ・p_valid_from は給与期の初日（月初）かつ最後に確定した期の翌日以降（'period finalized'）・casts.employment_valid_from・過去分は付け替えない・ゲート内蔵・監査 5 引数・裁定294-9／295-6）

**set_cast_dependents_form**（mig0172＝扶養控除等申告書の提出（雇用の甲欄／乙欄＝dependents_form／_on）・owner∨manager 自店・cast_tax_profiles の行が先（'no tax profile'）・p_submitted は明示 boolean（原則7）・ゲート内蔵・監査・裁定349）

**set_store_norm_axes**（mig0171＝ノルマの採用軸（settings_json.norm_axes＝{days,dohan,sales,shimei} boolean・欠損＝ON）の店設定・owner ∨ manager 自店・4 キー boolean 以外は拒否・ゲート内蔵・監査・GV-2／裁定347 追補1・本番適用 2026-10-14）

### A11. デバイス（1本）
kiosk_provision（新規 kiosk の追加＝拡大操作）

### A11. 0175 v2／0176（21本・2026-10-26 本番適用・便 ON-1 で収載・規則A形でゲート内蔵・kiosk 腕なし）
- 0175 v2（12本）: availability_set・cast_rate_history_add・comp_plan_ext_set・daily_pay_cancel・owner_transfer・plan_event_bonus_set・plan_norm_tier_set・plan_rate_band_set・set_cast_kind・set_membership_role・set_pricing_rule_vip・set_store_invoice_profile
- 0175 v2（BZ-R 398／399・3本）: staff_payroll_run_set_status・store_wifi_add・store_wifi_remove
- 0176（6本）: line_bind_token_create・notice_create_targets・set_store_line_config・shift_period_needs_set・staff_contract_set・staff_invite_create
（対象 160→**181**・live 実測＝'billing locked' **181**・述語参照 182）

### A12. 0180／0183／0186（4本・2026-10-27 本番適用・手貼り 0180〜0186 の締めで収載・規則A形でゲート内蔵・kiosk 腕なし）
- 0180: set_cast_okuri_tier
- 0183: reservation_request_guest
- 0186: flag_unset・set_store_special_day
（対象 181→**185**・live 実測＝'billing locked' **185**・述語参照 186）

### A13. 0187（1本・2026-10-29 本番適用・便 2 で収載・規則A形でゲート内蔵・kiosk 腕なし）
- 0187: remove_store_special_day（★set_store_special_day と揃えた＝B(p) から移動・0186 締めの候補）
（対象 185→**186**・live 実測＝'billing locked' **186**・述語参照 187）

### A14. 0190（2本・2026-10-30 本番適用（12:08 事故適用＝受け入れ）・0190 のフラグ true 便で収載・規則A形でゲート内蔵・kiosk 腕なし）
- 0190 M-29 ⑦: kiosk_reactivate（無効化した端末を有効に戻す＝上限 3 台）・kiosk_delete（無効化済みの端末を削除）
（対象 186→**188**・live 実測＝'billing locked' **188**・述語参照 189・挿入行の形 188。0190 の改稿 33 本（check_* 25＋approval 2＋入口 4＋退店 2）と set_store_profile／check_remove_line は名前不変で本数不動）

### A15. 0192（7本・2026-11-02 本番適用（Agoora 手貼り・verify 45 行一致）・0192 のフラグ true 便で収載・規則A形でゲート内蔵・kiosk 腕なし）
- 0192 ★1 スタッフ勤怠: staff_attendance_set（日別の修正・区分）・staff_attendance_confirm（月の確定／解除）
- 0192 M-38 退勤の取消: punch_cancel_out（キャスト）・staff_punch_cancel_out（スタッフ）
- 0192 M-39 PIN ロックの解除: staff_pin_unlock・cast_pin_unlock
- 0192 M-34 未発行キャストの基本の働き方: availability_set_cast
（対象 188→**195**・live 実測＝'billing locked' **195**・述語参照 196・挿入行の形 195。0192 の改稿 19 本（kiosk の helper 2＋RPC 12＋上限 2・set_store_profile・availability_set／availability_list）は名前不変で本数不変）

### A16. 0193（3本・2026-11-04 本番適用（Agoora 手貼り・2 回目で Success・verify 30 行一致）・0193 のフラグ true 便で収載・規則A形でゲート内蔵・kiosk 腕なし）
- 0193 ★2 個人情報: set_cast_sensitive_ext（キャストの住所・電話・口座）・set_staff_sensitive（スタッフの機密）
- 0193 ★3 肩書: set_membership_title
（対象 195→**198**・live 実測＝'billing locked' **198**・述語参照 199・挿入行の形 198。0193 の改稿 12 本（プリンタ 3・端末 3・staff_attendance_confirm・get_cast_sensitive・get_cast_mynumber_masked・set_membership_role・staff_deactivate・staff_punch）は名前不変で本数不変）

### A17. 0195（3本・2026-11-05 本番適用（Agoora 手貼り・本文 1 回 Run・verify 21 行一致）・0195 のフラグ true 便で収載・規則A形でゲート内蔵・cast_day_deductions_set は kiosk 腕あり＝v_org 直渡し）
- 0195 ★2 日ごとの控除（裁定447 差し替え版）: cast_day_deductions_set（その日の控除の on／off＝管理者／自店の店長／kiosk 腕＝操作担当あり）
- 0195 ★3 キャスト別の適用（裁定447 ④）: deduction_rule_cast_set（使う／使わない・額の上書き）
- 0195 ★5 固定手当の複数行（M-80 追記②）: staff_allowances_set（全行置換・管理者＝org 内／自店の店長＝staff）
（対象 198→**201**・live 実測＝'billing locked' **201**・述語参照 202・挿入行の形 201。0195 の作り直し 2 本（set_deduction＝10 引数・staff_attendance_confirm＝±0）は名前不変で本数不変）

### A18. 0197（1本・2026-11-06 本番適用（Agoora 手貼り・本文 Success・verify 17 行一致）・0197 のフラグ true 便で収載・規則A形でゲート内蔵・kiosk 腕なし）
- 0197 ★2 今日だけ許可（裁定455 の 5）: register_day_grant_set（店長以上・自店・cast／staff（membership）・その営業日か翌営業日・取消は行の delete・audit 'register_day_grant'）
（対象 201→**202**・live 実測＝'billing locked' **202**。0197 の作り直し 2 本（set_store_profile＝白名単 +3 キー・on_duty_of＝punch_mode='store' の分岐）は名前不変で本数不変・表 +1 register_day_grants＝全数 418→**419**）

### A19. 0198（1 本・2026-11-09 本番適用（Agoora 手貼り・本文 Success・verify 22 行一致）・0198 のフラグ true 便で収載・規則A形でゲート内蔵・kiosk 腕なし）
- 0198 ★3 返済（裁定458 ④）: cast_loan_repay（店長以上・open の行・残額まで・現金の返済＝deducted_amount・冒頭に課金ゲート）
（対象 202→**203**・live 実測＝'billing locked' **203**。貸付の発行の RPC（B(x) に収載）は前借りの発行 RPC（A・ゲート内蔵）を呼ぶ＝自身にはゲートを書かない（二重にしない）。0198 の作り直し 4 本（待遇プラン＝33 引数・デモ reset＝wipe 6 表・今日の控除＝cast 経路 forbidden＋staff・キオスク打刻＝操作担当ゲート）は名前不変で本数不変・新設の読取（店が付けた今日の控除の見え方）は B(x) へ・view 2＝全数 419→**422**）

### A20. 0200（2 本・2026-11-10 本番適用（Agoora 手貼り・検証 32 行一致）・0200 のフラグ true 便で収載・規則A形でゲート内蔵・kiosk 腕なし）
- 0200 ★6 スタッフ給与の支払い済み（裁定471）: staff_labor_mark_paid（店長以上・確定済みの月だけ・冪等キー・冒頭に課金の述語）
- 0200 ★6 支払い済みの取消（裁定471）: staff_labor_unmark_paid（店長以上・冒頭に課金の述語）
（対象 203→**204**＝+2・0200 で店のレジ使用の setter（A8）を drop＝−1 → 名簿の行は残すが live に無いので数えない＝live 実測＝'billing locked' **204**。0200 の作り直し（お知らせ 3 本・勤怠の確定・デモの reset・出勤の柵・領収書・キープ・店舗設定・キャストのレジの判定 2 本・会計の 8 本）は名前不変で本数不動）


### A21. 0201（1 本・2026-11-11 本番適用（Agoora 手貼り・検証 17 行一致）・0201 のフラグ true 便で収載・規則A形でゲート内蔵・kiosk 腕なし）
- 0201 ★7 店長の打刻の許可（裁定474）: set_store_manager_punch（オーナーだけ・冒頭に課金の述語）
（対象 204→**205**・live 実測＝billing locked の関数 **205**）

### A22. 0201c／0201e（4 本・2026-11-12 本番適用（Agoora 手貼り・0201c 検証 12 行一致・0201e 検証 12 行一致）・0201c／h／e のフラグ便で収載・規則A形でゲート内蔵・kiosk 腕なし）
- 0201c 体入の条件（裁定484）: set_cast_trial（個人の上書き・店長以上）・cast_trial_decide（本採用／見送り）
- 0201c 商品とカテゴリの既定（M-146）: set_product_category_defaults
- 0201e 締めの許可（裁定481）: set_cast_close（キャストの日報の締めの許可・店長以上）
（対象 205→**209**・live 実測＝billing locked の関数 **209**）

### A23. 0201i（1 本・2026-11-13 本番適用（Agoora 手貼り・検証 18 行一致）・規則A形でゲート内蔵）
- 0201i お知らせの出欠の設定（裁定486）: notice_set_rsvp（店長以上・notice_create と同じ 'billing locked'）
（対象 209→**210**・live 実測＝billing locked の関数 **210**）

### A24. 0201d（1 本・2026-11-13 本番適用（Agoora 手貼り・検証 18 行一致）・規則A形でゲート内蔵）
- 0201d 当日の臨時営業の登録（裁定478）: register_special_open（owner／自店の manager／店の端末の操作者が店長以上・set_store_special_day と同じ 'billing locked'）
（対象 210→**211**・live 実測＝billing locked の関数 **211**）

### A25. 0201q（1 本・2026-11-18 16:53 本番適用（Agoora 手貼り・検証 11 行一致）・規則A形でゲート内蔵）
- 0201q LINE の公開してよい値の追加（相談役 ②）: set_store_line_extra（owner／自店 manager・set_store_line_config と同じ 'billing locked'）
（対象 211→**212**・live 実測＝billing locked の関数 **212**）

### A26. 0203 版 4（4 本・2026-11-24 11:21:19 本番適用（Agoora が認めて CC が適用・検証 18 行とも期待値）・規則A形でゲート内蔵）
- 0203 2 号店の段 1・段 2: set_org_pay_day（会社の支払日・owner）／store_copy_settings（1 店目から写す・owner）／notice_create_at／notice_create_targets_at（店を指定してお知らせ）＝どれも冒頭の二重防御の後に課金の述語で 'billing locked'（A25 と同じ形）
（対象 212→**216**・live 実測＝billing locked の関数 **216**）

### A27. 0208（1 本・2026-11-25 本番適用（Agoora が認めて CC が適用）・規則A形でゲート内蔵）
- 0208 ランクの既定の出勤の時刻: set_cast_rank_shift_time（owner／自店の manager・ランクの書込と同じ柵）＝冒頭の二重防御の後に課金の述語で 'billing locked'（A 形）
（対象 216→**217**・live 実測＝billing locked の関数 **217**）

### A28. 0211（2 本・2026-11-25 11:13:41 本番適用（Agoora が認めて CC が適用・検証 19 行とも期待値）・規則A形でゲート内蔵）
- 0211 スタッフの招待の続き: staff_invite_reissue（出し直し・前のリンクは無効・1 日 5 回）／staff_invite_mail_note（メールの結果の監査）＝冒頭の二重防御の後に課金の述語で 'billing locked'（A 形）
（対象 217→**219**・live 実測＝billing locked の関数 **219**）

### A29. 0213（1 本・2026-11-25 本番適用（Agoora が認めて CC が適用）・規則A形でゲート内蔵）
- 0213 勤務時間の丸めの履歴: set_punch_round（オーナーだけ・同意の版）＝冒頭の二重防御の後に課金の述語で 'billing locked'（A 形）
（対象 219→**220**・live 実測＝billing locked の関数 **220**）
### A30. 0214 版 2（2 本・2026-11-25 19:48:14 本番適用（相談役 11/25 の便 G3・CC が適用・検証 27 行とも期待値）・規則A形でゲート内蔵）
- 0214 休憩の打刻: set_break_punch（オーナーだけ・店の設定「休憩の打刻を使う」）／break_set（店の直し＝休憩の行の入れ替え・終了必須・理由必須）＝冒頭の二重防御の後に課金の述語で 'billing locked'（A 形）
### A31. 0210 版 3（3 本・2026-11-25 22:39:22 本番適用（相談役 11/25 の便 H1・CC が適用・検証 37 行とも期待値）・規則A形でゲート内蔵）
- 0210 ホストの初回料金: set_pricing_category_first（区分の初回の印）／set_pricing_rule_first（セットの行の税・サ込みと時間で終わり）＝オーナーと自店の店長／check_set_time_end（時間で終わりの卓を延長に切り替える・店長以上）＝冒頭の二重防御の後に課金の述語で 'billing locked'（A 形）
（対象 222→**225**・live 実測＝billing locked の関数 **225**）
### A32. 0217（1 本・2026-11-26 14:42:01 本番適用（相談役 11/26 の便 L1・CC が適用・検証 7 行とも期待値）・規則A形でゲート内蔵）
- 0217 延長指名料の額（起票167）: set_ext_shimei_fee（店で一律の 1 つ・オーナーと自店の店長）＝冒頭の二重防御の後に課金の述語で 'billing locked'（A 形）
（対象 225→**226**・全数 524→**525**・live 実測＝billing locked の関数 **226**）

### A33. 0274（1 本・束 P・66・裁定573-3・当てる前の下書き＝合図の後に当てた日時を足す・規則A形でゲート内蔵）
- 0274 待遇プランの複製（66）: comp_plan_duplicate（オーナーだけ・列ごとと子の表 4 つを写す）＝冒頭の二重防御の後に課金の述語で 'billing locked'（A 形）。daily_pay_cancel（133）は作り直しだけ＝名前不変で本数不動
（対象 226→**227**・全数 536→**537**（0273 の後）・live 実測＝billing locked の関数 **227** の見込み）

### A34. 0275（1 本・束 D・裁定569・当てる前の下書き＝合図の後に当てた日時を足す・規則A形でゲート内蔵）
- 0275 シフトの期間の公開（569-10）: shift_period_publish（公開の唯一の道・一度公開した日時を書く）＝冒頭の二重防御の後に課金の述語で 'billing locked'（A 形）。
※ shift_period_set・shift_wish_submit・shift_open_periods_mine は作り直しだけ＝名前不変で本数不動（★12/6：検査が名前を拾わないよう注記の行に分けた）
（対象 227→**228**・全数 537→**539**（0273・0274 の後・0275 は A +1・B +1）・live 実測＝billing locked の関数 **228** の見込み）

### A35. 0280（2 本・束 E・延長指名 ③・当てる前の下書き＝合図の後に当てた日時を足す・規則A形でゲート内蔵）

- check_ext_cancel
- check_ext_correct

### A36. 0281（2 本・束 E・裁定583 途中で帰る・当てる前の下書き・規則A形でゲート内蔵）

- check_leave_share
- check_leave_record

### A37. 0283（3 本・束 E-2・始まりの時刻の直し・人数の決め・当てる前の下書き・規則A形でゲート内蔵）

- check_people_join
- check_line_set_qty
- check_set_started_at

### A38. 0284（1 本・束 E-2・卓の終わりの予定）

- check_set_end_at

### A39. 0285（2 本・束 E-2・居続けた分と答え）

- check_overstay_add
- check_overstay_settle

### A40. 0291（1 本・束 F・裁定571 月 2 回払い B-1・当てる前の下書き・規則A形でゲート内蔵＝billing_writable_of(v_org)・service_role だけ）

- first_half_pay_issue_bulk

### A41. 0292（6 本・束 T・起票168＝出勤の時刻の段・当てる前の下書き＝合図の後に当てた日時を足す・規則A形でゲート内蔵）

- shift_tier_set
- shift_tier_remove
- shift_tier_assign
- shift_tier_exclude_set
- shift_tier_run_now
- shift_tier_realign

### A42. 0293（1 本・束 T・裁定579 シフトの時間・当てる前の下書き・規則A形でゲート内蔵）

- set_store_shift_hours

### A43. 0314（1 本・門 7・2026-12-12 15:20:47 に CC が適用（相談役 12/12 15:20 の合図・検証 5 行とも ok）・規則A形でゲート内蔵＝B(bf) から移した）

- AI の質問箱の問いの前に回数を取る（org の柵の直後に課金の柵の 1 行）: help_ai_take

（対象 246→**247**・除外は B(bf) −1・B(bg) +1 で 329 のまま・全数 575→**576**（0313 ＋1）・live 実測＝billing locked の関数 **247**）

### A44. 0355（2 本・便 11・2026-12-17 18:10:23 に CC が適用（相談役 12/17 18:08 の合図・台本の検証 8 本と役の検証 4 塊とも期待値）・規則A形でゲート内蔵）

- シフトの外す・相談の印を書く: shift_plan_marks_set
- 印を見て確定する（同じ日の出勤の希望を採用して結ぶ）: shift_plan_confirm

（対象 246→**248**・除外は 338 のまま・全数 584→**586**（0354 は数を変えない・0355 ＋2）・live 実測＝billing locked の関数 **248**）

### A45. 0351（1 本・次の便・2026-12-18 に CC が適用（相談役 12/18 16:24 の合図）・規則A形でゲート内蔵）

- 日ごとの必要人数の上書きを書く: set_staffing_need_day

（対象 248→**249**・除外は 338 のまま・全数 586→**587**（0356 は shift_remove の作り直し＝数を変えない・0351 ＋1）・live 実測＝billing locked の関数 **249**）

### A46. 0357（1 本・便 B・2026-12-21 16:22:56 に CC が適用（相談役 12/21 13:58 の条件つきの合図・台本の検証 11 本が期待値）・規則A形でゲート内蔵）

- 人数の行を会計で分ける: check_line_split

（対象 249→**250**・除外は B(bk) +1 で 339・全数 587→**589**・live 実測＝billing locked の関数 **250**。作り直した 10 本は名前が変わらないので数は動かない）

## B. 除外（99本）

### B(a) 構造除外＝authenticated 実行不可（service/内部・28本）→ ゲート不要（B7 回避型(1)）
approval_apply / ar_policy_ok / audit_log_write / audit_log_write_service / cast_create_apply / **advance_withholding_step**（0291＝束 F・裁定575-1 前払の源泉の式・内部専用 4 ロール revoke・書かない純計算） /
cast_sales_aggregate / check_group_due / check_recalc / check_round_amount / **nom_unit4_key** / **nom_type_summary**（mig0119＝R-2b 補助・IMMUTABLE/STABLE の純ヘルパー・4者 revoke＝呼び出し元の公開 RPC が二重防御済み＝原則8 の check_round_amount 型） / **check_tax_round**（mig0113＝税丸め・IMMUTABLE・4者 revoke 済＝教訓43） / comp_plan_slide_check /
consent_ok / daily_report_aggregate / get_cast_mynumber / payroll_finalize / payroll_mark_paid /
payroll_reopen / print_claim / print_result / stock_on_check_line / stock_on_check_void /
pricing_resolve_core / drink_claims_guard_line_update / drink_claims_on_line_delete /
demo_org_reset（mig0149＝裁定273／276〜279・公開デモ org の録画再生リセット＝wipe→load・service_role 専用の revoke 型で authenticated 実行不可・is_demo=true の org 以外は raise・2026-09-18）
＋段47 で「zero-arg ラッパを service 専用 RPC が呼ばない」prosrc 機械検証（設計 §3）

referral_recalc（mig0152＝伝票の紹介料の現在値（method 4 値の式・frozen は触らない）を更新する内部ヘルパー＝会計の recalc と紹介の付与からのみ・4 ロール revoke・裁定286／298-1）

punch_correction_apply（mig0154＝承認済み punch_corrections 行を punches へ写す内部ヘルパー＝request の owner／manager 経路と decide の approve からのみ・4 ロール revoke で authenticated／service_role とも実行不可・原則8＝呼び出し元が二重防御済み・裁定295-5）

audit_purge（mig0155＝audit_logs の 7 年保持＝at < now()-7年 を org ごとに削除し action 'audit_purge' の行に件数・最古・最新・cutoff を残す・service_role 専用の grant 型（authenticated／anon／PUBLIC 不在）＋テナント JWT 遮断・実行は手動＝cron は Vercel Pro 後・裁定309-2／309 追補1 (a)・2026-09-28）

okuri_default_of（mig0156＝送り利用の既定を返す純ヘルパー＝p_okuri 明示があればそれ・無ければ out かつ okuri_mode='actual' の店で false・他は null。打刻 3 本の本文からのみ・4 ロール revoke・裁定309-9／309 追補2 (a)・2026-09-28）

punch_seq_check（mig0161＝打刻の順序検査＝当日営業日の最終打刻で 'already in'／'already out'／'no open punch' を raise し、前営業日以前の未閉鎖 in は塞がずに注意行 'open_punch' を積む内部ヘルパー。打刻 3 本の本文からのみ・4 ロール revoke で authenticated／service_role とも実行不可・原則8＝呼び出し元が二重防御済み・裁定327＋追補1・2026-09-30）

set_user_photo_updated_at（mig0162＝スタッフ写真の打刻＝users.photo_updated_at を now() に・authz は storage cast_photos_* の users 腕と同一式（owner∨manager 自店∨本人）・非ゲート＝写真は課金ゲート外・裁定329）

clear_cast_photo（mig0162＝キャスト写真の null 戻し＝casts.photo_updated_at を null に・authz は 0065 の打刻と同一式・Storage の実体削除は client から delete policy 経由・非ゲート・裁定329 追補1）

clear_user_photo（mig0162＝スタッフ写真の null 戻し＝users.photo_updated_at を null に・authz は users 腕と同一式・非ゲート・裁定329 追補1）

cast_contract_ack_needed（mig0162＝cast セルフの読取＝店の contract_ack が ON かつ contract_ack_rev が有り、その rev の記録が無ければ true・非ゲート・326 追補7-6）

cast_contract_ack_self（mig0162＝cast セルフの確認記録＝cast_contract_acks へ (cast_id, contract_rev) を冪等 insert・店が ON でなければ 'not required'・audit は 1 回目だけ・非ゲート・326 追補7-6）

demo_entries_purge（mig0163＝デモ入場ログ demo_entries の 30 日より前の行を org ごとに削除し audit 'demo.entries.purged'（audit_log_write_service）に件数を残す・service_role 専用の grant 型（4 ロール明示 revoke→service_role grant・テナント JWT からの呼出は 'forbidden'＝audit_purge 0155 と同型）・pg_cron 'nox-demo-entries-purge'（UTC 20:15＝JST 05:15）から呼ぶ・非ゲート・裁定328 追補1・293-7・本番適用 2026-10-08）

### B(b) トリガ関数（1本）
touch_updated_at

### B(c) 打刻・出欠の事実記録（6本）
punch_self / punch_proxy / kiosk_punch / attendance_set / attendance_set_self / **staff_punch**（mig0174＝打刻端末からのスタッフ打刻・staff_pin の crypt 照合・順序検査・staff_punches）

### B(d) 打刻導線（4本・B-補2）
kiosk_login / kiosk_logout / auth_kiosk_operator（operator セッション解決＝kiosk 打刻の前提ヘルパー） / **kiosk_staff_list**（mig0174＝打刻端末から自店の manager／staff と当営業日の最後の打刻・STABLE 読取）

### B(e) payroll 系一式（9本・給与＝過去労働の清算）
payroll_run_create / payment_record_add / withholding_payment_record / payroll_adjustment_add / payroll_adjustment_delete / payroll_carryover_sync /
**payroll_run_deduction_override_set / payroll_run_deduction_override_clear**（mig0156＝run 別・cast 別の固定控除の上書き（enabled／amount_override）＝draft の run のみ・owner∨manager 自店・
  ゲート行なし＝給与の清算（payroll_adjustment 同型）・裁定309-8＝300 追補1／309 追補2 (d)・2026-09-28）
（finalize/mark_paid/reopen は B(a) で既に構造除外）
（payroll_adjustment_add／_delete＝mig0146・裁定258: ゲート行（'billing locked'）を持たない＝給与は過去労働の清算で非ゲート。A に載せると対象→live assert が赤になる）
**payroll_shortfall_sync**（mig0159＝不就労控除（遅刻・早上がり）の行を draft run へ冪等 upsert／delete（金額は pay.ts 側・p_rows で受ける）・owner∨manager 自店・ゲート行なし＝給与は過去労働の清算（carryover_sync 同型）・裁定324-4／追補2-2／追補3-1・2026-09-30）
（payroll_carryover_sync＝mig0148・裁定272-1: 前期 payslip の adjustOverflow>0 を当 draft run の carryover 行（source='carryover'・部分 unique）へ upsert／0 は削除＝冪等。
  調整控除 add の actor／org／manager 自店／draft 判定を逐語＝同じく非ゲート。A に載せると対象→live assert が赤になる）

### B(f) 読取 RPC（50本・「見える・出せる」原則＝SELECT/集計/エクスポート源は不触）
**staff_pin_status**（mig0108＝PIN 状態の読取・owner∨manager自店・hash 非返却） /
**cast_unavailable_list**（mig0125＝出勤不可の読取・STABLE・owner∨manager自店・裁定112） /
auth_cast_can_register / auth_cast_id / auth_kiosk_org_id / auth_kiosk_register_store_id /
auth_kiosk_store_id / auth_org_id / auth_role / auth_staff_can_crm / auth_staff_can_register /
auth_staff_can_shift / auth_staff_can_view_backs / auth_store_id /
cast_open_checks / customer_list_summary / customer_summary / customer_visit_history /
**check_customer_names**（mig0153＝伝票の顧客名＋active キープのボトル名のみ・can_register の cast にも開放・ゲート行なし＝裁定307-1） / **customer_sales_summary**（mig0153＝顧客別売上・owner∨manager 自店・均等割り＝端数は position 0・ゲート行なし＝裁定307-1） /
get_cast_customer_ranking / get_cast_mynumber_masked / get_cast_ranking / get_cast_sales /
get_cast_sensitive / get_printer_config / get_store_nom_counts /
kiosk_cast_list / kiosk_check_detail / kiosk_operator_list / kiosk_register_state /
period_bounds / reservation_is_closed_day / shift_is_closed_day / withholding_monthly_summary /
pricing_resolve / biz_minutes_of / **biz_date_of**（mig0132 新設＝営業日 date ヘルパー・直前の分ヘルパーの鏡像・
クライアント grant なし＝会計締め RPC の内部呼び専用・教訓21 の7例目で収載。★注記に他 RPC の生名は書かない＝パーサ罠）/ product_stock_totals（★live は1定義＝0079 は同一シグネチャの supersede）/
store_hourly_aggregate / store_category_aggregate / store_cohort_aggregate /
billing_writable_of / auth_org_billing_writable / nox_receipt_public /
**pricing_categories_for_register**（mig0131 新設＝#54 裁定済・STABLE 読取・非ゲート・開栓 RPC と同腕
〔kiosk 腕あり・authenticated grant のみ〕・active 区分の id/name/sort のみ返却＝「開栓できる者は区分を
選べる」の同値性。★起票#55 の「A6 先回り」は起草時に**読み取り専用＝B(f)** へ是正。
★注記に他 RPC の生名を書くと docNames パーサが名簿へ誤計上する＝言い換えで回避）
（E8-6c 追補5本 2026-08-19: 3本は mig0096 の T4 集計＝裁定 E8-6-7 で非ゲート・
　2本は 0088 の課金述語とその zero-arg ラッパ＝読取ヘルパー。教訓20 の残差是正。
　nox_receipt_public＝mig0099 2026-08-20 同時追補: ★NOX 初の anon 白名単1号・裁定 R2-11 改訂＝
　token 引数の DEFINER 読取・不在/void/期限切れは空 return・grants G2b の白名単 assert が本数=1 を係留）
**flag_enabled**（mig0135＝機能フラグの解決・店舗行→org 行→false の fail-closed・STABLE 読取・非ゲート・authenticated 実行可・C層①＝裁定182） /
**shift_open_periods_mine**（mig0151＝cast 本人の自店 shift_periods（status='open'）の start_date／end_date／wish_deadline 3 列のみ・cast 以外は 0 行・書込なし・非ゲート＝裁定287-2／289-2）

**referral_payouts_unpaid**（mig0152 新設・mig0155 でゲート行を除去＝店×期間の未払一覧の読取・owner∨manager 自店・裁定261 の「読取は課金停止中も通す」＝裁定307-1／309-5・A4 から移動・2026-09-28） /
**kiosk_check_keeps**（mig0155＝伝票の顧客名＋active キープのボトル名のみ・305-4 と同一露出・kiosk 腕あり＝裁定11 顧客系非開示の例外を本 RPC に限定・STABLE・ゲート行なし・裁定309-10／309 追補1） /
**cast_mynumber_discard_candidates**（mig0155＝マイナンバー廃棄候補＝退店日の翌年 1/1 起算 7 年経過＋暗号文あり・owner のみ・STABLE 読取・裁定309-3） /
**customer_anonymize_candidates**（mig0155＝顧客匿名化候補＝retention_until 到来＋未匿名化・owner のみ・STABLE 読取・裁定309-4）

**daily_pays_of_run**（mig0156＝run 期間内の日払いの cast 別合計（支払済額・源泉既徴収額・件数）＝collect が「日払い済み」控除行に写す・owner∨manager 自店・STABLE・裁定309-6／309 追補2 (b)） /
**payroll_run_deduction_overrides_of**（mig0156＝run 別控除上書きの読取・owner∨manager 自店・STABLE・裁定309-8） /
**okuri_today_summary**（mig0156＝okuri=true の退勤打刻のうち未発行のもの（punch 単位・base_amount＝店設定の送りベース額）・owner∨manager 自店・STABLE・裁定309-9／309 追補2 (e)） /
**advances_open_balance**（mig0156＝前借りの open 残高の cast 別合計・件数・最古日＝年末の貸付残高一覧・owner∨manager 自店・STABLE・裁定309-7） /
**cast_mynumber_discard_status**（mig0156＝マイナンバー廃棄記録（deleted_at／method／登録の有無）の読取のみ＝値は返さない・audit なし・owner／manager 自店／cast 本人・STABLE・起票85／309 追補2 (f)）
**payroll_attentions_of**（mig0158＝run の要対応（確定後の打刻修正）の一覧・cast 名つき・owner∨manager 自店・STABLE・裁定315） /
**kiosk_punch_state**（mig0158＝打刻端末が読む店設定 2 キー（送りの方式・送りベース額）・打刻端末の腕のみ・STABLE・裁定319 追補1）
**notice_mark_read**（mig0160＝cast 本人のお知らせ既読（cast_notice_reads へ冪等 upsert）・自店・audience all|cast のみ・書込は自分の既読行だけ＝非ゲート・裁定326-6／追補1-6） /
**terms_accepted_version_ok**（mig0172＝店舗向け規約の現行版に同意済みか（terms_acceptances の有無・デモ org は常に true・auth_org_id null は false）・STABLE・読取＝(manage)/layout の開通ゲート・裁定351） /
**get_cast_sales_rank**（mig0171＝売上軸の順位（cast_sales_aggregate＝給与と同じ按分を period_bounds の月で合算）・owner∨manager 自店＝全員・cast＝自分の 1 行だけ（他人の金額・順位は返さない）・staff は forbidden・STABLE・起票112／裁定346 追補1・本番適用 2026-10-14）

### B(g) 印刷（1本・「出せる」原則の明文）
print_enqueue[K]

### B(h) セキュリティ/縮退専用（3本・B-補1・★0211 で +1）
staff_deactivate / kiosk_deactivate / staff_invite_revoke（★0211（2026-11-25）: 招待の取り消し＝送ったリンクを止める・支払いが止まった店でも止められる・2 回目は何もせず成功）

### B(i) 保留裁定による除外（10本・2026-08-17）
| 関数 | 適用原理 |
|---|---|
| receivable_collect / receivable_mark_deduct / receivable_unmark_deduct | **清算**（売掛の回収＝過去取引の清算。payroll 同型・止めると事故）。★売掛の束（0298・2026-12-08 起草）: receivable_unmark_deduct＝給与天引きの印を外す（本人の同意の撤回・支払いが止まった店でも止めない＝mark と同じ） |
| daily_report_close / daily_report_reclose | **清算・事実記録**（過去営業日の締め＝集計スナップの確定。新規の金銭記録を作らない） |
| shift_wish_submit / shift_wish_withdraw | **事実記録**（cast の希望提出。BANZEN 0014「希望提出除外」前例と一致・設計 v1.1 §4 文言修正で明文化） |
| set_cast_tax_profile / set_cast_sensitive | **給与前提**（税区分・口座＝給与支払いの前提入力。no_tax blocker 解消経路を失効中も塞がない） |
| cast_leave | **事実記録・縮退**（退店の事実。rejoin とは割る＝rejoin は A10 対象） |
| rotate_store_token | **セキュリティ**（kiosk トークンのローテ＝衛生操作。課金で止めるとむしろ危険） |
| staff_wish_set | **事実記録**（mig0136＝黒服本人の希望◯×・締切前のみ。cast の shift_wish_submit と同型＝裁定233・2026-09-09） |

### B(j) live 突合で追加（1本・2026-08-17）
| 関数 | 適用原理 |
|---|---|
| set_cast_photo_updated_at（mig0065） | **事実記録**（Storage への写真アップロード完了を casts.photo_updated_at に打刻するだけ。金銭・営業・拡大のいずれでもない）。★構造的補強＝**この RPC を塞いでも写真の書込自体は止まらない**（実体の書込は Storage ポリシー cast_photos_insert/update が支配）。ゲートすると「ファイルは差し替わったのに打刻だけ古い」＝キャッシュバスティングが壊れた不整合を作るだけで「書けない」を達成しない。写真の真の遮断は Storage ポリシー側の課題＝v1 スコープ外（post-launch）。**※相談役へ**: 対象（A10 staff_update_profile と同じ「プロフィール改変」と読む）へ反転する余地はある。反転する場合は Storage ポリシー側の同時ゲートが前提。 |

### B(k) 非ゲート新設の追補（5本・2026-08-19・E8-6c＝教訓20 の是正）
| 関数 | 適用原理 |
|---|---|
| receivable_set_due | **事実記録**（mig0093＝売掛の支払期日設定。receivable_collect と同列＝回収業務の周辺・止めると事故） |
| bottle_keep_update / customer_set_grade | **事実記録**（mig0094＝ボトル残量/期限/棚と顧客ランク＝接客記録の更新。金銭・拡大のいずれでもない） |
| customer_note_add / customer_note_remove | **事実記録**（mig0094＝接客メモの追記と論理削除＝append-only 運用） |

### B(l) C層② 黒服シフトのヘルパー（6本・2026-09-09・mig0136／0137）
公開 RPC 7 本のうち書込 6 本は 0137 で課金ゲートを内蔵し **A8 へ移動**（裁定233）。staff_wish_set は **B(i)**（事実記録）。ここに残るのはヘルパー 6 本。
| 関数 | 適用原理 |
|---|---|
| auth_membership_id | **ヘルパー**（本人 membership.id・authenticated 可・裁定 C②-9） |
| staff_shift_can_manage | **ヘルパー**（owner∨manager 自店判定。policy から呼ぶため 0137 で authenticated に execute＝教訓66・裁定231） |
| auth_staff_can_close / auth_staff_can_reopen | **ヘルパー**（mig0138＝memberships.can_close／can_reopen の読取・auth_staff_can_shift 同型・authenticated 可・C③-11）※B(f) 相当だが黒服系ヘルパーとして本節に置く |
| report_can_close / report_can_reopen / assert_day_open | **内部ヘルパー**（mig0138＝締め／解除の権限判定と締め済み営業日の関所・4 ロール明示 revoke・authenticated 実行不可＝B(a) 同型・C③-2／11） |
| staff_shift_biz_today / staff_shift_gate / staff_pattern_effective / staff_shift_deadline_at | **内部ヘルパー**（4 ロール明示 revoke・authenticated 実行不可＝B(a) 同型。biz_today は 0137 で biz_date_of へ委譲＝裁定232） |

### B(m) 非ゲート書込・法定履行（2本・2026-09-28・mig0155・裁定309 追補1 (b)）
法定の廃棄・保持期限の履行は課金停止中も止めない＝裁定261 の「読取は課金停止中も通す」を廃棄系の書込に拡張した新区分。ゲート行（'billing locked'）を持たない書込 RPC はここに置く（A に載せると「対象→live」assert が赤になる）。
| 関数 | 適用原理 |
|---|---|
| cast_mynumber_discard | **法定履行**（マイナンバーの廃棄＝暗号文を null 上書き・廃棄日時／実行者／方法の 3 列＋audit reason・owner のみ・平文は触らない・裁定309-3／309 追補1 (e)） |
| terms_accept | **開通前の同意**（店舗向け利用規約への同意記録＝terms_acceptances（org 単位・terms_version・accepted_by）・owner のみ・冪等・audit・課金ゲートより前に同意を取るため billing lock を見ない＝裁定351・mig0172） |
| customer_anonymize | **法定履行**（顧客の匿名化＝name '削除済み顧客'・6 欄 null／false・anonymized_at・customer_notes 同時削除＝件数のみ audit・FK は残す・owner のみ・裁定309-4／309 追補1 (c)(d)） |

### B(o). 0175 v2／0176／0177 新設の除外（32本・2026-10-26 便 ON-1 で収載）
- 読取・本人・内部専用・service_role 専用＝ゲートなし: attendance_ack・attendance_contact_log・auth_cast_register_level・auth_role_raw・availability_list・bind_line・cast_notification_create・cast_notification_read・comp_plan_pay_rate_check・contact_change_confirm・get_line_secret・kiosk_lock・kiosk_unlock・kiosk_unlock_qr・line_push_log_write・line_push_month_summary・member_profile_confirm・member_profile_self_save・member_profile_store_save・my_qr_secret・norm_shortfall_decide・payroll_adjustment_cancel・pt_rules_check・set_line_secret・set_my_contact・set_store_line_limit・shift_cast_decline・shift_periods_auto_close・slide_decision_decide・slide_decision_propose・staff_invite_accept・totp_code_of
（除外 154→**186**・全数 314→**367**）

### B(p). 0183／0185／0186 新設の除外（11本・2026-10-27 手貼り 0180〜0186 の締めで収載）
- 給与の清算（B(e) と同じ原則＝過去労働の清算はゲートなし）: payroll_employee_deductions_set・payroll_withholding_override_set・set_withholding_kind・withholding_payment_cancel
- 内部専用（4 ロール revoke）: payroll_period_locked_of・payroll_subject_store_of
- キオスクの QR（端末／本人の解除＝kiosk_unlock と同じ扱い）: kiosk_qr_claim・kiosk_qr_poll・kiosk_qr_secret
- 監査の記録: audit_export_record
（除外 186→**197**・全数 367→**382**・特別日の削除 remove_store_special_day は 2026-10-29 の 0187 で A13 へ）

### B(q). 0187 新設の除外（2本・2026-10-29 手貼り・便 2）
- 内部専用（4 ロール revoke・延長パターンの凍結メニュー）: ext_menu_build・ext_menu_pick
（除外 197→**198**・全数 382→**384**）

### B(r). 0188 新設の除外（2本・2026-10-29 手貼り・0188／0189 フラグ true 便）
- 内部専用（4 ロール revoke・源泉の税率表の読み口と税額の整数計算＝日払いの発行と紹介料の支払から呼ぶ）: withholding_rate_of・withholding_calc
（除外 198→**200**・全数 384→**386**・0189 は set_staffing_need の差し替えだけ＝本数不変）

### B(s). 0190／0191 新設の除外（6本・2026-10-30・0190 のフラグ true 便で収載）
- 内部専用（4 ロール revoke・打刻ゲート＝裁定436 ①a）: duty_gate_of（店設定 duty_gate・欠損＝true）・on_duty_of（その営業日の最後の打刻が in か）・assert_on_duty（check_* 25 本＋approval 2 本の冒頭から呼ぶ＝'off duty'・店長以上は免除で audit）
- 端末の束縛（裁定436 ①b・端末アカウント自身が呼ぶ＝org なし・B-補2 の kiosk_login と同じ扱い）: kiosk_device_bind
- 非ゲート書込（owner・端末の固定の解除＝縮退の逆＝B-補1 の *_deactivate と同列・課金停止中でも端末の固定は外せる）: kiosk_device_unbind
- 0191 ★6（owner・初期設定の下書き＝setup_drafts の upsert／削除＝課金の前段の入力＝ゲートなし）: setup_draft_set
（除外 200→**206**・全数 386→**394**（0190 ＋7＝A 2＋B 5・0191 ＋1＝B 1）・0191 の改稿 8 本（set_store_profile／set_product（15→16 引数）／set_cast_pin／set_staff_pin／kiosk_punch／staff_punch／set_store_mine_settings／check_remove_line）は名前不変で本数不動）

### B(t). 0192 新設の除外（2本・2026-11-02・0192 のフラグ true 便で収載）
- 読取 RPC（B(f) と同列・M-45）: cast_pin_status（マスタ › システム › PIN のキャストの行）
- 構造除外＝authenticated 実行不可（service_role 専用・B(a) と同列・0192_plan 項目 9 案 A）: demo_reset_mark_failed（公開デモ cron の失敗の監査）
（除外 206→**208**・全数 394→**403**（0192 ＋9＝A 7＋B 2））

### B(u). 0193 新設の除外（3本・2026-11-04・0193 のフラグ true 便で収載）
- 読取 RPC（B(f) と同列・閲覧は audit）: get_cast_sensitive_ext（キャストの住所・電話・口座）・get_staff_sensitive（スタッフの機密）・member_profile_get（本人情報の閲覧＝member_profiles の直読みは本人だけに）
（除外 208→**211**・全数 403→**409**（0193 ＋6＝A 3＋B 3））

### B(v). 0194 新設の除外（1本・2026-11-04・0194 のフラグ true 便で収載）
- 読取 RPC（B(f) と同列・裁定445 ③＝読取だけ）: kiosk_stock_levels（キオスクの在庫タイル＝端末の店・操作担当の解除あり・track_stock の品の在庫＝stock_logs の合計）
（除外 211→**212**・全数 409→**410**（0194 ＋1＝B 1・A ±0＝staff_attendance_confirm は 4 引数に作り直し（対象のまま）・kiosk_provision／kiosk_delete／set_store_receipt_profile／staff_payroll_run_set_status／set_membership_role も対象のまま））

### B(w). 0195 新設の除外（3本・2026-11-05・0195 のフラグ true 便で収載）
- 読取 RPC（B(f) と同列）: deduction_rule_casts_get（店のキャスト別の適用の一覧＝管理者／自店の店長・スタッフ・STABLE 相当の読取）
- 構造除外（B(a) と同列＝service_role だけ・authenticated 実行不可）: line_link_block（LINE の unfollow＝Webhook が blocked_at を立てる・戻り＝更新行数）
- 非ゲート書込（B(m) と同列＝紐付けの解除は事実記録・課金の柵は置かない）: line_link_remove（管理者／自店の店長・line_links を delete・audit）
（除外 212→**215**・全数 410→**416**（0195 ＋6＝A 3・B 3））

### B(x). 0196 新設の除外（2本・2026-11-06・0196 のフラグ true 便で収載）
- ★0198（2026-11-09・読取＝B(f) と同列＝STABLE・ゲート不要）: cast_day_applied_of（店が付けた今日の控除の見え方＝本人は自分だけ・店の人は自店・端末は端末の店のキャスト）
- ★0198（2026-11-09・B(i) と同列＝ゲート内蔵の前借り発行 RPC（A）を呼ぶ＝二重ゲートなし）: cast_loan_grant（貸付＝前借りの発行＋本人確認の印・'billing locked' は呼び先が出す）
- 構造除外（B(a) と同列＝service_role だけ・authenticated 実行不可）: kiosk_person_claim（PIN の本人セッション＝route /api/kiosk/person-session が端末の uid と fp を渡す・束縛と役割を判定して印を付ける・裁定448 B 方式）
- 構造除外（B(a) と同列＝service_role だけ・authenticated 実行不可）: kiosk_person_end（本人セッションの終了＝route /api/kiosk/person-end・kiosk_sessions を ended・audit）
（除外 215→**217**・全数 416→**418**（0196 ＋2＝B 2・対象 201 不変＝作り直し 9 本（kiosk_lock／kiosk_register_state／cast_day_deductions_set／kiosk_punch／kiosk_punch_state／kiosk_operator_list／kiosk_login／kiosk_unlock／punch_proxy）は名前不変で本数不動））

### B(y). 0200 新設の除外（4本・2026-11-10・0200 のフラグ true 便で収載）
- 読取（B(f) と同列＝STABLE・ゲート不要）: auth_register_access（レジに入れるか＝段階・本人・端末・出勤中の 1 本・client のナビと入場が読む）
- 読取（B(f) と同列＝STABLE・ゲート不要）: auth_cast_check_allowed（キャストが会計できる卓か＝全卓／自分の卓・RLS と書込の柵が読む）
- 構造除外（B(a) と同列＝内部専用・4 ロール revoke）: kiosk_person_active_of（キオスクの本人セッション中か＝無操作の時間を店設定で見る）
- 構造除外（B(a) と同列＝service_role だけ・authenticated 実行不可）: kiosk_person_touch（本人セッションの heartbeat＝route が本人の auth と端末の fp を渡す・書くのは最終操作の時刻だけ）
（除外 219→**223**・全数 422→**427**（0200 ＋6−1＝A +2・B +4・A8 の店のレジ使用の setter は drop））

### B(z). 0201 新設の除外（3本・2026-11-11・0201 のフラグ true 便で収載）
- 構造除外（B(a) と同列＝service_role だけ・authenticated 実行不可）: punch_self_impl（本人のスマホ打刻＝route /api/punch/self が本人の auth と判定の材料を渡す・打刻は課金の柵の外＝既存の punch_self と同じ扱い）
- 本人の設定（B(f) と同列＝ゲート不要・本人の PIN だけ）: staff_pin_self_set（店長・スタッフが自分の PIN を変える）
- 本人の設定（B(f) と同列＝ゲート不要・本人の PIN だけ）: cast_pin_self_set（キャストが自分の打刻の PIN を変える）
（除外 223→**226**・全数 427→**431**（0201 ＋4＝A +1（A21）・B +3・作り直し 4 本は名前不変））

### B(aa). 0201c／0201e 新設の除外（5本・2026-11-12・0201c／h／e のフラグ便で収載）
- RLS の判定の内部ヘルパー（authenticated 実行可・読むだけ＝ゲート不要・B(l) と同列）: auth_cast_register_active（キャストのレジ ∧ 出勤中＝伝票系 6 表のキャストの腕・0201e2 で CASE の柵）・auth_cast_close_ok（＋締めの許可）
- 本人の取り下げ（申請を消すだけ＝課金停止中でも取り下げられる＝B-補1 と同列）: drink_claim_withdraw・reservation_withdraw
- 読取（B(f) と同列）: staff_my_work（スタッフ本人の勤怠と日計）
（除外 226→**231**・全数 431→**440**（0201c ＋3・0201e ＋6＝A +4（A22）・B +5・0201h と 0201e2 は作り直しだけ＝名前不変））

### B(ab). 0201g 新設の除外（2本・2026-11-13・0201g のフラグ便で収載）
- 構造除外（B(a) と同列＝内部専用・4 ロール revoke）: pin_guessable（推測されやすい PIN の判定＝純関数）
- 構造除外（B(a) と同列＝内部専用・4 ロール revoke）: pin_taken_in_store（同じ店の他の人の PIN と照合）
（除外 231→**233**・全数 440→**442**（0201g ＋2＝B +2・作り直し 8 本は名前不変））

### B(ac). 0201i 新設の除外（4本・2026-11-13・0201i の本番適用で収載）
- 本人の確認（B-補1 と同列＝課金停止中でも確認できる・本人だけ）: notice_ack（「確認しました」）
- 本人の回答（同上）: notice_rsvp（出欠「参加」「不参加」）
- 読取（B(f) と同列＝ゲート不要）: notice_response_status（店長以上の確認と出欠の一覧）
- 構造除外（B(a) と同列＝内部専用・4 ロール revoke）: notice_audience_has（宛先の判定）
（除外 233→**237**・全数 442→**447**（0201i ＋5＝A +1（A23 notice_set_rsvp）・B +4・作り直し 1 本 demo_org_reset は名前不変））

### B(ad). 0201d 新設の除外（1本・2026-11-13・0201d の本番適用で収載）
- 構造除外（B(a) と同列＝内部専用・4 ロール revoke）: store_day_has_checks（その営業日に卓があるか）
（除外 237→**238**・全数 447→**449**（0201d ＋2＝A +1（A24 register_special_open）・B +1・作り直し 4 本 biz_minutes_of／check_open／set_store_special_day（署名変更＝drop＋create・名前不変）／remove_store_special_day は名前不変））

### B(ae). 0201m 新設の除外（1本・2026-11-16・0201m の本番適用の後の検査の張り替えで収載）
- 読取（B(f) と同列＝ゲート不要・書込なし）: kiosk_unlock_people（店の端末のロック中に名前を選んで入る一覧）
（除外 238→**239**・全数 449→**450**（0201m ＋1＝B +1）。0201l は cast_trial_decide の作り直しだけ＝名前不変）

### B(af). 0201n 新設の除外（1本・2026-11-18・0201n の本番適用の後の検査の張り替えで収載）
- 読取（B(f) と同列＝ゲート不要・書込なし）: register_cast_roster（レジ・日報のキャストの一覧＝キャストの立場で 5 列だけ）
（除外 239→**240**・全数 450→**451**（0201n ＋1＝B +1）。0201o は set_store_profile の作り直しだけ＝名前不変・ゲートの中のまま）

### B(ag). 0201q 新設の除外（2本・2026-11-18・0201q の本番適用の後の検査の張り替えで収載）
- 読取（B(f) と同列＝ゲート不要・書込なし）: get_cast_sales_subtotal（小計で按分したキャストの売上＝get_cast_sales の写し）
- 構造除外（B(a) と同列＝内部専用・4 ロール revoke）: cast_sales_aggregate_subtotal
（除外 240→**242**・全数 451→**454**（0201q ＋3＝A +1（A25）・B +2）。set_store_profile は作り直しだけ＝名前不変）

### B(ah). 0201s 新設の除外（1本・2026-11-19・0201s の本番適用＝CC が適用の後の検査の張り替えで収載）
- 構造除外（B(a) と同列＝内部専用・4 ロール revoke）: check_group_subtotal（伝票×pay_group の小計＝請求額の側と同じ数え方の税・サ料・丸めの前）
（除外 242→**243**・全数 454→**455**（0201s ＋1＝B +1）。cast_sales_aggregate_subtotal は作り直しだけ＝名前不変）

### B(ai). 0202a 新設の除外（8本・2026-11-21・0202a の本番適用＝CC が適用の後の検査の張り替えで収載）
- 構造除外（B(a) と同列＝service_role 専用・authenticated 実行不可＝運営コンソールの route から admin で呼ぶ・会社をまたぐ運営の操作＝店の課金ゲートの外）: ops_org_list／ops_org_create／ops_org_set_agency_code／ops_onboarding_set／ops_invite_logged
- 構造除外（B(a) と同列＝内部専用・4 ロール revoke）: ops_operator_ok／ops_audit_write／ops_users_guard（トリガ関数）
（除外 243→**251**・全数 455→**463**（0202a ＋8＝B +8）。店の側の既存の関数は作り直していない）

### B(aj). 0202b 版 4 新設の除外（15本・2026-11-21・0202b の本番適用＝CC が適用の後の枝 night1121-ops-v2 の張り替えで収載）
- 構造除外（B(a) と同列＝service_role 専用・authenticated 実行不可＝運営の代行の route から admin で呼ぶ・会社をまたぐ運営の操作）: onb_setup_draft_set／onb_line_set／onb_line_secret_set／onb_line_verify／ops_org_set_agency_assist／onb_cast_provisional_add／onb_cast_provisional_cancel
- 構造除外（B(a) と同列＝内部専用・4 ロール revoke）: onb_can_write／onb_audit_write
- 運用除外（オーナーの許可と導入の状態＝お金を動かさない・デモの会社は関数が止める）: support_grant_set／support_grant_revoke／set_agency_assist／onboarding_done_by_owner／cast_provisional_discard
- 中で A を呼ぶ（本登録＝中で呼ぶキャストの作成が A のゲート済み＝止まっている会社ではそこで止まる）: cast_provisional_promote
（除外 251→**266**・全数 463→**478**（0202b ＋15＝B +15）。0202c は作り直し 4 本＝数は変わらない）

### B(ak). 0203 版 4 新設の除外（1本・2026-11-24・0203 の本番適用＝CC が適用の後の検査の張り替えで収載）
- 構造除外（B(a) と同列＝service_role 専用・authenticated 実行不可＝運営コンソールの店を足す route から admin で呼ぶ・会社をまたぐ運営の操作＝B(ai) の ops_org_create と同じ）: ops_store_add
（除外 266→**267**・全数 478→**483**（0203 ＋5＝A +4（A26）・B +1）。既存の関数は作り直していない）

### B(al). 0207 新設の除外（3本・2026-11-25・0207 の本番適用＝CC が適用の後の検査の張り替えで収載）
- 構造除外（B(a) と同列＝service_role 専用・authenticated 実行不可＝運営コンソールの route から admin で呼ぶ・運営の操作＝B(ai) の ops_* と同じ）: ops_support_request／ops_support_request_withdraw
- 閉じるだけの除外（オーナーが運営の頼みを「今は出さない」で閉じる＝お金・店のデータを作らない・支払いが止まった会社でも運営への返事は止めない＝サポート許可の取り消しと同じ考え）: support_request_dismiss
（除外 267→**270**・全数 483→**487**（0207 ＋3＝B +3・0208 ＋1＝A +1（A27））。既存の関数は作り直していない）

### B(am). 0209 新設の除外（9本・2026-11-25 起草＝【D8】起票155 の 2・★2026-11-25 本番適用・0209 の本番適用の後の便で数を張り替える）
- 構造除外（B(a) と同列＝service_role 専用・authenticated 実行不可＝運営コンソールの route から admin で呼ぶ・会社に付かない運営者の管理＝B(ai) の ops_* と同じ）: ops_operator_list／ops_operator_add／ops_operator_reinvite_logged／ops_operator_set_active／ops_operator_set_role／ops_operator_mfa_reset_logged／ops_operator_password_logged
- 構造除外（B(a) と同列＝内部専用・4 ロール revoke）: ops_admin_ok／ops_admin_floor_guard（トリガ関数）
（適用の後：除外 +9・全数 +9（0211 の後の数に足す）。A は変わらない＝p172 の billing locked の数も不変。既存の関数は作り直していない）
★2026-11-25 本番適用（0213 の後）＝除外 272→**281**・全数 492→**501**

### B(an). 0213 新設の除外（1本・2026-11-25・0213 の本番適用の後の検査の張り替えで収載）
- 構造除外（トリガ関数＝店の丸めの 2 列が変わった時に履歴の表へ書く・直接は呼ばない）: punch_round_rules_track
（除外 271→**272**・全数 490→**492**（0213 ＋2＝A +1（A29）・B +1））

### B(ao). 0212 新設の除外（9本・2026-11-25 17:05:45 本番適用（相談役 11/25 の便 F1・CC が適用・検証 24 行とも期待値））
- 運用除外（店から運営への問い合わせ＝お金・店の業務のデータを作らない・支払いが止まった店こそ運営に聞ける・デモの会社は関数が止める＝support_grant_set と同じ考え）: inquiry_create／inquiry_reply／inquiry_mark_read／inquiry_mail_note
- 構造除外（B(a) と同列＝service_role 専用・authenticated 実行不可＝運営コンソールの route から admin で呼ぶ・運営の操作＝B(ai) の ops_* と同じ）: ops_inquiry_reply／ops_inquiry_set_status／ops_inquiry_point_grant／ops_inquiry_point_revoke／ops_inquiry_store_add（中で B(ak) の ops_store_add を呼ぶ）
（除外 281→**290**・全数 501→**510**。既存の関数は作り直していない）

### B(ap). 0215 新設の除外（1本・2026-11-25 17:05:51 本番適用（相談役 11/25 の便 F2・0212 の後・検証 7 行とも期待値））
- 運用除外（ログインの回復＝キャストのパスワードの再発行と同じ扱い・お金と店の業務のデータを作らない）: staff_password_reissue_note（メール無しのスタッフの初期パスワードの出し直しの柵と監査・パスワードは route が変える）
（除外 290→**291**・全数 510→**511**）

### B(aq). 0214 版 2 新設の除外（5本・2026-11-25 19:48:14 本番適用（相談役 11/25 の便 G3・検証 27 行とも期待値））
- 運用除外（休憩の打刻＝出勤・退勤の打刻と同じ扱い・課金が止まった会社でも通す＝相談役 11/25 の決め）: break_self／kiosk_break／break_proxy／kiosk_break_state（状態を読むだけ）
- 構造除外（内部の順序の柵＝打刻の関数から呼ぶ・直接は呼ばない・4 ロール revoke）: break_seq_check
（除外 291→**296**・全数 511→**518**（0214 ＋7＝A +2（A30）・B +5））

### B(ar). 0210 版 3 新設の除外（1本・2026-11-25 22:39:22 本番適用（相談役 11/25 の便 H1・検証 37 行とも期待値））
- 運用除外（開卓の区分を読むだけ＝開卓できる人と同じ判定・書かない）: register_open_categories
（除外 296→**297**・全数 518→**522**（0210 ＋4＝A +3（A31）・B +1））

### B(as). 0216 新設の除外（2本・2026-11-26 12:48:07 本番適用（相談役 11/26 の便 K1・検証 10 行とも期待値））
- 構造除外（初回の行が覆われるかの判定＝2 つの選択の保存・並べ替え・料金の行の保存から呼ぶ・書かない・4 ロール revoke）: pricing_first_visit_cover_of／pricing_first_visit_shadowed_ids
（除外 297→**299**・全数 522→**524**（0216 ＋2＝B +2・作り直し 3 本は名前不変で本数不動・ゲートは 3 本とも元から内蔵））

### B(at). 0235 新設の除外（1本・2026-11-27 19:35:49 本番適用（相談役 11/27 18:30 の合図・検証 9 行とも期待値））
- 運用除外（日報の予定額に足す紹介料の現金払いの合計を読むだけ＝日報を締められる人と同じ判定・書かない）: daily_report_referral_cash
（除外 299→**300**・全数 525→**526**（0235 ＋1＝B +1・作り直し 1 本（daily_report_reclose）は名前不変で本数不動・ゲートは元から内蔵）。0244 はポリシーの作り直しだけ＝関数の数は動かない）

### B(au). 0231・0247 新設の除外（2本・2026-11-28 12:36:54〜12:36:59 本番適用（相談役 11/28 の当てる合図 5＝先の 8 本・検証は全行が期待どおり））
- 構造除外（「段階 2（会計まで）未満のキャストか」の判定だけ＝レジの関数の本文から呼ぶ・直接は呼ばない・4 ロール revoke）: assert_cast_register_level2／auth_cast_order_only
（除外 300→**302**・全数 526→**528**（0231 ＋1・0247 ＋1＝B +2・作り直した 44 本は名前不変で本数不動・ゲートを持つ関数は 226 のまま）。0246・0228・0229・0243・0248・0249 は作り直しだけ＝関数の数は動かない（0249 はポリシー notices_select の作り直しを含む））

### B(av). 0239c 新設の除外（1本・2026-11-28 21:34:34 本番適用（後の 7 本＝仮 0252 → 仮 0253 → 0237 → 0238 → 0239c → 仮 0250 → 仮 0251））
- 構造除外（控除先の月を決めるだけ＝記録の関数の本文から呼ぶ・直接は呼ばない・書かない・4 ロール revoke）: payroll_carry_period_of
（除外 302→**303**・全数 528→**529**（0239c ＋1＝B +1・後の 7 本が作り直す 25 本は名前不変で本数不動・ゲートを持つ関数は 226 のまま＝作り直す 25 本のうちゲートを持つ 16 本は前も後も持つ）。仮 0252・仮 0253・0237・0238・仮 0250・仮 0251 は作り直しだけ＝関数の数は動かない（0237 は staff_labor_confirmed に 3 列・0239c は transport に 1 列と payroll_adjustments の CHECK 2 本の作り直しを含む））

### B(aw). 0245 新設の除外（2本・#93・裁定515-1・当てた時刻をここに書く）
- 構造除外（会社に付かない＝LP の訪問者の相談・service_role 専用／内部専用・お店の業務のデータを作らない）: lp_inquiry_submit（route が admin で呼ぶ・店の JWT は 'forbidden'）／lp_inquiry_purge（cron だけ・4 ロール revoke）
（除外 303→**305**・全数 529→**531**（0245 ＋2＝B +2））

### B(ax). 0255 新設の除外（2本・キープ A・裁定543-5・2026-11-29 13:21:41 本番適用）
- 構造除外（キープの表の SELECT ポリシーの中から呼ぶ判定だけ＝書かない・true／false を返す）: auth_keep_register_visible
- 運用除外（日報の「ボトル開栓」の本数を読むだけ＝日報の画面に入れる人と同じ判定・書かない）: daily_report_bottles_opened
（除外 305→**307**・全数 531→**533**（0255 ＋2＝B +2・今ある関数の作り直しは無い・ゲートを持つ関数は 226 のまま）。0254（起票181）は receipt_issue の作り直し 1 本＝名前不変で本数不動・ゲートは前も後も持つ）

### B(ay). 0264 新設の除外（1本・121・裁定565-1 の 121-2・2026-12-01 本番適用）
- 運用除外（セキュリティ／縮退＝kiosk_deactivate と同列・支払いが止まった店でも端末を切れる・お金と店の業務のデータを作らない）: kiosk_reissue_revoke（認証情報の再発行の後に、押した人のログインで route が呼ぶ・PIN で開いたままの操作担当を閉じる・監査「端末の認証情報を再発行」・ログインの仕組みには触らない）
（除外 307→**308**・全数 533→**534**（0264 ＋1＝B +1・今ある関数の作り直しは無い・ゲートを持つ関数は 226 のまま））

### B(az). 0266 新設の除外（1本・111・2026-12-02 16:38:55 本番適用・台帳「当てる合図 13」）
- 運用除外（ログインの回復＝B(ap) と同じ扱い・再雇用の後に止めが残った時の外し直しの柵と監査の 1 行だけを書き、表を書き換えない・お金と店の業務のデータを作らない・決め 111-2（相談役 12/2 16:20）＝課金の柵は置かない）: staff_auth_unban_note
（除外 308→**309**・全数 534→**535**（0266 ＋1＝B +1・0267・0268 は作り直しだけ＝名前不変で本数不動・ゲートを持つ関数は 226 のまま）。兄弟の扱い：再雇用そのもの（A10 の staff_reactivate）は拡大操作でゲートを持つ・メール無しのスタッフの初期パスワードの出し直し（B(ap) の staff_password_reissue_note）はログインの回復で除外＝この関数は後者と同じ型）

### B(ba). 0273 新設の除外（1本・114・裁定573-6・束 L・当てる前の下書き＝合図の後に当てた日時を足す）
- 運用除外（ログインの止め＝退店・在籍解除の後にその人の auth のセッションを消す・柵と監査の 1 行だけ・お金と店の業務のデータを作らない＝B(az) と同じ型・退店は課金の状態に依らず通す）: auth_sessions_revoke
（除外 309→**310**・全数 535→**536**（0273 ＋1＝B +1）・ゲートを持つ関数は 226 のまま）

### B(bb). 0275 新設の除外（1本・569-7・束 D・当てる前の下書き）
- 読取（キャストにその日の確定と仮を見せるか＝shifts の RLS から呼ぶ STABLE の判定・書かない）: shift_day_visible_to_cast
（除外 310→**311**・全数 538→**539**（A34 と合わせて 0275 は ＋2））

### B(bc). 0279 新設の除外（2本・束 E・内部専用＝4 ロール revoke・grant なし・2026-12-08 14:20:44 本番適用（相談役 12/8 の合図・検証の全行が期待どおり）・★12/8 置き場を B の終わりに直した（E 節の後ろにあり、検査が B の外と読んでいた））

- ext_nom_attach
- check_group_paid

（対象 228→**232**・除外 311→**313**・全数 539→**545**（0278〜0282 で ＋6））

### B(bd). 0292 新設の除外（7本・束 T・内部専用 6＝4 ロール revoke・grant なし／読むだけ 1＝shift_tier_realign_preview（書かない＝課金ゲートなし・SECURITY DEFINER・authenticated だけ）・当てる前の下書き）

- shift_tier_period_key_of
- shift_tier_period_range_of
- shift_tier_sales_of
- shift_tier_apply
- shift_tier_apply_all
- shift_tier_realign_rows
- shift_tier_realign_preview

（対象 232→**239**・除外 313→**320**・全数 545→**559**（0292・0293 で ＋14））

### B(be). 0311 新設の除外（1本・束 OPSTESTER・service_role 専用＝4 ロール revoke → service_role に grant・当てる前の下書き＝合図の後に当てた日時を足す）

- 構造除外（B(a)・B(ai) と同列＝運営コンソールの route から admin で呼ぶ・会社をまたぐ運営の操作＝店の課金ゲートの外。課金の状態（org_billing.status）を運営の管理者が替える関数そのもの＝ゲートを持たない）: ops_org_set_tester

（除外 322→**323**・全数 568→**569**（0311 ＋1＝B +1）・ゲートを持つ関数は門 3 の後の数のまま）

### B(bf). 門 5 の新設の除外（6本・12/11 12:26 に CC が適用・0310 12:26:43・0312 12:26:49・0308 12:26:55・どれも課金ゲートを持たない＝本番を読んで確かめた）

- 店長の初期パスワードの出し直しの監査（0310・オーナーだけ・route から呼ぶ）: staff_password_reissue_manager_note
- 出し直しの後にその人のログインを終える（0312・route から呼ぶ）: auth_sessions_revoke_reissue
- AI の質問箱（0308・旗 MIG_0308_APPLIED は false のまま＝画面に出ない・回数の柵は関数の中）: help_ai_status
（問いの前に回数を取る関数は、0314＝門 7 で課金の柵を足し、A43 へ移した）
- 同（答えの後の記録）: help_ai_finish
- 同（内部専用・cron が 30 日／90 日で消す・4 ロール revoke）: help_ai_purge

（除外 323→**329**・全数 569→**575**（門 5 ＋6＝B +6）・ゲートを持つ関数は 246 のまま）

### B(bg). 門 7 の新設の除外（1本・2026-12-12 15:20:32 に CC が適用・0313・課金ゲートを持たない＝本番を読んで確かめた）

- 開卓の窓の見込み（読むだけ・本物の開卓の関数を保存点の中で通して戻す＝書込は残らない）: check_open_estimate

（除外 329−1（help_ai_take を A43 へ）+1＝**329**・全数 575→**576**）

### B(bh). 便 1 の新設の除外（2本・12/15 に Agoora が本番に適用・0340・課金ゲートを持たない＝本番を読んで確かめた）

- ヘルプの窓の使われ方の記録（人の id を持たない・店の側の authenticated・監査の例外）: help_event_log
- 90 日で消す（内部専用＝4 ロール revoke・grant なし・cron だけ）: help_event_purge

（除外 329+2＝**331**・全数 576→**578**）

### B(bi). 便 2（門 17）の新設の除外（6本・12/15 に Agoora が本番に適用・0317〜0321・課金ゲートを持たない＝本番を読んで確かめた）

- 納付を記録した時の源泉の額を読む（owner 限定・読むだけ）: withholding_recorded_amounts
- レジでお客様を選ぶ名前の一覧（id・名前・ふりがなだけ・読むだけ）: customer_names_for_register
- 分析の画面の締めた日だけの集計（owner と manager・読むだけ）: analytics_cast_ranking・analytics_category_aggregate・analytics_hourly_aggregate
- 確定した月の鍵を返す（内部専用＝4 ロール revoke・grant なし）: cast_pay_lock_of

（除外 331+6＝**337**・全数 578→**584**）

### B(bj). 便 8（mig の便）の新設の除外（1本・0350・当てる前に書いた＝当てるまでは本番に無いので名簿の数に入らない）

- 日報の新規・リピートの「前の来店」を数える（日報の画面に入れる人と同じ判定・読むだけ・書かない）: daily_report_repeat_ids

（当てた後：除外 337+1＝**338**。0352 で owner_transfer（A の 0175 v2）が消えるので、対象は −1・全数は 584 −1 +1＝**584**）

### B(bk). 便 B の新設の除外（1本・0357・2026-12-21 16:22:56 に CC が適用・内部専用＝4 ロール revoke・grant なし＝課金ゲートは呼び出し元の公開 RPC が持つ）

- 分けた行を時間の反映に合わせて写す（内部）: check_split_follow

（除外 338+1＝**339**）

### B(bl). 便 6 の新設の除外（1本・0362・2026-12-23 11:55:44 に CC が適用・読むだけ＝STABLE・書く文なし）

- 月報の新規客・リピート客を、締めた営業日ごとに返す（月報の画面に入れる人と同じ判定）: month_report_new_repeat

（除外 339+1＝**340**・対象は 250 のまま・全数 589→**590**。同じ mig で customer_list_summary の性質を VOLATILE から STABLE に変えた＝名前は同じ・数は動かない）

### B(bm). 締めの内訳の新設の除外（1本・0366・2026-12-25 10:30:45 に CC が適用・読むだけ＝STABLE・書く文なし）

- 締めの許可が在るキャストに、今日の現金支出の合計と送迎費（店負担）の合計の 2 つだけを返す（だれに幾らかは返さない）: cast_close_cash_totals

（除外 340+1＝**341**・対象は 250 のまま・全数 590→**591**）

### B(bn). 店の端末のログアウトの新設の除外（1本・0368・2026-12-25 17:56:09 に CC が適用・店のデータは書かない＝監査だけ）

- 店の端末のログインを、店長か経営者の PIN で終える（契約が止まった店でも端末を片づけられるように、kiosk_unlock・kiosk_lock と同じくゲートなし）: kiosk_device_signout

（除外 341+1＝**342**・対象は 250 のまま・全数 591→**592**）

### B(bo). スマホだけの店の打刻の新設の除外（3本・0367・2026-12-26 05:38:02 に CC が適用）

- 構造除外（内部だけ＝4 ロール revoke・店の決まりを読むだけ）: punch_self_only_of
- 構造除外（service_role だけ＝道 /api/punch/staff が本人を確かめてから呼ぶ・打刻は課金の柵の外＝punch_self_impl・break_self と同じ扱い）: staff_punch_self_impl／staff_break_self_impl

（除外 342+3＝**345**・対象は 250 のまま・全数 592→**595**）

## C. kiosk 腕を持つ対象（実装注意・18本）
A1 の check_open / check_add_line / check_remove_line / check_add_seat / check_remove_seat /
check_move_seat / check_set_nominations / check_time_charge_apply / check_shimei_add / check_dohan_add /
check_pay / check_close ＋ bottle_keep_register ＋ check_extension_add（mig0089）＋
check_set_people（mig0090）＋ check_line_set_group（mig0091）＋ check_referral_set／check_referral_remove（mig0152・0148 の check_add_referral は drop）。
★束 E（0280・0281・2026-12-08 本番適用）: check_ext_cancel／check_ext_correct（0280）＋ check_leave_share／check_leave_record（0281）＝同じ 5 腕の fail-closed（端末の腕を持つ物は 21→25・verify:nox-billing 段47-3）。
（check_void は kiosk 腕なし＝manager 経路のみ。挿入は同じく billing_writable_of(v_org)）
挿入は **billing_writable_of(v_org)**（引数版・auth 非依存）＝kiosk 腕でも v_org は 0057(2) で確定済み・罠なし。
段47 (4) で kiosk 腕 locked 拒否を実測。

## D. 保留 — なし（16本全て裁定済み・v1.1 で解消）

## E. 全数照合（live 実体との突合済み・機械 assert 化）
A **94** ＋ B **94** ＝ **188** ＝ live pg_proc 実列挙（mig0099 後）と**完全一致**。
（v1 起草時は A 87＋B 83＝170。0089 extension で 171・0090 set_people で 172・0091 line_set_group で
173・0095 staffing_need_remove で 174・0096 store_sales_target_set で 175・**E8-6c で B 93＝185**・
0099 receipt_issue/void（A+2）＋nox_receipt_public（B+1）で **188** へ）

★**E8-6c（2026-08-19・裁定 E8-6-9）**: 教訓20 で発覚した残差10本（非ゲート新設5本＋mig0096 読取3本＋
課金述語/ラッパ2本）を B(f)/B(k) へ追補して解消。全数一致は以後 **verify:nox-billing の
「live 全数 = 正本 A∪B」機械 assert** が担保（silent drift は f0 が赤にする＝教訓21）。
非ゲート新設 RPC も mig と同一コミットで B 名簿を追補する（ゲート入りの pin 波及と対称の運用）。

★**現在値（2026-09-18・mig0149 追随後）**: A **128** ＋ B **118** ＝ **246** ＝ live pg_proc 実列挙と一致（前＝mig0148 後 A 128＋B 117＝245・その前 mig0146 後 A 125＋B 116＝241。verify:nox-billing 段47-1 の pin＝対象 128／除外 118／ゲート済み 128／述語参照 129／挿入行の形 128）。

★**現在値（2026-09-28・mig0155 追随後）**: A **144** ＋ B **130** ＝ **274** ＝ live pg_proc 実列挙と一致（前＝mig0153 後 A 145＋B 123＝268。0155＝A4 の未払一覧 1 本を B(f) へ（−1）・非ゲート新設 6 本を B へ（B(a) 1・B(f) 3・B(m) 2）。verify:nox-billing 段47-1 の pin＝対象 144／除外 130／ゲート済み 144／述語参照 145／挿入行の形 144）。

★**現在値（2026-09-28・mig0156 追随後）**: A **145** ＋ B **138** ＝ **283** ＝ live pg_proc 実列挙と一致（0156＝A4 +1（daily_pay_issue）・B(e) +2・B(f) +5・B(a) +1。verify:nox-billing 段47-1 の pin＝対象 145／除外 138／ゲート済み 145／述語参照 146／挿入行の形 145）。

★**現在値（2026-09-29・mig0158 追随後）**: A **148** ＋ B **140** ＝ **288** ＝ live pg_proc 実列挙と一致（0158＝A4 +2・A8 +1・B(f) +2。verify:nox-billing 段47-1 の pin＝対象 148／除外 140／ゲート済み 148／述語参照 149／挿入行の形 147＝起票91）。

★**現在値（2026-09-30・mig0159 追随後）**: A **149** ＋ B **141** ＝ **290** ＝ live pg_proc 実列挙と一致（0159＝A8 +1・B(e) +1。verify:nox-billing 段47-1 の pin＝対象 149／除外 141／ゲート済み 149／述語参照 150／挿入行の形 149＝起票91 解消）。

★**現在値（2026-09-30・mig0160 追随後）**: A **154** ＋ B **142** ＝ **296** ＝ live pg_proc 実列挙と一致（0160＝A3 +2・A8 +4・A7 −1・B(f) +1。verify:nox-billing 段47-1 の pin＝対象 154／除外 142／ゲート済み 154／述語参照 155／挿入行の形 154）。

★**現在値（2026-10-08・mig0163／0164 追随後）**: A **154** ＋ B **149** ＝ **303** ＝ live pg_proc 実列挙と一致（0161＝B(a) +1（punch_seq_check）・0162＝B(a) +5・0163＝B(a) +1（demo_entries_purge）・0164＝本数不動（set_store_profile 改稿）。verify:nox-billing 段47-1 の pin＝対象 154／除外 149／ゲート済み 154／述語参照 155／挿入行の形 154）。

★**現在値（2026-10-08・mig0165／0166 追随後）**: A **155** ＋ B **149** ＝ **304** ＝ live pg_proc 実列挙と一致（0165＝本数不動（cast_sales_aggregate 改稿 e232dac8）・0166＝A6 +1（set_product_track_stock）。verify:nox-billing 段47-1 の pin＝対象 155／除外 149／ゲート済み 155／述語参照 156／挿入行の形 155）。

★**現在値（2026-10-16・mig0173／0174 追随後）**: A **160** ＋ B **154** ＝ **314** ＝ live pg_proc 実列挙と一致（0173＝A1 +1（check_set_ext_rule）・0174＝B(c) +1（staff_punch）・B(d) +1（kiosk_staff_list）。verify:nox-billing 段47-1 の pin＝対象 160／除外 154／ゲート済み 160／述語参照 161／挿入行の形 160／kiosk 腕 20）。
★旧値（2026-10-16・mig0172 追随後）: A 159 ＋ B 152 ＝ 311（0172＝A10 +1（set_cast_dependents_form）・B(f) +1（terms_accepted_version_ok）・B(m) +1（terms_accept））。
