// ★連続便 3 便 P175-prep（2026-10-23）: 0175 v2（CANON 型ほか）の client を先行実装し、本番に 0175 が適用されるまで眠らせるフラグ。
//   RULES_0175_APPLIED＝false のあいだ: 新しい列・RPC・店設定キーは読まない／書かない・計算は従来経路（golden 不変）・店設定の新項目は出ない。
//   P175（Agoora 手貼り＝verify_0175_0176.sql の ok 列が全部 true）の後に true へ＝1 行の変更（この定数だけ）。0177 の送り 4 方式も同じ場所に置く。
//   suite（verify-nox-p175prep）は「false で golden 不変」「true の client 段を fixture で」の両方を見る＝値は関数で読み、テストから差し替えられる形にする。
export const RULES_0175_APPLIED = true; // ★便 ON-1（2026-10-26）: 0175 v2（sha16 3979b9fcf596acb7）を Agoora が 10/26 に手貼り＝verify_0175_0176.sql 全 true（関数数 367・表数 104）→ true
/** ★裁定414（0177）: 送りの 4 方式（'store'／'none'）＝P177 後に true（deduction-panel・profiles・給与右パネルの送りセルが読む） */
export const OKURI_4WAY_APPLIED = true;
/** ★裁定414 追補（0180）: 送りの定額徴収の距離区分（最大 3 段）とキャストの送り区分＝P180 後に true（店設定・キャスト詳細・退勤の既定額が読む） */
export const OKURI_TIERS_APPLIED = true; // ★便 0180（2026-10-27）: 0180（sha16 57a84a11276ba974）を Agoora が手貼り＝verify 全一致・3 本の md5 がファイルと一致→ true

/** 読み口（テストで上書きできる）。本番コードは必ずこの関数を通す＝grep で「眠らせた箇所」を数えられる */
let override0175: boolean | null = null;
export function rules0175On(): boolean { return override0175 ?? RULES_0175_APPLIED; }
export function __setRules0175ForTest(v: boolean | null): void { override0175 = v; }
let overrideOkuri: boolean | null = null;
export function okuri4wayOn(): boolean { return overrideOkuri ?? OKURI_4WAY_APPLIED; }
export function __setOkuri4wayForTest(v: boolean | null): void { overrideOkuri = v; }
let overrideTiers: boolean | null = null;
export function okuriTiersOn(): boolean { return overrideTiers ?? OKURI_TIERS_APPLIED; }
/** ★便 ON-4（2026-10-26・裁定427＝C2-23）: 0182（席移動で席種が変わるときの料金＝check_move_seat／check_group_due）を Agoora が手貼りしたら true。false の間はレジの席移動は従来どおり（確認ダイアログも出さない） */
export const SEAT_MOVE_PRICING_APPLIED = true; // ★便 0182（2026-10-27）: 0182（sha16 454bf43a4c790086）を Agoora が手貼り＝verify 全一致・2 本の md5 がファイルと一致・既存 checks の service_pre 全件 {}→ true
let overrideSeatMove: boolean | null = null;
export function seatMovePricingOn(): boolean { return overrideSeatMove ?? SEAT_MOVE_PRICING_APPLIED; }
export function __setSeatMovePricingForTest(v: boolean | null): void { overrideSeatMove = v; }
/** ★便 M（2026-10-26）: 0183（裁定429 シフト権限・M-4 新規客の予約・M-7 ノルマ未達の意思保存）を Agoora が手貼りしたら true（3 つとも同じ mig＝1 本のフラグ） */
export const MIG_0183_APPLIED = true; // ★2026-10-27: 0183（sha16 f7a98b59338ce400）を Agoora が手貼り＝verify 全一致・19 本の md5 がファイルと一致→ true
let override0183: boolean | null = null;
export function mig0183On(): boolean { return override0183 ?? MIG_0183_APPLIED; }
export function __set0183ForTest(v: boolean | null): void { override0183 = v; }
export function __setOkuriTiersForTest(v: boolean | null): void { overrideTiers = v; }
/** ★QR 便（2026-10-26・裁定423 変更＝Agoora 確定 10/26 ⑫）: 0185（キオスクの QR の向きを逆に＝キオスクが QR を出す・スマホで読む）を Agoora が手貼りしたら true。false の間はキオスクは PIN だけ・/kq は 404・/mine の入口は出ない */
export const MIG_0185_APPLIED = true; // ★便 0185（2026-10-27）: 0185（sha16 a00055c966c294e1）を Agoora が手貼り＝verify 全一致・8 本の md5 がファイルと一致・PIN だけの解除が本番で通る→ true
let override0185: boolean | null = null;
export function mig0185On(): boolean { return override0185 ?? MIG_0185_APPLIED; }
export function __set0185ForTest(v: boolean | null): void { override0185 = v; }
/** ★便 W-10（2026-10-26）: 0186（特別日・既定に従うへ戻す・納付記録の取消・監査ログの出力の記録）を Agoora が手貼りしたら true。false の間はその 4 つの入口を出さない（準備中の表示もしない） */
export const MIG_0186_APPLIED = true; // ★2026-10-27: 0186（sha16 15143fd04f488674）を Agoora が手貼り＝verify 全一致・7 本の md5 がファイルと一致→ true
let override0186: boolean | null = null;
export function mig0186On(): boolean { return override0186 ?? MIG_0186_APPLIED; }
export function __set0186ForTest(v: boolean | null): void { override0186 = v; }
/** ★0187（便 CASH＋便 EXT・2026-10-27 夜）: 0187（現金割引の基準＝合計から／小計から・check_pay の p_disc_rate／p_disc_amount・延長パターンの凍結を全行に）を Agoora が手貼りしたら true。
 *  false の間＝入金モーダルの割引欄・店設定「支払方法の調整」・延長のご案内・M-17 の割引の内訳は出ない（割引は RPC が従来どおり自動で立てる）・check_pay に p_disc_* を送らない（旧 11 引数のまま） */
export const MIG_0187_APPLIED = true; // ★2026-10-29: 0187（sha16 15037e893c142cad）を Agoora が手貼り＝verify 全一致（md5 11 本・関数 382→384・check_pay 13 引数・★0187 11 本）・mig を流さない t0187 20/20→ true
let override0187: boolean | null = null;
export function mig0187On(): boolean { return override0187 ?? MIG_0187_APPLIED; }
export function __set0187ForTest(v: boolean | null): void { override0187 = v; }
/** ★0188（裁定433 税率表＋裁定434 源泉区分 4 つ・2026-10-29 起草）: Agoora が手貼りしたら true。false の間＝区分 other_204 の選択肢・税率表の読取・日払いの種別の出し分け（settlement は daily の店だけ）・pay.ts の税率表参照は出さない／読まない */
export const MIG_0188_APPLIED = true; // ★2026-10-29: 0188（sha16 d9fceaa24e2e93ac）を Agoora が手貼り＝verify 全行一致（md5 5 本・calc 4 値・CHECK 4 区分・表 6 行 SELECT のみ）・mig を流さない t0188 14/14（関数 386・表 111）→ true
let override0188: boolean | null = null;
export function mig0188On(): boolean { return override0188 ?? MIG_0188_APPLIED; }
export function __set0188ForTest(v: boolean | null): void { override0188 = v; }
/** ★0189（M-16 の翌表記＝staffing_needs の時間帯を翌 24:00 まで・2026-10-29 起草）: Agoora が手貼りしたら true。false の間＝必要人数の時間帯の選択肢は 24:00 まで（翌の選択肢を出さない） */
export const MIG_0189_APPLIED = true; // ★2026-10-29: 0189（sha16 c6a8dab6a32a6c81）を Agoora が手貼り＝verify 全行一致（md5 b394d912・CHECK to_min ≤ 2880・50 行 bad 0・ACL 3 ロール）・mig を流さない t0189 4/4→ true
let override0189: boolean | null = null;
export function mig0189On(): boolean { return override0189 ?? MIG_0189_APPLIED; }
export function __set0189ForTest(v: boolean | null): void { override0189 = v; }
/** ★0190（裁定436 打刻ゲート・端末の束縛・退店の失効＋便 K ⑥〜⑧＝RLS kiosk 腕 29 本・上限 3 台・ロック 10 分・2026-10-30 12:08 に本番へ適用＝事故適用を受け入れ＝例外）: true の間＝
 *  レジの 'off duty' の文言・店舗設定の打刻ゲートのスイッチ・端末の束縛（device_fp を kiosk_login／unlock／qr_secret／qr_poll に送り、端末ログイン直後に kiosk_device_bind）・端末一覧の固定の解除／再発行して有効化／削除・
 *  キオスクのレジ＝register-board の包み（K-0）・人を選ぶ→PIN 4〜6 桁（K-1）・435 タイル・退店 route の ban。false なら 0190 前の挙動（入口 4 本の新引数は DEFAULT NULL＝送らない） */
export const MIG_0190_APPLIED = true; // ★2026-10-30: 0190（sha16 6a73e1109a39b996）＝本番の 40 関数 md5 がファイルと 40／40 一致・verify 51 行差 0（handpaste_0190.md）→ true
let override0190: boolean | null = null;
export function mig0190On(): boolean { return override0190 ?? MIG_0190_APPLIED; }
export function __set0190ForTest(v: boolean | null): void { override0190 = v; }
/** ★0191（便 OB-2 ⑤＝初期設定 v5 の器なし項目・2026-10-30 14 時台に Agoora が手貼り＝verify 17 行差 0・md5 set_store_profile b074a4bf／check_remove_line e34ebf23・関数 394・表 112）: true の間＝
 *  初期設定 v5 の「後で（マスタから）」を実保存に（店設定 kind_back_rate／withholding_default_cast／withholding_default_staff／cash_float_default／settlement_close_day・shift_request_mode 'store'・商品の場内／フリー個別 p_back_rate_by_kind）・PIN 4〜6 桁・下書き setup_drafts。false なら 0191 前の挙動 */
export const MIG_0191_APPLIED = true; // ★2026-10-30: 0191（sha16 e5106a9fe0b75a17＝0190 適用後の live から再生成）を Agoora が手貼り＝verify 全行一致→ true
let override0191: boolean | null = null;
export function mig0191On(): boolean { return override0191 ?? MIG_0191_APPLIED; }
export function __set0191ForTest(v: boolean | null): void { override0191 = v; }
/** ★0192（便 M5 の読取で起草＝2026-10-30 夕・未手貼り）: cast_pin_status（M-45 キャストのキオスク PIN の状態＝マスタ › システムの一覧）・staff_punch の既定ロック 10 分（M-46・裁定437）・
 *  退勤の取消（M-38）・PIN ロックの解除 RPC（M-39）・スタッフ日別勤怠の修正・確定。false の間は client は従来（キャストの行は「0192 の適用後」の 1 行だけ）。手貼り＋verify 一致で true。 */
export const MIG_0192_APPLIED = true; // ★2026-11-02: 0192（sha16 241f742c8476fd08）を Agoora が手貼り＝verify 45 行が期待値と全行一致（関数 403・表 114・acl diff 0・md5 28 本 =file）→ true
let override0192: boolean | null = null;
export function mig0192On(): boolean { return override0192 ?? MIG_0192_APPLIED; }
export function __set0192ForTest(v: boolean | null): void { override0192 = v; }

/** ★0193（2026-11-02 夜の自走便＝下書き・未手貼り）: 役割の見直し（表示＝管理者／店長／スタッフ・肩書・役割の変更と最後の管理者の柵）・個人情報の権限（店長＝自店の本名・住所・電話・口座・マイナンバーは末尾 4 桁）・店長に開く操作（プリンタ・端末の停止／再開／固定の解除・勤怠の確定の解除）。false の間は client は従来。手貼り＋verify 一致で true。 */
export const MIG_0193_APPLIED = true;
let override0193: boolean | null = null;
export function mig0193On(): boolean { return override0193 ?? MIG_0193_APPLIED; }
export function __set0193ForTest(v: boolean | null): void { override0193 = v; }

/** ★0194（2026-11-04 新 CC 起草・裁定444／439／445・Agoora が同日手貼り＝verify 19 行が期待値と全行一致・関数 410・表 116）: 店長に開く 5（端末の発行・削除／領収書の店情報／スタッフ給与 run の状態／給与の支払済み化／スタッフのメール変更）・
 *  admin の CHECK 外し・スタッフ給与の確定額の凍結（staff_attendance_confirm の p_labor＝staff_labor_confirmed）・キオスクの在庫タイル（kiosk_stock_levels）。false の間は client は従来（店長は owner 限定の画面を見ない・確定額は送らない・在庫タイルは案内）。 */
export const MIG_0194_APPLIED = true; // ★2026-11-04: 0194（sha16 c6ab2b20dc9b6167）を Agoora が手貼り（1 回で Success）＝verify 19 行が期待値と全行一致 → true
let override0194: boolean | null = null;
export function mig0194On(): boolean { return override0194 ?? MIG_0194_APPLIED; }
export function __set0194ForTest(v: boolean | null): void { override0194 = v; }

/** ★0195（2026-11-05 Agoora 手貼り＝verify 21 行（貼り先証明を含む）が期待値と全行一致・関数 416・表 119・裁定447 差し替え版＋M-73＋裁定447 ④＋M-77 ②③＋M-80 追記②＋裁定450 の 6）:
 *  日ごとの控除ルール（deductions.day_rule always／pick・cast_day_deductions＋cast_day_deductions_set＝kiosk 腕あり）・単位 pay_rate／種別 other（set_deduction 10 引数）・キャスト別の適用（deduction_rule_casts＋set／get）・
 *  LINE の block（line_links.blocked_at＋line_link_block＝service_role／line_link_remove）・スタッフの固定手当の複数行（staff_allowances＋staff_allowances_set・staff_labor_confirmed.allowances＝Σ＝fixed を RPC が検証）。
 *  false の間は client は従来（9 引数の set_deduction は無い＝10 引数の DEFAULT で従来どおり・新画面は出さない）。 */
export const MIG_0195_APPLIED = true; // ★2026-11-05: 0195（sha16 90ed3a2656aed407）を Agoora が手貼り（本文 1 回 Run・事前確認は後になった）＝verify 21 行が期待値と全行一致・md5 8b319af5／3fea3e3f 一致 → true
let override0195: boolean | null = null;
export function mig0195On(): boolean { return override0195 ?? MIG_0195_APPLIED; }
export function __set0195ForTest(v: boolean | null): void { override0195 = v; }

/** ★0196（未起草・便 D で置き場だけ＝2026-11-05）: キオスクの便（裁定448 B 方式・453・§9＝M-103 の保存の腕＝cast_day_deductions_set の cast セルフ腕・kiosk_punch の p_day_deductions・
 *  kiosk_punch_state の day_rules・kiosk_operator_list の判定）。false の間は /mine とキオスクの出勤の「今日の控除」のチェックを出さない（UI は便 D で入れ済み）。 */
export const MIG_0196_APPLIED = true; // ★2026-11-06: 0196（sha16 baab7cbbc665ec4b・裁定456 の 1／457 で再生成）を Agoora が手貼り＝verify 22 行が期待値と全行一致・関数 418・表 119・本文 11 本の md5 一致 → true
let override0196: boolean | null = null;
export function mig0196On(): boolean { return override0196 ?? MIG_0196_APPLIED; }
export function __set0196ForTest(v: boolean | null): void { override0196 = v; }

/** ★0197（未起草・便 E で置き場＝2026-11-05）: 裁定455＝打刻の 3 択目 punch_mode（'store'＝打刻しない）・on_duty_of の確定シフトの窓・register_day_grants（今日だけ許可）。
 *  false の間は punchModeOf が常に 'punch'＝初期設定／店舗設定の 3 択目・レジの柵の文言・実働の分岐はどれも従来どおり。 */
/** ★0198（起草済み・2026-11-06 夜便レーン 3＝裁定458 前借りは「貸付」＋2026-11-07 裁定461／M-120 同乗）: comp_plans の同意の列・advances の本人確認（ack）・cast_loan_grant（p_pin）／cast_loan_repay・view cast_loans／cast_loan_balances・demo_org_reset の wipe 6 表
 *  ＋★6 裁定461＝cast_day_deductions_set の cast 本人経路を forbidden（staff の自店を店側に）・cast_day_applied_of（店が付けた今日の控除の見え方）・kiosk_punch の p_day_deductions は操作担当が解錠中だけ＋出勤の返りに day_applied。
 *  false の間は client の器（待遇プランの同意・貸付の入口の PIN・貸付台帳・代行の出勤直後の「今日の控除」・本人の表示だけ）を出さない＝手貼りは相談役の合図。 */
export const MIG_0198_APPLIED = true;
let override0198: boolean | null = null;
export function mig0198On(): boolean { return override0198 ?? MIG_0198_APPLIED; }
export function __set0198ForTest(v: boolean | null): void { override0198 = v; }

/** ★0199（起草済み・2026-11-09＝★1 裁定459／M-114 line_notify の白名単・★2 裁定466 kiosk_person_claim に cast）: 手貼りは 0198 → フラグ便 → 0199 の順＝相談役の合図。
 *  false の間は client の器（LINE 通知の種類ごとの保存ボタン・本人セッションの cast＝M-125）を出さない。 */
export const MIG_0199_APPLIED = true; // ★2026-11-10: 0199（sha16 a68669f112662a19）を Agoora が手貼り＝検証 9 行が期待値と全行一致（fn 422・set_store_profile 287f6800・kiosk_person_claim bb2f83f6）→ true
let override0199: boolean | null = null;
export function mig0199On(): boolean { return override0199 ?? MIG_0199_APPLIED; }
export function __set0199ForTest(v: boolean | null): void { override0199 = v; }

/** ★0200（起草済み・2026-11-10＝裁定470 お知らせの個別選択・471 スタッフ給与の支払い済み・472 スマホのレジは出勤中だけ・473 キャストのレジ設定を 1 か所に＝sha16 caa775c91eaa0e24）: 手貼りは相談役の合図。
 *  false の間は client の器（個別選択・支払い済み・会計できる卓・auth_register_access を使う入場判定・heartbeat）を出さない＝cast の出勤中・店端末のみの柵は client 側の判定で先に効かせる。 */
export const MIG_0200_APPLIED = true;
let override0200: boolean | null = null;
export function mig0200On(): boolean { return override0200 ?? MIG_0200_APPLIED; }
export function __set0200ForTest(v: boolean | null): void { override0200 = v; }

/** ★0201（裁定474＝打刻設定を BANZEN と同じ形に・M-133＝kiosk_login の 4〜6 桁と本人の PIN 変更・staff_pin_status の旧キー）: 2026-11-11 Agoora 手貼り＝sha16 ccf2d6d61e36da42・529 行・検証 17 行が全行一致（関数 431・表 121）。
 *  true＝本人のスマホ打刻は route /api/punch/self → punch_self_impl（位置は端末・IP はサーバー）・店舗設定の打刻設定の節・本人の PIN 変更・キオスクの出退勤の PIN 4〜6 桁。 */
export const MIG_0201_APPLIED = true;
let override0201: boolean | null = null;
export function mig0201On(): boolean { return override0201 ?? MIG_0201_APPLIED; }
export function __set0201ForTest(v: boolean | null): void { override0201 = v; }

/** ★0201b（起草済み・83d59c5b78778d2a を相談役 11/11 の指示で作り直す＝set_store_profile の白名単から tax_inclusive_display と ar_enabled を外す・set_store_receivable_policy が ar_enabled も書く）: 手貼りは相談役の合図。
 *  false の間＝売掛のスイッチは set_store_receivable_policy（列）と set_store_profile（ar_enabled）の 2 つを書く（0201b の前は RPC が ar_enabled を書かないため）。true＝RPC 1 本だけ（ar_enabled は白名単から外れる）。 */
export const MIG_0201B_APPLIED = true; // ★2026-11-12: 0201b（sha16 b0e1dad4982cfd9b・1,011 行）を Agoora が手貼り＝事前確認 1 行・検証 8 行が期待値と全行一致（fn 431・set_store_profile 376ea335・set_store_receivable_policy e7e0c1b8・set_cast_sensitive d5342c38）→ true
let override0201b: boolean | null = null;
export function mig0201bOn(): boolean { return override0201b ?? MIG_0201B_APPLIED; }
export function __set0201bForTest(v: boolean | null): void { override0201b = v; }

/** ★0201c（裁定480・484＝体入の条件と本採用／見送り・M-146＝新しい商品とカテゴリの既定）: 2026-11-12 Agoora 手貼り＝検証が全行一致。
 *  true＝店舗設定の体入の 2 キー（trial_wage・trial_back）・キャスト詳細の体入の個人の上書き（set_cast_trial）と本採用／見送り（cast_trial_decide）・商品のカテゴリの既定（set_product_category_defaults）。体入の時給を給与に当てる式は入れない。 */
export const MIG_0201C_APPLIED = true;
let override0201c: boolean | null = null;
export function mig0201cOn(): boolean { return override0201c ?? MIG_0201C_APPLIED; }
export function __set0201cForTest(v: boolean | null): void { override0201c = v; }

/** ★0201h（裁定485＝売掛の給与天引きは店の receivable_policy が cast_liability_allowed のときだけ）: 2026-11-12 Agoora 手貼り＝検証が全行一致。
 *  true＝日報の売掛タブの「給与天引き」は cast_liability_allowed の店だけに出す。 */
export const MIG_0201H_APPLIED = true;
let override0201h: boolean | null = null;
export function mig0201hOn(): boolean { return override0201h ?? MIG_0201H_APPLIED; }
export function __set0201hForTest(v: boolean | null): void { override0201h = v; }

/** ★0201e（裁定481＝キャストの締めは店が許可した人だけ・既定 OFF／取り下げ 2 つ／staff_my_work）＋0201e2（キオスクの伝票の読取の直し）: 2026-11-12 Agoora 手貼り＝検証が全行一致（関数 440）。
 *  true＝スタッフ管理の「締めの許可」（set_cast_close）・/mine の取り下げ（drink_claim_withdraw・reservation_withdraw）・スタッフ本人の勤怠（staff_my_work）。 */
export const MIG_0201E_APPLIED = true;
let override0201e: boolean | null = null;
export function mig0201eOn(): boolean { return override0201e ?? MIG_0201E_APPLIED; }
export function __set0201eForTest(v: boolean | null): void { override0201e = v; }

/** ★0201g（作り直し 4・M-156 PIN の重複／推測されやすい PIN／端末ごとのロック／本人の PIN の設定は 24 時間に 5 回／kiosk_staff_list の店長の打刻の許可／ハードの保存の検査／最後の Wi-Fi）: 手貼り＝検証 16 行が全行一致（関数 442）の後に true。
 *  client の文言（weak／taken／too_many・device_locked・pin weak／pin taken）は 28e5f8f9 で先に入れた（貼る前の DB は返さない）。 */
export const MIG_0201G_APPLIED = true;
let override0201g: boolean | null = null;
export function mig0201gOn(): boolean { return override0201g ?? MIG_0201G_APPLIED; }
export function __set0201gForTest(v: boolean | null): void { override0201g = v; }

/** ★0201f（案 1・裁定497-3／499-9）: マイナンバーをアプリ側で暗号化（Vercel の env 2 本）・廃棄の候補を裁定483 に。手貼り＝検証 22 行が全行一致の後に true。
 *  false の間は今のまま（画面の登録は set_cast_sensitive に平文・末尾 4 桁は get_cast_mynumber_masked(p_cast_id)・全桁と CSV は DB の復号）。
 *  true＝登録は /api/cast/mynumber/register（サーバーで暗号化）・末尾 4 桁は /api/cast/mynumber/last4・全桁と CSV はサーバーで復号・廃棄の候補の新しい列・店の年数。 */
export const MIG_0201F_APPLIED = true; // ★2026-11-13 夕: 0201f（sha16 3a7e6d8272b2e0cb・1,197 行）を Agoora が手貼り＝検証 22 行が全行一致（関数 442・表 121・md5 71fdfaac／22106939／b9804c26／760820bc／4b4135d4）→ true
let override0201f: boolean | null = null;
export function mig0201fOn(): boolean { return override0201f ?? MIG_0201F_APPLIED; }
export function __set0201fForTest(v: boolean | null): void { override0201f = v; }

export const MIG_0197_APPLIED = true; // ★2026-11-06: 0197（sha16 f28f737489916c38）を Agoora が手貼り（06:53 UTC・本文 Success）＝verify 17 行が期待値と一致（unique は数え方の差・正本の式では 1）・関数 419・表 120・本文 3 本の md5 一致 → true
let override0197: boolean | null = null;
export function mig0197On(): boolean { return override0197 ?? MIG_0197_APPLIED; }
export function __set0197ForTest(v: boolean | null): void { override0197 = v; }

/** ★0201d（裁定478＝臨時営業／臨時休業を営業日で持つ・price_dow・register_special_open・check_open の門）: 2026-11-13 Agoora 手貼り＝検証 18 行が全行一致（関数 449・表 122）→ true。
 *  true＝開卓のモーダルの臨時営業の問い（店長以上）・キャストとスタッフの案内・特別日の「料金は何曜日と同じ」・日報の印・開卓の見込みの曜日。 */
export const MIG_0201D_APPLIED = true;
let override0201d: boolean | null = null;
export function mig0201dOn(): boolean { return override0201d ?? MIG_0201D_APPLIED; }
export function __set0201dForTest(v: boolean | null): void { override0201d = v; }

/** ★0201i（裁定486＋追補＝お知らせの「確認しました」と出欠）: 2026-11-13 夕 Agoora 手貼り＝検証 18 行が全行一致（関数 447・表 122）→ true。
 *  true＝受け取る側の「確認しました」／出欠（自動の既読をやめる）・作る側の「出欠を取る」と確認／出欠の一覧・ナビとホームの件数＝未確認・未回答・本人の出勤予定に出欠の予定。 */
export const MIG_0201I_APPLIED = true;
let override0201i: boolean | null = null;
export function mig0201iOn(): boolean { return override0201i ?? MIG_0201I_APPLIED; }
export function __set0201iForTest(v: boolean | null): void { override0201i = v; }

/** ★0201l（裁定490-7＝キャストの「体入の条件が終わる日」casts.trial_ends_on）: 2026-11-16 Agoora 手貼り＝検証 8 行が全行一致（関数 450・表 122・casts 21 列）→ true。
 *  true＝給与の集める側（collect）が体入の期間（開始〜trial_ends_on）を読み、体入の式（payOf の trialWageByDay・trialBackExclude＝裁定490）を当てる。false＝casts の体入の列を読まない＝従来と 1 バイト同値。 */
export const MIG_0201L_APPLIED = true;
let override0201l: boolean | null = null;
export function mig0201lOn(): boolean { return override0201l ?? MIG_0201L_APPLIED; }
export function __set0201lForTest(v: boolean | null): void { override0201l = v; }

/** ★0201m（裁定489・相談役■6＝端末のロック中に「名前を選んで入る」一覧 kiosk_unlock_people）: 2026-11-16 Agoora 手貼り＝検証 7 行が全行一致（関数 450・表 122）→ true。
 *  true＝一覧を kiosk_unlock_people（kiosk_login が通す人と同じ＝オーナー・管理者・店長・スタッフ・レジに入れるキャスト・PIN を設定した人）で読む。false＝従来の kiosk_staff_list（店長とスタッフ・has_pin で絞る）。 */
export const MIG_0201M_APPLIED = true;
let override0201m: boolean | null = null;
export function mig0201mOn(): boolean { return override0201m ?? MIG_0201M_APPLIED; }
export function __set0201mForTest(v: boolean | null): void { override0201m = v; }

/** ★0201n（2026-11-18 相談役 C・起票135 の続き＝レジの許可があるキャストが読める列を絞る）: 手貼り前＝false。
 *  true＝キャストの立場のときだけ、レジ（register/page.tsx）と日報（report-board.tsx）のキャストの一覧を register_cast_roster（5 列）で読む
 *  （貼った後は casts の RLS がキャストに自分の行しか返さない）。false＝従来どおり casts を直接読む（0201n の前の RLS＝同じ店の全員）。店長以上・スタッフは常に casts。 */
export const MIG_0201N_APPLIED = true;
let override0201n: boolean | null = null;
export function mig0201nOn(): boolean { return override0201n ?? MIG_0201N_APPLIED; }
export function __set0201nForTest(v: boolean | null): void { override0201n = v; }

/** ★0201q（2026-11-18 16:53 Agoora 手貼り・検証 11 行一致）: set_store_profile の sales_basis・sales_back_default_off／get_cast_sales_subtotal／set_store_line_extra。
 *  true＝LINE の設定の画面がリッチメニューの ID と公式アカウントの ID を set_store_line_extra で保存する（相談役 夜便 ⑤）。
 *  給与の集める側（collect）が sales_basis・sales_back_default_off を読むのは別の便（相談役 夜便 ③＝commit まで・push しない）。 */
export const MIG_0201Q_APPLIED = true;
let override0201q: boolean | null = null;
export function mig0201qOn(): boolean { return override0201q ?? MIG_0201Q_APPLIED; }
export function __set0201qForTest(v: boolean | null): void { override0201q = v; }

/** ★0201r（2026-11-18 夜 起草・相談役 ②＝手貼り前＝false）: 店の端末の入口でキャストが cast_pin で入れる・ロックの既定 5 分（関数 7 本）・テーブルチャージ・連携のリンクの発行し直し。
 *  true＝PIN の設定の画面のロック時間の既定を 5 分に（false＝10 分）・端末のロック中の案内に「あと◯分で解除」を出す（false＝今の文言のまま）。 */
export const MIG_0201R_APPLIED = true; // ★2026-11-18 21:57:44 CC が本番に適用（Agoora の承認・相談役の指示＝手貼りの例外・指紋 3 つ照合・検証 8 行一致）
let override0201r: boolean | null = null;
export function mig0201rOn(): boolean { return override0201r ?? MIG_0201R_APPLIED; }
export function __set0201rForTest(v: boolean | null): void { override0201r = v; }

/** ★0201t（2026-11-19 夜 起草・相談役 ③＝起草と試走まで・手貼り前＝false）: PIN の重なりを照らしていない 3 つの経路（0201g より前・退店から戻した・許可を後から付けた）に印。
 *  true＝PIN の画面に pin_overlap_counts の件数（重なり・未照合）だけを出す（PIN・誰かは出さない）。false＝出さない（関数が無い）。 */
export const MIG_0201T_APPLIED = false;
let override0201t: boolean | null = null;
export function mig0201tOn(): boolean { return override0201t ?? MIG_0201T_APPLIED; }
export function __set0201tForTest(v: boolean | null): void { override0201t = v; }

/** ★0201u（2026-11-20 起草→同日 12:06:50 本番適用＝Agoora の承認で CC が適用・検証 7 行一致→true）: 送りの記録（transport_issue_bulk）を、シフトの許可（can_shift）があるスタッフにも自店だけ開く。
 *  true＝シフトの今日の画面で、シフトの許可があるスタッフにも「送り」と退勤の 2 択（送りを記録して退勤）を出す。false＝スタッフには出さない（退勤だけ）。 */
export const MIG_0201U_APPLIED = true;
let override0201u: boolean | null = null;
export function mig0201uOn(): boolean { return override0201u ?? MIG_0201U_APPLIED; }
export function __set0201uForTest(v: boolean | null): void { override0201u = v; }

/** ★0201v（2026-11-20 起草→同日 18:20:51 本番適用＝Agoora の承認（11/20 18:08 の決定 1）で CC が適用・検証 9 行一致→true）: 今日の送りの一覧（okuri_today_summary）を、自店のスタッフで締めの許可かシフトの許可がある人にも開く。
 *  true＝日報の締めの前の窓で、記録できない人（締めの許可だけのスタッフ）には金額の欄を出さず「記録しないで締める」・一覧を読めない人（締めの許可があるキャスト）には「このまま締める」。false＝今のまま（一覧の読取の失敗で止める）。 */
export const MIG_0201V_APPLIED = true;
let override0201v: boolean | null = null;
export function mig0201vOn(): boolean { return override0201v ?? MIG_0201V_APPLIED; }
export function __set0201vForTest(v: boolean | null): void { override0201v = v; }

/** ★0202a（運営コンソール 版 1・2026-11-20 起草・試走 64/64・本番は未適用＝相談役の読み直しの後）: 運営者の表と関数（ops_operators・ops_org_create ほか）。
 *  true＝/ops の画面と /api/ops/* を開く（requireOperator を通った運営者だけ）。false＝/ops の下と /api/ops/* は全部 404。0202a の適用と検証の後の便で true にする。 */
export const MIG_0202A_APPLIED = true; // ★2026-11-21 12:06:44 本番適用（Agoora の承認 11/20 23:39・CC が適用・検証 18 行とも期待値）＝相談役 11/21 12:10 の P3 で true
let override0202a: boolean | null = null;
export function mig0202aOn(): boolean { return override0202a ?? MIG_0202A_APPLIED; }
export function __set0202aForTest(v: boolean | null): void { override0202a = v; }

/** ★0202b（導入の代行 版 4・2026-11-21 夜 起草・試走は本番 BEGIN…ROLLBACK・本番は未適用）: サポート許可・下書きの代行・LINE 連携の代行・キャストの仮の登録。
 *  true＝運営の「導入を代行する」・店の設定のサポート許可と「導入完了にする」・/setup の「運営が入力」の札と仮の登録の一覧・キャストの画面の「仮の登録」を出す。false＝全部出さない（0202b の関数と表が無い）。
 *  枝 night1121-ops-v2 だけ（push しない）。0202b の適用と検証の後の便で true にする。 */
export const MIG_0202B_APPLIED = true; // ★2026-11-21 21:57:12 本番適用（Agoora が認めた・CC が適用・検証 23 行とも期待値）＝相談役 22:10 の ■3 の通しの後に main へ
let override0202b: boolean | null = null;
export function mig0202bOn(): boolean { return override0202b ?? MIG_0202B_APPLIED; }
export function __set0202bForTest(v: boolean | null): void { override0202b = v; }

/** ★0202e（LINE 連携の確かめを LINE に聞く形に・2026-11-21 夜 起草・試走 19/19・本番は未適用）: onb_line_verify(…, p_result) と ops_org_list の受諾と LINE の確かめの日時。
 *  true＝運営の代行の LINE の 4 段目（確かめ）を押せる（route が Vault のトークンで LINE に聞く）・/ops の「何日前」を受諾と LINE にも出す。false＝押せない（「確かめは次の更新で使えます」）。
 *  枝 night1121-line-verify だけ（push しない）。0202e の適用と検証の後の便で true にする。 */
export const MIG_0202E_APPLIED = true; // ★2026-11-21 23:59:44 本番適用（Agoora が認めた・CC が適用・検証 9 行とも期待値）＝相談役 11/22 0:15 の ■2
let override0202e: boolean | null = null;
export function mig0202eOn(): boolean { return override0202e ?? MIG_0202E_APPLIED; }
export function __set0202eForTest(v: boolean | null): void { override0202e = v; }

/** ★0202f（ホストの骨格・2026-11-22 起草・相談役 0:15 の ■3＝起草と試走まで・本番は未適用）: comp_plans.commission_tiers（歩合の段の表）と guarantee_min の params.unit（'day'＝日給 × 出勤日数）。
 *  true＝collect が commission_tiers を読む・プランの編集の画面に段の表の欄。false＝読まない（列が無い）＝今の計算と 1 バイト同値。
 *  枝 night1122-host-core だけ（push しない）。式は相談役が前後の比べを読んでから合図。 */
export const MIG_0202F_APPLIED = true; // ★2026-11-22 03:02:33 本番適用（Agoora が認めた・CC が適用・検証 9 行とも期待値）＝相談役 11/22 3:00
let override0202f: boolean | null = null;
export function mig0202fOn(): boolean { return override0202f ?? MIG_0202F_APPLIED; }
export function __set0202fForTest(v: boolean | null): void { override0202f = v; }

/** ★0205 v2（起票145／147・相談役 11/24 2:20 の ■2・2026-11-24 起草・試走 36 件・本番は未適用）: 勤務と給与期の「今日」を営業日（biz_date_of）に・set_cast_plan の案 A（日付なし＝営業日の月の 1 日から・下限＝最後に確定した期の翌日）。
 *  true＝待遇の割当の日付の欄の空を「今月（YYYY 年 M 月）分から」・報酬型の保存の文に「（YYYY 年 M 月分から）」・プラン切替の日付の下限を最後に確定した期の翌日に。false＝今のまま（今日以降・空＝今すぐ）。
 *  枝 night1124-0205v2 だけ（push しない）。0205 の適用と検証の後の便で true にする。 */
export const MIG_0205_APPLIED = true; // ★相談役 11/24 4:10 の ■1：0205 版 2 の適用の後の便で true（適用の時刻は台帳）
let override0205: boolean | null = null;
export function mig0205On(): boolean { return override0205 ?? MIG_0205_APPLIED; }
export function __set0205ForTest(v: boolean | null): void { override0205 = v; }

/** ★0206（起票146 案・相談役 11/23 23:10 の ■2＝案まで・枝 emp-history-1124 だけ・main に入れない）: 契約区分の履歴 cast_employment。
 *  true のとき給与の集め（collect）は、期首に有効な契約区分の行を読む（無ければ期の中で最も早い行・履歴が無い人は casts.employment＝今と同じ）。
 *  false＝今と同じ（casts.employment を読む）。本番は未適用。 */
export const MIG_0206_APPLIED = true; // ★相談役 11/24 4:10 の ■2：0206 版 2 の適用の後の便で true（適用の時刻は台帳）
let override0206: boolean | null = null;
export function mig0206On(): boolean { return override0206 ?? MIG_0206_APPLIED; }
export function __set0206ForTest(v: boolean | null): void { override0206 = v; }

/** ★0203（2 号店の段 1・段 2・2026-11-22 起草・相談役 21:40 の ■2＝枝 multi-store-1122・起草と試走まで・本番は未適用）: orgs.pay_day（支払日は会社で 1 つ）・ops_store_add（運営が店を足す）・store_copy_settings（1 店目から写す）・notice_create_at／notice_create_targets_at（店を指定してお知らせ）。
 *  false の間は、店が 1 つの会社も 2 つの会社も今と 1 字も変わらない（今見ている店の切り替え・/setup の柵の新しい決まり・全店の合算も出さない）。 */
export const MIG_0203_APPLIED = true; // ★相談役 11/24 の便【4】：0203 版 4 を 2026-11-24 11:21:19 に CC が適用（Agoora が認めた・事前確認 1 行・本体 1 回・検証 18 行とも期待値・関数 478→483・表 127）の後で true
let override0203: boolean | null = null;
export function mig0203On(): boolean { return override0203 ?? MIG_0203_APPLIED; }
export function __set0203ForTest(v: boolean | null): void { override0203 = v; }

/** ★0208（出勤の時刻の段＝ランクの既定の出勤の時刻・相談役 11/24 夜 N6・枝 shift-rank-time-1124・起草と試走まで・本番は未適用）。
 *  true＝シフトを作るときの初期値に「ランクの時刻」（希望 → 人の基本の働き方 → ランクの時刻 → 営業時間 → 既定）・マスタのランクに時刻の欄。false＝今のまま（列が無い本番で読まない）。 */
export const MIG_0208_APPLIED = true; // ★相談役 11/25 朝の便 M2：0208 を CC が適用した後で true（適用の時刻は台帳）
let override0208: boolean | null = null;
export function mig0208On(): boolean { return override0208 ?? MIG_0208_APPLIED; }
export function __set0208ForTest(v: boolean | null): void { override0208 = v; }

/** ★時間帯の時給（2026-11-24 夕・相談役の便【9】＝docs/tmp/hourly_1124/plan.md の A・枝 hourly-bands-1124・mig なし＝0175 v2 の plan_rate_bands（target 'hourly'）を読むだけ）。
 *  false の間は collect が帯を読まない＝給与の下書きは今と 1 バイト同じ。true にするのは相談役が見た後の便（main に入れる便とは別に決める）。 */
export const HOURLY_BANDS_ON = true; // ★相談役 11/25 の便 D2：true にしてよい（ア〜ウの後）
let overrideHourlyBands: boolean | null = null;
export function hourlyBandsOn(): boolean { return overrideHourlyBands ?? HOURLY_BANDS_ON; }
export function __setHourlyBandsForTest(v: boolean | null): void { overrideHourlyBands = v; }

/** ★0207（運営からのサポートの依頼＝ベル・相談役 11/25 朝の便 M1 で CC が適用）。true＝/ops の会社の詳細に「サポート許可を頼む」・オーナーの要承認（🔔 と HOME のカード）に 1 行。false＝今のまま（表の無い本番で読まない） */
export const MIG_0207_APPLIED = true; // ★相談役 11/25 朝の便 M1：0207 を CC が適用した後で true（適用の時刻は台帳）
let override0207: boolean | null = null;
export function mig0207On(): boolean { return override0207 ?? MIG_0207_APPLIED; }
export function __set0207ForTest(v: boolean | null): void { override0207 = v; }

/** ★0210（起票140＝ホストの初回料金・相談役 11/25 の決め・枝 first-visit-1125・起草と試走まで・本番は未適用）。
 *  true＝開卓の区分を register_open_categories で読む（スタッフ・キャスト・端末も初回を選べる）・初回の卓の札（10 分前に黄色）・時間で終わりの卓の延長の柵と切り替え・料金のマスタの「初回料金」の印と 2 つの選択。
 *  false＝今のまま（列と関数が無い本番で読まない・呼ばない）。請求の鏡（groupDueFull／レシート）は all_in の行が無ければ今と 1 バイト同じ＝旗に依らない。
 *  ★0210 v2（相談役 11/25 の便 F【F5】）true にする条件（全部そろってから）：
 *   ① 0210（版 3）を本番に当て、検証の全行が期待値（関数・表の数の pin・課金ゲートの正本・grants・anon-guard の張り替えも済み）。
 *   ② 税理士の答え（T21・T22＝レシートの書き方 案 R1）＝★版 3（相談役 11/25 の便 G【G4】⑤）: 11/25 に税理士の確認済み（R1 でよい）。
 *   ③ FIRST_VISIT_RECEIPT_R1 を 0210 を当てる便で true にする（今は false のまま）。
 *      FIRST_VISIT_RECEIPT_R1 が false の間は、料金のマスタで「税・サ込みのきっかりの額」を選べない（込みの行が新しく生まれない）。 */
export const MIG_0210_APPLIED = true; // ★相談役 11/25 の便 H1：0210 版 3 を CC が適用した後（2026-11-25 22:39:22）
let override0210: boolean | null = null;
export function mig0210On(): boolean { return override0210 ?? MIG_0210_APPLIED; }
export function __set0210ForTest(v: boolean | null): void { override0210 = v; }

/** ★0210 v2（相談役 11/25 の便 F【F5】）: レシートの書き方 案 R1（込みの行がある伝票は外税の店でも税込みの書き方・（内消費税10%）floor(合計×10/110) の 1 行）。
 *  ★版 3（相談役 11/25 の便 G【G4】⑤）: 税理士の確認済み（2026-11-25・R1 でよい）＝0210 を本番に当てる便で true にしてよい（MIG_0210_APPLIED を true にするのと同じ便）。今は false のまま。
 *  false の間：料金のマスタで「税・サ込みのきっかりの額」を選べない（込みの行が生まれない）・印刷のレシートは R1 の書き方を使わない（今の書き方）。
 *  MIG_0210_APPLIED を true にする条件の ③（上の注）。 */
export const FIRST_VISIT_RECEIPT_R1 = true; // ★相談役 11/25 の便 H1：T21 は税理士の確認済み（R1 でよい）・T22 は税理士に聞く列に残す
let overrideR1: boolean | null = null;
export function firstVisitReceiptR1On(): boolean { return overrideR1 ?? FIRST_VISIT_RECEIPT_R1; }
export function __setFirstVisitReceiptR1ForTest(v: boolean | null): void { overrideR1 = v; }

/** ★0211（スタッフの招待の続き＝出し直し・取り消し・メールの結果の監査・相談役 11/25 の便 D1 で CC が適用）。true＝招待の一覧に出し直す・メールで送り直す・取り消す・期限切れ（30 日まで）。 */
export const MIG_0211_APPLIED = true; // ★相談役 11/25 の便 D1：0211 を CC が適用した後で true（適用の時刻は台帳）
let override0211: boolean | null = null;
export function mig0211On(): boolean { return override0211 ?? MIG_0211_APPLIED; }
export function __set0211ForTest(v: boolean | null): void { override0211 = v; }

/** ★0215（相談役 11/25 の便 D1 で起草・F2 で CC が適用）: メール無しのスタッフの初期パスワードを店が出し直す（監査の関数 staff_password_reissue_note）。false＝出し直しのボタンを出さない（関数の無い本番で呼ばない）。 */
export const MIG_0215_APPLIED = true; // ★相談役 11/25 の便 F2：0215 を CC が適用した後で true（2026-11-25 17:05:51）
let override0215: boolean | null = null;
export function mig0215On(): boolean { return override0215 ?? MIG_0215_APPLIED; }
export function __set0215ForTest(v: boolean | null): void { override0215 = v; }

/** ★0310（束 SETUPPW・12/9 起草・当てない）: メール無しの店長の初期パスワードをオーナーが出し直す（柵・セッションを消す・監査の関数 staff_password_reissue_manager_note）。false＝店長の行に出し直しのボタンを出さない・route は 404（関数の無い本番で呼ばない）。0310 を本番に当てて検証の全行が ok の後に true。 */
export const MIG_0310_APPLIED = true; // ★門 5（相談役 12/11 11:45 の決め 3）：0310 を CC が適用した後で true（2026-12-11 12:26:43）
let override0310: boolean | null = null;
export function mig0310On(): boolean { return override0310 ?? MIG_0310_APPLIED; }
export function __set0310ForTest(v: boolean | null): void { override0310 = v; }

/** ★0312（束 SETUPPW 版 3・12/10 起草・当てない・食い違い 408）: スタッフ・キャストの初期パスワードを出し直した後に、その人のセッションを消す（auth_sessions_revoke_reissue）。false＝今のまま（呼ばない）。 */
export const MIG_0312_APPLIED = true; // ★門 5（相談役 12/11 11:45 の決め 3）：0312 を CC が適用した後で true（2026-12-11 12:26:49）
let override0312: boolean | null = null;
export function mig0312On(): boolean { return override0312 ?? MIG_0312_APPLIED; }
export function __set0312ForTest(v: boolean | null): void { override0312 = v; }

/** ★0213（起票159 勤務時間の丸めを給与に・相談役 11/25 の D4・枝 round-break-1125・起草と試走まで・本番は未適用）。
 *  true＝給与（collect）・勤怠の表・/mine が丸めの履歴（punch_round_rules＝変えた営業日から効く）を読んで時間を数える・店舗設定の丸めの欄は set_punch_round で書く。
 *  false＝今のまま（表の無い本番で読まない・丸めの欄は set_store_profile の 3 キー）＝給与の下書きは今と 1 バイト同じ。 */
export const MIG_0213_APPLIED = true; // ★相談役 11/25 の便 E2：0213 を CC が適用した後で true（適用の時刻は台帳）
let override0213: boolean | null = null;
export function mig0213On(): boolean { return override0213 ?? MIG_0213_APPLIED; }
export function __set0213ForTest(v: boolean | null): void { override0213 = v; }

/** ★0214（起票158 の 2 休憩の打刻・相談役 11/25 の D5・枝 round-break-1125・版 2 を 2026-11-25 19:48:14 に本番適用（CC が適用・相談役 11/25 の便 G3）・旗 true）。
 *  true＝打刻の画面に「休憩」「休憩終了」（休憩を使う店だけ）・端末のキャストは名前を押した時に状態を読んでボタンを出し分ける・給与と勤怠の表が休憩（punch_breaks）を引く。
 *  false＝今のまま（表の無い本番で読まない・端末のキャストは「出勤」「退勤」の 2 つ）。 */
export const MIG_0214_APPLIED = true; // ★相談役 11/25 の便 G3：0214 版 2 の適用の後
let override0214: boolean | null = null;
export function mig0214On(): boolean { return override0214 ?? MIG_0214_APPLIED; }
export function __set0214ForTest(v: boolean | null): void { override0214 = v; }

/** ★0209（【D8】起票155 の 2＝運営者の管理・相談役 11/25 の決め・枝 ops-admin-1125・起草と試走まで・本番は未適用）。
 *  true＝/ops/operators（管理者だけ＝運営者を足す・招待の出し直し・止める／戻す・役を変える・認証アプリのリセット）・/ops/me（自分のパスワードの変更）・
 *  requireOperator が認証アプリのリセットの後の古いセッションを通さない（opsSessionStaleOf）・invite-accept が運営者のパスワードの決め直しを運営の記録に残す。
 *  false＝今のまま（0209 の列と関数が無い本番で読まない・呼ばない）。0209 の適用と検証の後の便で true にする。 */
export const MIG_0209_APPLIED = true; // ★相談役 11/25 の便 E3：0209 を CC が適用した後で true（適用の時刻は台帳）
let override0209: boolean | null = null;
export function mig0209On(): boolean { return override0209 ?? MIG_0209_APPLIED; }
export function __set0209ForTest(v: boolean | null): void { override0209 = v; }

/** ★0212（窓口の段 1・裁定426 の改め・相談役 11/25 の決め【D7】・枝 inquiry-1125・便 F1 で CC が適用）。
 *  true＝マスタ › 店舗・運用に「運営への問い合わせ」（/master/inquiry・オーナーと店長）・要承認（🔔）の「運営から」に返事の件数・/ops/inquiries（一覧・返事・状態・ポイント・取り消し・2 店目を足す）。
 *  false＝今のまま（表と関数の無い本番で読まない・route は 404）。 */
export const MIG_0212_APPLIED = true; // ★相談役 11/25 の便 F1：0212 を CC が適用した後で true（2026-11-25 17:05:45）
let override0212: boolean | null = null;
export function mig0212On(): boolean { return override0212 ?? MIG_0212_APPLIED; }
export function __set0212ForTest(v: boolean | null): void { override0212 = v; }

/** ★0216（起票165・相談役 11/25 の便 I【I2】で起草・11/26 の便 K1 で CC が適用 2026-11-26 12:48:07）。
 *  初回の区分のセットの行が区分なしの行に覆われる並びを、並べ替え（pricing_rule_reorder）と行の保存（set_pricing_rule）でも DB が断る（'first visit shadowed'）。
 *  3 本（set_pricing_rule_first を含む）が同じ判定（内部専用の pricing_first_visit_cover_of／pricing_first_visit_shadowed_ids）を読む。
 *  画面は変えない（ruleErrJa が日本語を出すだけ）。検査（verify:nox-first-visit）が旗の後ろで DB の柵を確かめる。 */
export const MIG_0216_APPLIED = true; // ★相談役 11/26 の便 K1：0216 を CC が適用した後（2026-11-26 12:48:07）
let override0216: boolean | null = null;
export function mig0216On(): boolean { return override0216 ?? MIG_0216_APPLIED; }
export function __set0216ForTest(v: boolean | null): void { override0216 = v; }

/** ★0217（起票167・相談役 11/26 の便 L1 で CC が適用 2026-11-26 14:42:01）。延長指名料の額（店で一律の 1 つ）を書く set_ext_shimei_fee。
 *  true＝料金マスタの「指名・同伴料金」の枠に延長指名（ON／OFF・額の欄・中央の保存）＝「セット・延長」の枠の ON／OFF は外す。
 *  false＝今のまま（ON／OFF は「セット・延長」の枠・額の欄なし）。 */
export const MIG_0217_APPLIED = true; // ★相談役 11/26 の便 L1：0217 を CC が適用した後（2026-11-26 14:42:01）
let override0217: boolean | null = null;
export function mig0217On(): boolean { return override0217 ?? MIG_0217_APPLIED; }
export function __set0217ForTest(v: boolean | null): void { override0217 = v; }

/** ★0218（自動で延長する店の延長指名料・相談役 11/26 の M3）。true＝自動延長の店でも延長のブロックごとに本指名 1 人あたりの延長指名料を足す（check_time_charge_apply）。
 *  料金の画面の「自動で延長する店では、今は加算しません」を出さない（起票 355）。2026-11-27 09:49:37 CC が適用（当てる合図 1・検証 7 行 ok）。 */
export const MIG_0218_APPLIED = true;
let override0218: boolean | null = null;
export function mig0218On(): boolean { return override0218 ?? MIG_0218_APPLIED; }
export function __set0218ForTest(v: boolean | null): void { override0218 = v; }

/** ★0233（裁定511-10・食い違い #174・相談役 11/26 22:10 の段イ）。set_store_profile の punch_methods に cast_kiosk（店の端末でキャストが打刻するか）。
 *  true＝「キャストの打刻：使わない」は self と cast_kiosk を OFF にし、kiosk（店の端末の打刻＝スタッフ・店長も）は残す＝端末はキャストの名前だけ消してスタッフの段は出す。
 *  false＝今のまま（使わない＝kiosk ごと OFF＝端末はスタッフの段も出さない・DB は cast_kiosk を 'bad punch_methods' で断る）。0233 を貼って検証が全部 ok の後に true。 */
export const MIG_0233_APPLIED = true; // ★2026-11-27 09:49:27 CC が適用（相談役の当てる合図 1・検証 8 行 ok）
let override0233: boolean | null = null;
export function mig0233On(): boolean { return override0233 ?? MIG_0233_APPLIED; }
export function __set0233ForTest(v: boolean | null): void { override0233 = v; }

/** ★0224（裁定508（提案）・相談役 11/26 夜便 N の N3・起草と試走まで）。延長パターンの数の上限（裁定385・0173 の 1 店 3 本・'too many extension'）を撤去。
 *  true＝料金マスタの「延長パターン」は件数だけ（上限の表記・超過の警告・4 件目を送らない先回りを外す）・初期設定 v5 は延長パターンを全部入れる・
 *    レジの延長パターンの一覧は多くても選べる形（今の時間帯に合うものを上・時間帯の表記・高さを抑えてスクロール）。
 *  false＝今のまま（上限 3 の表記と先回り・初期設定は 3 本まで・レジの一覧は凍結メニューの順）。0224 の適用と検証の後の便で true にする。 */
export const MIG_0224_APPLIED = false; // ★0224 は 2026-11-27 11:58:29 に本番へ当たった。true にするのは相談役の指示（下読みの 0224 の 1 の確かめ）の後
let override0224: boolean | null = null;
export function mig0224On(): boolean { return override0224 ?? MIG_0224_APPLIED; }
export function __set0224ForTest(v: boolean | null): void { override0224 = v; }

/** ★0245（#93・裁定515-1・11/27 Agoora の決め）。LP（/lp・/lp-next）の相談のフォームの送り先 /api/lp/inquiry（表 lp_inquiries・関数 lp_inquiry_submit）と運営の /ops/leads。
 *  true＝フォームの「送信」で本当に送る・運営へメール（中身なし）・運営コンソールに「LP の相談」。false＝route は 404・/ops/leads は 404・帯にリンクを出さない（フォームは送って失敗の文を出す）。
 *  入れる順＝0245 を本番に当てて検証の全行が ok の後に、この旗を true にした client を push（READY の当てる順）。 */
export const MIG_0245_APPLIED = true; // ★0245 を当てた後で true（当てた時刻をここに書く）
let override0245: boolean | null = null;
export function mig0245On(): boolean { return override0245 ?? MIG_0245_APPLIED; }
export function __set0245ForTest(v: boolean | null): void { override0245 = v; }

/** ★322 の 2（Agoora 2026-11-29「来店の窓に、付く区分の案内を出す」・mig＝resv_charge_322＝番号は当てる便で振る）。予約から開く伝票にサーバが初めの料金の区分を付ける mig の後の画面。
 *  true＝予約を「来店」にする窓に、付く区分の名前の案内（「料金区分: ○○」）を出す（窓を開いたときに register_open_categories を予約の店で 1 回読む）。
 *  false＝今のまま（読まない・出さない＝mig の前は予約から開く伝票に区分が付かないので、案内を出すと食い違う）。resv_charge_322 を本番に当てて検証の全行が ok の後に true。 */
export const MIG_RESV_CHARGE_322_APPLIED = true; // ★resv_charge_322（mig 0256 の中の 322）を本番に適用＝2026-11-29 19:30:32 JST（検証 34 行とも ok・相談役 11/29 19:40 の合図）
let overrideResvCharge322: boolean | null = null;
export function migResvCharge322On(): boolean { return overrideResvCharge322 ?? MIG_RESV_CHARGE_322_APPLIED; }
export function __setResvCharge322ForTest(v: boolean | null): void { overrideResvCharge322 = v; }

/** ★0281（束 E・裁定583・途中で帰るお客様）。表 check_leaves・check_leave_share（記録して入金）・check_leave_record（記録だけ）・柵を会計 A（9 (c)・427 ⑤ の読み替え）・E-Q5／E-Q6。
 *  true＝卓に「途中で帰る」の入口と窓・入金の窓の 1 行・人数と延長と席の移動の止めを「会計 A に入金がある時」に・行の削除の止めをその行の会計に（字「入金のあった会計の行は消せません」）。
 *  false＝今のまま（入口を出さない・check_leaves を読まない・入金が 1 件でもあれば止める）。0278〜0281 を本番に当てて検証の全行が ok の後に true。 */
export const MIG_0281_APPLIED = true; // ★0278〜0281 を本番に適用＝2026-12-08 14:17:22〜14:20:48 JST（検証の全行が期待どおり・相談役 12/8 の合図）
let override0281: boolean | null = null;
export function mig0281On(): boolean { return override0281 ?? MIG_0281_APPLIED; }
export function __set0281ForTest(v: boolean | null): void { override0281 = v; }

/** ★0282（束 E・32／145／149 案 A）。入金のあった伝票は丸めとカード手数料を固める（checks.pay_fee_rates_snap・check_pay・check_group_due）。
 *  true＝レジの残額の鏡（dueSettingsOf）は入金があれば伝票の丸め・手数料の率は伝票に固めた率。false＝今のまま（開いている伝票は店の今の丸めと率）。0282 を本番に当てて検証の全行が ok の後に true。 */
export const MIG_0282_APPLIED = true; // ★0282 を本番に適用＝2026-12-08 14:20:49 JST（検証の全行が期待どおり・名指しの参考の行 1 つ＝i md5 checks）
let override0282: boolean | null = null;
export function mig0282On(): boolean { return override0282 ?? MIG_0282_APPLIED; }
export function __set0282ForTest(v: boolean | null): void { override0282 = v; }

/** ★0279（延長指名の作り替え ②請求・裁定567・568・525）: 0278（器）と0279（請求）を当てたら true。
 *  true＝給与の集め（collect）が comp_plans.hon_ext_back／jonai_ext_back と check_ext_nominations・checks.free_nom_back を読む（延長指名のバック・無料の指名の除外）。
 *  false＝読まない（列と表が無い）＝今の計算と 1 バイト同値。DB の旗（feature_flags 'ext_nom_v2'）を true にするのは、これが本番に出た後。 */
export const MIG_0279_APPLIED = true; // ★0278・0279 を本番に適用＝2026-12-08 14:17:22／14:20:44 JST（検証の全行が期待どおり）
let override0279: boolean | null = null;
export function mig0279On(): boolean { return override0279 ?? MIG_0279_APPLIED; }
export function __set0279ForTest(v: boolean | null): void { override0279 = v; }

/** ★0283（束 E-2・裁定583 追記 1・12/8 の人数の決め・頼み 2-b）。始まりの時刻を直す（check_set_started_at）・人数の決め（check_set_people は今居る人数だけ・check_people_join・check_line_set_qty）・'leave copied'。
 *  true＝会計タブの時間のカードに「着席 ◯:◯◯ 直す」（店長以上・入金が 1 件も無い時）・卓の「＋」の窓「セットを足しますか」・セットの行と延長の行の「人数を直す」・'leave copied' の字。
 *  false＝今のまま（入口を出さない・「＋」は前の確かめ）。0283 を本番に当てて検証の全行が ok の後に true。 */
export const MIG_0283_APPLIED = true; // ★0283 を本番に適用＝2026-12-08 18:52:24 JST（検証 14 行とも期待どおり・相談役 12/8 夜の合図）
let override0283: boolean | null = null;
export function mig0283On(): boolean { return override0283 ?? MIG_0283_APPLIED; }
export function __set0283ForTest(v: boolean | null): void { override0283 = v; }

/** ★0284・0285（束 E-2・裁定583 追記 2・3・T-5〜T-10）。先の時刻の帰る・卓の「◯時で終わり」・時刻を過ぎた後の答え（帯）・居続けた分・会計確定の柵。
 *  0284 だけでは答えの柵が無い＝画面（S2〜S6）は MIG_0285_APPLIED が true の時だけ出す。入店が先の時刻の卓の「入店の時刻で記録」（17:45 の件の案 A）は MIG_0284_APPLIED で出す。 */
export const MIG_0284_APPLIED = true; // ★0284 を本番に適用＝2026-12-08 18:52:25 JST（検証 14 行とも期待どおり）
let override0284: boolean | null = null;
export function mig0284On(): boolean { return override0284 ?? MIG_0284_APPLIED; }
export function __set0284ForTest(v: boolean | null): void { override0284 = v; }
export const MIG_0285_APPLIED = true; // ★0285 を本番に適用＝2026-12-08 18:52:26 JST（検証 8 行とも期待どおり）
let override0285: boolean | null = null;
export function mig0285On(): boolean { return override0285 ?? (MIG_0285_APPLIED && MIG_0284_APPLIED); }
export function __set0285ForTest(v: boolean | null): void { override0285 = v; }

/** ★0286（束 E-2 の続き・相談役 12/8 夜の案 1）。反映の返りのセットの額＝セットの行の和（画面の「セット ¥X ＋ 延長 ¥Y ＝ 合計 ¥Z」は返りをそのまま出す＝そこの client の差し替えは無い）・check_line_set_qty の対象に人数単位の VIP の行。
 *  true＝VIP の行（入店の VIP チャージ・VIP 料金（延長））にも「人数を直す」を出す。false＝今のまま（セットと延長の行だけ）。0286 を本番に当てて検証の全行が ok の後に true。 */
export const MIG_0286_APPLIED = true; // ★0286 を本番に適用＝2026-12-08 19:32:55 JST（検証 7 行とも期待どおり・相談役 12/8 夜の合図）
let override0286: boolean | null = null;
export function mig0286On(): boolean { return override0286 ?? MIG_0286_APPLIED; }
export function __set0286ForTest(v: boolean | null): void { override0286 = v; }

/** ★0287（束 E-2 版 2・相談役 12/8 夜の a・b）。a＝帰る時刻が入店と同じ分なら入店の時刻で記録（サーバも同じ分を通す）・b＝反映の返りの延長の額は全部の会計の延長の行の和（画面は返りをそのまま出す）。
 *  true＝「途中で帰る」の窓で、入店と同じ分の時刻を入店の時刻として通す（赤い字を出さない）。false＝今のまま。0287 を本番に当てて検証の全行が ok の後に true。 */
export const MIG_0287_APPLIED = true; // ★0287 を本番に適用＝2026-12-08 23:36:17 JST（検証 8 行とも期待どおり・相談役 12/8 夜の合図）
let override0287: boolean | null = null;
export function mig0287On(): boolean { return override0287 ?? MIG_0287_APPLIED; }
export function __set0287ForTest(v: boolean | null): void { override0287 = v; }

/** ★案 Y（12/9）: 途中で帰る方の払い方＝割り勘の目安・同じ伝票（会計 A）への先払い（mig 03yy＝payments.leave_id・check_pay の p_leave_id・check_group_paid は先払いを数えない・'below prepaid'）。
 *  true＝「記録して、この額を入金する」が「記録だけ（check_leave_record）→ 会計 A の先払いの窓（額の既定＝目安・p_leave_id）」になる。false＝今の会計 B の道（check_leave_share）のまま。
 *  03yy を本番に当てて検証の全行が ok の後に true。番号が決まっても名前は替えない（中身の名前）。 */
export const MIG_LEAVE_Y_APPLIED = true; // ★0307（案 Y）を本番に適用＝2026-12-12 15:20:17 JST（検証の全行が期待どおり・相談役 12/12 15:20 の合図＝門 7）
let overrideLeaveY: boolean | null = null;
export function migLeaveYOn(): boolean { return overrideLeaveY ?? (MIG_LEAVE_Y_APPLIED && MIG_0287_APPLIED && MIG_0285_APPLIED); }
export function __setLeaveYForTest(v: boolean | null): void { overrideLeaveY = v; }

/** ★0291（束 F・裁定571／572＝月 2 回払い B-1・裁定575-1＝前払の源泉 案 A・食い違い 134＝日払いの上限を外す）。
 *  true＝前払の窓に源泉の見込みと説明の 1 行・給与の集計が前払の源泉（daily_pays の purpose／biz_date）を読む・店舗設定に「支払いの回数」。
 *  false＝今のまま（前払は源泉 0 の字・新しい列を読まない・支払いの回数の欄を出さない）。0291 を本番に当てて検証の全行が ok の後に true。 */
export const MIG_0291_APPLIED = true; // ★0291 を本番に適用＝2026-12-10 13:22:04 JST（検証の全行が期待どおり・相談役 12/10 13:55 の合図＝門 3）
let override0291: boolean | null = null;
export function mig0291On(): boolean { return override0291 ?? MIG_0291_APPLIED; }
export function __set0291ForTest(v: boolean | null): void { override0291 = v; }

/** ★0292（束 T・起票168＝旧 0221 の載せ直し・裁定579／584・12/8 夜便の下書き・本番は未適用）。出勤の時刻の段＝前の期の売上で期が替わる営業日に段を自動で付け替える
 *  （表 shift_tiers・shift_tier_runs・shift_tier_assignments・shift_tier_exclusions と RPC shift_tier_*）。
 *  true＝「営業時間・定休日」に段の表と今の期の段の一覧（手の直し・対象外・今すぐ判定・作成済みのシフトをそろえる）・ホームのお知らせ枠に付け替えの 1 枚。
 *  false＝今のまま（表の無い本番で読まない・画面に何も足さない）。 */
export const MIG_0292_APPLIED = true; // ★0292 を本番に適用＝2026-12-10 13:22:27 JST（検証の全行が期待どおり・相談役 12/10 13:55 の合図＝門 3）
let override0292: boolean | null = null;
export function mig0292On(): boolean { return override0292 ?? MIG_0292_APPLIED; }
export function __set0292ForTest(v: boolean | null): void { override0292 = v; }

/** ★0293（束 T・裁定579 の 2 つ目・12/8 夜便の下書き・本番は未適用）。シフトの時間（出勤を組める時間・曜日ごと・null＝営業時間と同じ）＝store_business_hours の列 shift_start_hm／shift_end_hm と RPC set_store_shift_hours。
 *  true＝「営業時間・定休日」の曜日の行に「シフトの時間」の 2 欄・新しいシフトの初めの時刻と時間の外の黄の警告の物差しをシフトの時間に。
 *  false＝今のまま（列を select しない＝列の無い本番で 400 にならない）。 */
export const MIG_0293_APPLIED = true; // ★0293 を本番に適用＝2026-12-10 13:22:39 JST（検証の全行が期待どおり・相談役 12/10 13:55 の合図＝門 3）
let override0293: boolean | null = null;
export function mig0293On(): boolean { return override0293 ?? MIG_0293_APPLIED; }
export function __set0293ForTest(v: boolean | null): void { override0293 = v; }

/** ★売掛の束（PLAN_AR_1208・食い違い 238・239・Agoora 12/8「全部推奨で」・mig 0298＝番号は仮）。
 *  true＝店舗設定 › 税と請求 の「売掛」に 2 段目のスイッチ「キャストの給与から天引きできる」と「雇用のキャストは 1/4 まで」（set_store_receivable_policy の 3 引数＝p_cap_quarter）・
 *        日報の売掛タブに「◯月の給与で天引き予定」と「印を外す」（receivable_unmark_deduct）・印のある売掛にも「回収を登録」（Q4）。
 *  false＝今のまま（2 段目を出さない・2 引数で呼ぶ・印の後は「次回給与で天引き予定」だけ）。0298 を本番に当てて検証の全行が ok の後に true。 */
export const MIG_0298_APPLIED = true; // ★0298 を本番に適用＝2026-12-10 13:22:55 JST（検証の全行が期待どおり・相談役 12/10 13:55 の合図＝門 3）
let override0298: boolean | null = null;
export function mig0298On(): boolean { return override0298 ?? MIG_0298_APPLIED; }
export function __set0298ForTest(v: boolean | null): void { override0298 = v; }

/** ★0311（束 OPSTESTER・12/9）。運営の画面の会社の詳細で、作った後にテスターの印を付ける／外す（ops_org_set_tester・運営の管理者だけ）。
 *  true＝詳細の「契約」にテスターの今の形と「テスターにする／テスターを外す」（管理者だけ）・route /api/ops/orgs/[id]/tester が通る。
 *  false＝今のまま（出さない・route は 404）。0311 を本番に当てて検証の全行が ok の後に true。 */
export const MIG_0311_APPLIED = true; // ★0311 を本番に適用＝2026-12-10 13:23:14 JST（検証の全行が期待どおり・相談役 12/10 13:55 の合図＝門 3）
let override0311: boolean | null = null;
export function mig0311On(): boolean { return override0311 ?? MIG_0311_APPLIED; }
export function __set0311ForTest(v: boolean | null): void { override0311 = v; }

/** ★0313（番号＝相談役 12/11 20:10 の決め・束 N の 1 節 版 2・相談役 12/9 の決め D-1）。読みだけの見込みの RPC check_open_estimate（本物の開卓の関数を保存点の中で通して戻す）。
 *  true＝開卓の窓の見込みを check_open_estimate の返りで出す（合計＝開卓の直後の伝票の合計・明細の名前のまま・指名料と同伴料も額つき・幅 480px 以下は内訳を畳む）。
 *  false＝今のまま（open-estimate.ts の openEstimateOf の 3 行）。mig を本番に当てて検証の全行が ok の後に true。 */
export const MIG_OPENEST_APPLIED = true; // ★0313 を本番に適用＝2026-12-12 15:20:32 JST（検証の全行が期待どおり・相談役 12/12 15:20 の合図＝門 7）
let overrideOpenEst: boolean | null = null;
export function migOpenEstOn(): boolean { return overrideOpenEst ?? MIG_OPENEST_APPLIED; }
export function __setOpenEstForTest(v: boolean | null): void { overrideOpenEst = v; }
/** ★0315（門 10・相談役 12/12 23:40 の 1-a）: 指名の種別の変更（指名料・同伴料の自動の行）と紹介を外すのを、先払い（leave_id 付きの入金）の後も止めない。
 *  false＝今のまま（入金が 1 件でもあれば止める・先払いも数える）。true＝先払いを数えない（ふつうの入金はどの会計でも止める＝DB の v_paycnt と同じ）。
 *  mig 0315 を本番に当てて検証の全行が ok の後に true（画面だけ先に開くと押せて DB が 'has payments' で断る）。 */
export const MIG_0315_APPLIED = true; // ★門 10: 0315 を 2026-12-13 03:04:01 に CC が本番に適用（相談役 12/13 03:00 の合図）
let override0315: boolean | null = null;
export function mig0315On(): boolean { return override0315 ?? (MIG_0315_APPLIED && migLeaveYOn()); }
export function __set0315ForTest(v: boolean | null): void { override0315 = v; }
/** ★0316（食い違い 9・相談役 12/13 00:20）: 待遇プランの切替日＝2 つの画面で選べる月を同じに（確定した月は選べない）・同じ月は上書き・入口（報酬型の保存・体入・本採用）は月の 1 日。
 *  false＝今のまま。mig 0316（set_cast_plan の同じ月の上書き・cast_trial_decide の月の 1 日）を本番に当てて検証の全行が ok の後に true。 */
export const MIG_0316_APPLIED = true; // ★門 10: 0316 を 2026-12-13 03:04:17 に CC が本番に適用（相談役 12/13 03:00 の合図）
let override0316: boolean | null = null;
export function mig0316On(): boolean { return override0316 ?? (MIG_0316_APPLIED && mig0205On()); }
export function __set0316ForTest(v: boolean | null): void { override0316 = v; }
/** ★0319（門 17・288・Agoora 12/14 の決め 問い 4＝分析の画面だけ）: 分析の画面のランキング・売上カテゴリ・時間帯を、締めた日（日報の行がある営業日）の伝票だけで数える。
 *  false＝今のまま（get_cast_ranking・store_category_aggregate・store_hourly_aggregate＝会計済みの全部）。mig 0319 を本番に当てて検証の全行が ok の後に true（先に true にすると関数が無く読み込みに失敗）。 */
export const MIG_0319_APPLIED = true; // ★便 2（12/15）: 0319 を本番に当てて検証の全行が合った後（相談役の判定＝本文の md5 は 0a9f32b4・ddf305f9・554623cf に読み替え）
let override0319: boolean | null = null;
export function mig0319On(): boolean { return override0319 ?? MIG_0319_APPLIED; }
export function __set0319ForTest(v: boolean | null): void { override0319 = v; }
/** ★0330（門 18a・相談役 12/14 夜 13-2）: 顧客の来店回数・最終来店・累計・来店履歴・顧客の一覧・分析の主要客と再来店を、伝票のお客様の全員で数える（累計は人数で等分・端数は最初の 1 人）。
 *  false＝今の札の字（累計利用額は「伝票の最初のお客様に全額」）。mig 0330 を本番に当てて検証の全行が ok の後に true（数は DB の関数だけが変わる・画面は札の字だけ）。 */
export const MIG_0330_APPLIED = true; // ★便 3（12/15）: 0330 を台本で本番に当てた（20:01:08）・検証の 5 本の md5 が全部合った後
let override0330: boolean | null = null;
export function mig0330On(): boolean { return override0330 ?? MIG_0330_APPLIED; }
export function __set0330ForTest(v: boolean | null): void { override0330 = v; }
/** ★0330: 累計利用額の札（顧客の詳細・顧客の一覧の窓で同じ字） */
export function totalSpendLabelOf(on: boolean = mig0330On()): string { return on ? "累計利用額（人数で等分）" : "累計利用額（伝票の最初のお客様に全額）"; }
/** ★0359（便 E の取消の理由・12/21 夜・下書き・当てない）: 入金の無い伝票は取消の理由が任意（check_void が空の理由を断るのは入金の行がある時だけ）。当てるまで画面は今のまま（理由は必須）。 */
export const MIG_0359_APPLIED = true; // ★12/22 10:14:47 に CC が台本（apply_mig.mjs）で当てた（相談役の合図・sha256 f922ae99…・当てた後の md5 145e5e79・数 589／146／164）
let override0359: boolean | null = null;
export function mig0359On(): boolean { return override0359 ?? MIG_0359_APPLIED; }
export function __set0359ForTest(v: boolean | null): void { override0359 = v; }
/** ★0360（便 5・Agoora の決め 案 2・12/22）: レジ＋顧客の権限のあるスタッフが、自店のボトルキープの残量・棚・タグ名を直せる（bottle_keep_update）。会計前の行は断る。当てる前はスタッフは見るだけ。 */
export const MIG_0360_APPLIED = true;
let override0360: boolean | null = null;
export function mig0360On(): boolean { return override0360 ?? MIG_0360_APPLIED; }
export function __set0360ForTest(v: boolean | null): void { override0360 = v; }
/** ★0362（便 6・月報の新規客・リピート客・リピート率）: month_report_new_repeat（締めた営業日ごと 1 行）。当てるまで月報は「—」で、関数を呼ばない。 */
export const MIG_0362_APPLIED = true; // ★12/23 11:55:44 に CC が台本（apply_mig.mjs）で当てた（相談役の合図・版 2・sha256 d87c3f1b…・当てた後の md5 c2d54dd5・数 590／146／164）
let override0362: boolean | null = null;
export function mig0362On(): boolean { return override0362 ?? MIG_0362_APPLIED; }
export function __set0362ForTest(v: boolean | null): void { override0362 = v; }
/** ★0366（締めるキャストの現金支出・Agoora の決め 12/25 08:20）: cast_close_cash_totals（店の全員分の合計 2 つだけ）。当てるまで締めの欄は今のまま（自分の行だけを読む）で、関数を呼ばない。 */
export const MIG_0366_APPLIED = true; // ★12/25 10:30:45 に CC が台本（apply_mig.mjs）で当てた（相談役の合図・sha256 1778494b…・台本と役は全部合った・数 591／146／164）
let override0366: boolean | null = null;
export function mig0366On(): boolean { return override0366 ?? MIG_0366_APPLIED; }
export function __set0366ForTest(v: boolean | null): void { override0366 = v; }

/** ★0368（店の端末のログアウト・Agoora の決め 12/25 15:24・相談役 15:50）: kiosk_device_signout（店長か経営者の PIN で通す・監査を残す）。当てるまでボタンを出さず、関数も呼ばない。 */
export const MIG_0368_APPLIED = true; // ★12/25 17:56:09 に CC が台本（apply_mig.mjs）で当てた（相談役の合図・sha256 deeaa8d6…・台本と役は全部合った・数 592／146／164）
let override0368: boolean | null = null;
export function mig0368On(): boolean { return override0368 ?? MIG_0368_APPLIED; }
export function __set0368ForTest(v: boolean | null): void { override0368 = v; }

/** ★0367（打刻をスマホだけに・Agoora の決め 12/25・相談役 15:55）: 「本人のスマホだけ」の選び・スタッフと店長のスマホの打刻（staff_punch_self_impl／staff_break_self_impl）・端末の打刻の断り。当てるまで画面は今のまま・関数も呼ばない。 */
export const MIG_0367_APPLIED = true; // ★12/26 05:38:02 に CC が台本（apply_mig.mjs）で当てた（相談役の合図・sha256 fe9c9c96…・台本と役 30 場面は全部合った・数 595／146／164）
let override0367: boolean | null = null;
export function mig0367On(): boolean { return override0367 ?? MIG_0367_APPLIED; }
export function __set0367ForTest(v: boolean | null): void { override0367 = v; }
