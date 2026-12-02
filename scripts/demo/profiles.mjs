import fs from "node:fs"; // ★便 P175-prep P-6: CANON fixture を読む（フラグ true でだけ）
import { RULES_0175_APPLIED, OKURI_4WAY_APPLIED } from "./rules-0175-flag.mjs"; // ★便 P175-prep: flag.ts の鏡（suite が同値を pin）
// ★便 X-13c（2026-10-09・X-13-15／16）: デモ 6 店の差別化＝1 店 1 プロファイル（仮決め＝docs/demo/store_profiles_20261009.md の表と対・Agoora の赤入れで X-13d）。
//   gen-demo.mjs（payload 生成）と verify-nox-demo-profiles.ts（6 店の設定が表どおりの pin）が同じ定数を読む。
//   軸: template（331 の 5 種・キャバクラは LUNA／ACE の 2 店で規模違い）／sys（報酬制度の ON/OFF）／back（率％型 3 店・4 段階型 3 店）／price（価格帯の札）／
//       basis（勤務時間の計算基準）／okuri（送りの基本額 0＝なし）／receivable（売掛）／reopen（締め解除フロー）／confirm（キャスト確認）／shift（必要人数と充足・不足の型）。
export const PROFILES = {
  // ★2026-11-17 夜（相談役 Y2c・host_gap_1117.md ② の A と B）: 7 店目＝ホストクラブ（架空 CLUB VESPER）。夜 1 部・12 名・業態は今の選択肢のキャバクラ（ホストの業態は mig が要る＝set_store_profile の biz_type）
  host: { template: "cabaret", nominations: true, scale: "中（キャスト 12・夜 1 部・初回 60 分 1,500 円）", sys: { hourly: true, backs: true, norms: false, bonus: false, points: false, sales_slide: false, point_slide: false },
    back: "unit4", u4: { hon: 0, jonai: 0, dohan: 0, free: 0 }, u4cast: { hon: 200, jonai: 200, dohan: 200, free: 200 }, price: "初回 60 分 1,500 円・セット 7,000・延長 3,000・本指名 3,000・場内 2,000・TC 4,000・サ 30%",
    basis: "punch", okuri: 0, okuriMode: null, receivable: "customer_only" /* ★2026-11-18 夜: Y2c の "customer" は stores の CHECK に無い（初回の reset の load で発覚） */, reopen: false, confirm: false, normAxes: [], employment: "委託", dailyPay: false, wishMode: "shift",
    showcase: "ホスト＝本指名 1,000・場内 500・同伴 2,000・ドリンク 200（ヘルプにも）・売掛はお客様の売掛だけ・計上は締めた伝票",
    shift: { base: 8, fri_sat: 10, fill: "full", pattern: [8, 8, 8, 8, 10, 10, 8] } },
  muse: { template: "cabaret", attributeServing: true, nominations: true, scale: "小（キャスト 5・月 281 伝票・客単価 1.1 万）", sys: { hourly: true, backs: true, norms: true, bonus: false, points: false, sales_slide: true, point_slide: false, /* ★便 X13-H H-7（裁定412・348 追補）: MUSE は売上軸（pt のデモは NOIR） */ sales_rate: true }, // ★348 追補2（便 N1014 B-1／B-4）: 業態キャバクラ・指名 ON（源泉が指名なしのため gen-demo が本指名／場内／同伴を注入＝併用と売上歩合が 9 月で発火） // ★裁定348: 併用（売上段＋pt 段）＋売上歩合（商品バック plan_rate 10%）＋ノルマ 4 軸＋送り実費
    back: "rate", rate: { cast: 30, champ: 20, bottle: 15, glass: 15, soft: 10, food: 10 }, price: "低（セット 5,500・指名なし・シャンパン 8,800〜16,500）",
    basis: "punch", okuri: 1000, okuriMode: "actual", receivable: "disabled", reopen: false, confirm: false, normAxes: ["days", "dohan", "sales", "shimei"], employment: "委託", dailyPay: false, wishMode: "shift",
    showcase: "併用＝売上段と pt 段の高い方（pay.ts max）・売上歩合＝商品バック 10%・ノルマ 4 軸・送り実費",
    shift: { base: 3, fri_sat: 4, fill: "full", pattern: [3, 3, 4, 3, 4, 4, 3] } },
  luna: { template: "cabaret", scale: "中（キャスト 15・月 462 伝票・客単価 1.7 万）" /* ★Y2b: 7→15 */, sys: { hourly: true, backs: true, norms: true, bonus: false, points: false, sales_slide: false /* ★2026-11-18（相談役 B）: 報酬率スライドだけ */, point_slide: false }, // ★裁定348: 売上半月＋ドリンク区分別＋日数・同伴ノルマ＋送り定額（達成ボーナスは LILY へ）
    back: "unit4", u4: { hon: 0.10, jonai: 0.08, dohan: 0.08, free: 0.05 }, u4cast: { hon: 500, jonai: 400, dohan: 400, free: 300 }, food: false, price: "中（セット 4,500〜6,500・指名 3,000・シャンパン 11,000〜66,000）",
    basis: "punch", okuri: 1000, okuriMode: "flat", receivable: "customer_only", reopen: true, confirm: false, normAxes: ["days", "dohan"], employment: "委託", dailyPay: false, wishMode: "shift",
    showcase: "半月スライド（前半／後半の 2 行）・ドリンク区分別（本／場内／同伴／フリーの円）・日数・同伴ノルマ・送り定額 1,000",
    shift: { base: 4, fri_sat: 5, fill: "full", pattern: [4, 4, 5, 4, 5, 5, 4] } },
  noir: { template: "lounge", scale: "大（キャスト 8・月 506 伝票・客単価 2.7 万＝最高価格帯）", sys: { hourly: true, backs: true, norms: true, bonus: false, points: true, sales_slide: false, point_slide: true }, // ★裁定348: pt 月次・本指名件数・S／A＋商品 pt・指名バック＋指名ノルマ＋送りなし
    back: "unit4", u4: { hon: 0.12, jonai: 0.10, dohan: 0.10, free: 0.06 }, u4cast: { hon: 600, jonai: 500, dohan: 500, free: 300 }, food: false, price: "高（セット 8,000〜14,000・指名 3,000〜5,000・シャンパン 16,500〜165,000）",
    basis: "shift", okuri: 0, okuriMode: null, receivable: "customer_only", reopen: true, confirm: true, normAxes: ["shimei"], employment: "委託", dailyPay: false, wishMode: "shift",
    showcase: "ポイントスライド月次＋本指名の件数基準・対象 S／A（標準は対象外）・商品 pt・指名ノルマ・送りなし",
    shift: { base: 5, fri_sat: 6, fill: "short", pattern: [4, 5, 3, 5, 4, 6, 5] } },
  ace: { template: "cabaret", scale: "大（キャスト 7・月 485 伝票・客単価 1.9 万＝キャバクラの 2 店目・規模違い）", sys: { hourly: true, backs: true, norms: true, bonus: false, points: false, sales_slide: true }, // ★裁定348: 売上月次＋指名・商品バック＋売上・指名ノルマ＋送り実費（達成ボーナスは LILY へ）
    back: "unit4", u4: { hon: 0.10, jonai: 0.08, dohan: 0.08, free: 0.05 }, u4cast: { hon: 500, jonai: 400, dohan: 400, free: 300 }, food: false, price: "中〜高（セット 7,000〜8,000・指名 3,000・シャンパン 11,000〜110,000）",
    basis: "punch", okuri: 1000, okuriMode: "flat", okuriTiers: [{ code: "near", name: "近距離", amount: 500 }, { code: "mid", name: "中距離", amount: 1000 }, { code: "far", name: "遠距離", amount: 1500 }] /* ★裁定414 追補: ACE＝定額徴収 3 段（0180 前は client が読まない） */, receivable: "customer_only", reopen: true, confirm: true, normAxes: ["sales", "shimei"], employment: "委託", dailyPay: false, wishMode: "shift",
    slideApply: "next", /* ★便 P173（裁定395 追補1）: ACE のプランは前期の実績で当期の時給（ひなの 10 月＝¥3,500）。他 5 店は null＝店設定（current） */
    showcase: "月次売上スライド（前期の実績で判定・ひなの 10 月＝時給 ¥3,500）・指名・商品バック・売上・指名ノルマ・送り実費",
    shift: { base: 4, fri_sat: 5, fill: "short", pattern: [3, 4, 4, 2, 5, 3, 4] } },
  lily: { template: "girlsbar", attributeServing: true, scale: "中（キャスト 6・月 594 伝票・客単価 1.0 万）", sys: { hourly: true, backs: true, norms: true, bonus: true, points: false, sales_slide: false, wage_cut_rule: true /* ★便 SH-UI-a A-1: 雇用の店＝就業規則に減給の定めあり（I-5 ④の提案が出る） */ }, // ★裁定348: 雇用・確定シフト基準＋達成ボーナス＋日払い＋日数ノルマ＋送り店負担
    back: "rate", rate: { cast: 25, champ: 20, bottle: 15, glass: 15, soft: 10, food: 0 }, price: "低（チャージ 3,300〜3,850・指名なし・シャンパン 8,800〜22,000）",
    basis: "shift", okuri: 0, okuriMode: null, receivable: "disabled", reopen: false, confirm: false, normAxes: ["days", "sales"], /* ★348 追補2（B-2）: 達成ボーナスの目標＝売上（cast_norms.sales_target）のため sales も採用 */ employment: "雇用", dailyPay: true, wishMode: "shift",
    showcase: "雇用（源泉 0・確定シフト基準）・達成ボーナス 10,000・日払い 2 件（先月）＝明細で天引き・日数ノルマ・送り店負担（控除なし）",
    shift: { base: 3, fri_sat: 4, fill: "full", pattern: [3, 3, 3, 4, 4, 4, 3] } },
  nest: { template: "snack", scale: "小（キャスト 5・月 507 伝票・客単価 0.8 万）", /* ★348 追補2（B-4）: 業態スナック（旧 bar） */ sys: { hourly: true, backs: true, norms: false, bonus: false, points: false, sales_slide: false }, // ★裁定348: スライドなし・固定＋期限付き保証（期限切れ済み）＋ノルマなし・休み希望のみ＋送り定額
    back: "rate", rate: { cast: 20, champ: 15, bottle: 10, glass: 10, soft: 5, food: 0 }, price: "低（テーブルチャージ 1,100・指名なし・シャンパン 8,800〜16,500）",
    basis: "punch", okuri: 1000, okuriMode: "flat", receivable: "disabled", reopen: false, confirm: false, normAxes: [], employment: "委託", dailyPay: false, wishMode: "off_only",
    showcase: "スライドなし・固定時給・体験入店の保証時給は期限切れ済み（基本時給に戻る）・ノルマなし・店の既定＝休み希望のみ・送り定額 1,000",
    shift: { base: 3, fri_sat: 4, fill: "short", pattern: [2, 3, 2, 3, 3, 4, 2] } },
};
export const PROFILE_CODES = Object.keys(PROFILES);
/** ★便 P175-prep P-6（裁定418 CANON 型・2026-10-23）: RULES_0175_APPLIED=true のとき MUSE を CANON 型に差し替える（docs/demo/fixtures/canon_stores.json の code CANON）。false＝null＝payload 不変 */
export function canonOf(code) {
  if (!RULES_0175_APPLIED || code !== "muse") return null;
  const fx = JSON.parse(fs.readFileSync(new URL("../../docs/demo/fixtures/canon_stores.json", import.meta.url), "utf8"));
  return fx.stores.find((s) => s.code === "CANON") ?? null;
}
/** ★便 P175-prep P-7（裁定414 S-4）: 送りの方式＝OKURI_4WAY_APPLIED=true のとき LILY 'store'（店負担）／NOIR 'none'。false＝PROFILES の値（actual／flat／null）＝payload 不変 */
export function okuriModeOf(code) {
  if (OKURI_4WAY_APPLIED) { if (code === "lily") return "store"; if (code === "noir") return "none"; }
  return PROFILES[code]?.okuriMode ?? null;
}
/** ★X-13-21（便 X-13d-1・仮決め）: 待遇プランが 1 本だけの店に 2〜3 本目を足す（源泉 nox_demo_all.json の compensation_plans は不変＝gen-demo が末尾に足し、キャストは順番に割り振る）。
 *  NOIR は源泉で 3 本・LILY は源泉 1 本（live の 3 本中 2 本はデモ内で手入力されたもの＝reset で消える）・ACE は源泉 1 本（売上スライド）のまま＝相談役ブロック「ACE はプラン 0 のまま（仕様）」に合わせ据え置き（実体は 1 本）。 */
/** ★X-13-26（便 X-13d-2a・仮決め）: 代表キャストの前借り（先月の中旬＝{$m:-1,d:15}・open）＝先月分の確定（finalize hook）で天引き済み・当月に繰越なし。0＝入れない */
/** ★裁定338（0168・便 P168・仮決め）: スライドの判定期間と段＝ACE 月次（売上・源泉の日次閾値 30k／70k／120k を月規模へ）・NOIR 月次（ポイント）・LUNA 半月（売上）・他は daily（スライドなし）。
 *  9 月分は reset の finalize hook で凍結明細に反映される（再確定不要）。 */
export const SLIDES = {
  ace: { period: "monthly", sales: [{ at: 800000, wage: 3000 }, { at: 1200000, wage: 3500 }, { at: 1600000, wage: 4500 }] },
  noir: { period: "monthly", points: [{ at: 60, wage: 4000 }, { at: 120, wage: 4500 }, { at: 200, wage: 5000 }], ranks: ["S", "A"] }, // ★2026-11-17 夜（相談役 Y2a）: 件数の段（basis hon_count・本指名 3／6／10 件）を外し判定基準を売上に戻す（＝待遇プランの「売上で決める形にする」と同じ形・11/16 Agoora「外して良い」）。NOIR は店の軸がポイント＝売上スライドは使わない（sys.sales_slide false＝段は空）。pt の段と対象ランク S／A は不変 // ★裁定343（0170・便 W5-2b）: 判定基準＝本指名の件数（月次 3／6／10 件）・対象ランク S／A（default の 3 名は対象外＝base）
  luna: { period: "half" }, // ★2026-11-18（相談役 B）: LUNA は報酬率スライドだけ＝売上の段（40 万／70 万／100 万）を外した（sys.sales_slide も false）
  muse: { period: "monthly", sales: [{ at: 300000, wage: 2200 }, { at: 500000, wage: 2500 }, { at: 800000, wage: 3000 }], points: [{ at: 10, wage: 2300 }, { at: 20, wage: 2600 }, { at: 40, wage: 3000 }] }, // ★348 追補2（B-1）: pt 段は注入した指名（本 3／場内 1／同伴 2 pt）で届く値へ // ★裁定348: 併用＝同一プランに売上段と pt 段（pay.ts は max＝高い方）
};
/** ★裁定348 追補1（便 DM-1 D-2b）: 体験入店プラン（スライド・バックなし・基本時給は店ごと）＋各店 1 名を割当＋期限付き保証時給（set_cast_guarantee の 3 行形＝直前行 valid_to／保証行 {base, guarantee:true}／戻し行）。
 *  from／to は R からの相対日（3 営業日＝R〜R+2）。NEST だけ期限切れ済み（R-5〜R-3）＝基本時給に戻った状態。cast は代表キャスト以外から名前で固定（台本で使う りな／れいな は避ける） */
export const TRIAL = {
  muse: { base: 1500, gua: 2300, from: 0, to: 2, cast: "まり" },
  luna: { base: 2000, gua: 3000, from: 0, to: 2, cast: "まい" },
  noir: { base: 2500, gua: 3500, from: 0, to: 2, cast: "こころ" },
  ace: { base: 2200, gua: 3200, from: 0, to: 2, cast: "るな", guaFromMonthStart: true, guaToRel: -2 }, // ★便 PR-1 R-3（裁定416）: 保証＝当月 1 日〜R−2（開始日を明示）・R−1 以降は基本 2,200＝10 月の支給が 2 行（保証／基本）
  lily: { base: 1300, gua: 1800, from: 0, to: 2, cast: "ゆな" },
  nest: { base: 1200, gua: 1800, from: -5, to: -3, cast: "レン" },
  host: { base: 0, gua: 1500, from: 0, to: 2, cast: null }, // ★Y2c: ホストの体験入店のプランだけ置く／★2026-11-18 夜（相談役 ④）: 体入のキャストは置かない（12 名の役割が決まっている＝ハルは 50 万台の段）
};
/** ★便 P173（ex_plan M173-2）: スタッフの器（0172）を live で見せる店＝staff 2 名（雇用＝staff の membership・委託＝manager の membership。users は 4 固定＝memberships の 1 ユーザー 1 アクティブ）＋7 日の打刻。他 4 店は無し */
export const STAFF_DEMO = { muse: { employee: 1300, contractor: 2000 }, luna: { employee: 1400, contractor: 2200 },
  /* ★便 X13-H H-12 ④: 他 4 店＝店長は月給（雇用・時給 0＋月額）・スタッフは時給（アルバイト） */ noir: { parttime: 1500, monthly: 320000 }, ace: { parttime: 1400, monthly: 300000 }, lily: { parttime: 1200, monthly: 260000 }, nest: { parttime: 1200, monthly: 250000 }, host: { parttime: 1300, monthly: 300000 } /* ★Y2c */ };
/** ★2026-11-17 夜（相談役 Y2b）: CLUB LUNA＝報酬率スライドのデモ。キャストを 7→15 に（源泉の LUNA のキャストを写す＝勤務時間・売上・指名の目標に倍率・写真は写し元と同じ＝reset の後の hook で複写）。
 *  写し元に体入（まい）と代表（みさき）は使わない。名前は他の LUNA のキャストと重ならない */
export const EXTRA_CASTS = {
  // ★Y2c: ホスト 12 名＝源泉（LUNA の写し）7 名＋5 名（名前は HOST_CAST_NAMES で付け替え）
  //   ★2026-11-18 夜（相談役 ④）: id を HOST-CAST-001〜012 にそろえる（写真＝NEST-CAST-001〜012 の写し・006〜012 がレオ〜ジン）。売上は HOST_PLAN で決める（scale は目標の写しにだけ効く）
  host: [
    { id: "HOST-CAST-008", name: "ミナト", from: "HOST-CAST-006", scale: 1 },
    { id: "HOST-CAST-009", name: "ソウマ", from: "HOST-CAST-006", scale: 1 },
    { id: "HOST-CAST-010", name: "ハル", from: "HOST-CAST-007", scale: 1 },
    { id: "HOST-CAST-011", name: "ルイ", from: "HOST-CAST-007", scale: 1 },
    { id: "HOST-CAST-012", name: "ジン", from: "HOST-CAST-007", scale: 1 },
  ],
  luna: [
    { id: "LUNA-CAST-101", name: "ひまり", from: "LUNA-CAST-003", scale: 0.7 },
    { id: "LUNA-CAST-102", name: "つばさ", from: "LUNA-CAST-004", scale: 0.8 },
    { id: "LUNA-CAST-103", name: "ゆず", from: "LUNA-CAST-006", scale: 0.9 },
    { id: "LUNA-CAST-104", name: "しずく", from: "LUNA-CAST-007", scale: 1.0 },
    { id: "LUNA-CAST-105", name: "あいり", from: "LUNA-CAST-002", scale: 0.6 },
    { id: "LUNA-CAST-106", name: "るり", from: "LUNA-CAST-004", scale: 0.6 },
    { id: "LUNA-CAST-107", name: "ここな", from: "LUNA-CAST-006", scale: 0.7 },
    { id: "LUNA-CAST-108", name: "みゆ", from: "LUNA-CAST-007", scale: 0.8 },
  ],
};
/** ★Y2b: 報酬率スライドの段（comp_plans.pay_rate_tiers・reward_axis 'pay_rate'・slide_streak_n＝連続 2 期）。相談役 11/17 の表のうち、今の器で表せる行だけ。
 *  表せない行（入れていない）: 70〜89%＝バック 70%・90〜100%＝バック 50%（据え置きの段ではバックの倍率が効かない＝査定にしないと効かない）／301% 以上＝総報酬 70%（境の上限 300%）。
 *  外した範囲は 1 つ下の段に入る（70〜100%＝据え置き・300% 超＝総報酬 75%）。境は「以上」で当たる＝「x% 以下」は次の段を x.1 から */
export const PAY_RATE_DEMO = {
  luna: { streak: 2, tiers: [
    { at_pct: 0, up_amount: 1000 },          // 40% 以下 → +1,000 円（次の期から）
    { at_pct: 40.1, up_amount: 500 },        // 41〜50% → +500 円
    { at_pct: 50.1, up_amount: 300 },        // 51〜60% → +300 円
    { at_pct: 60.1 },                        // 61〜100% → 据え置き（バック 100%）
    { at_pct: 100.1, pay_pct: 90, back_mult: 0 },   // 101〜130% → 総報酬 90%・バックなし
    { at_pct: 130.1, pay_pct: 85, back_mult: 0 },   // 131〜200% → 85%
    { at_pct: 200.1, pay_pct: 80, back_mult: 0 },   // 201〜250% → 80%
    { at_pct: 250.1, pay_pct: 75, back_mult: 0 },   // 251% 以上 → 75%（301% 以上の 70% は境の上限で表せない）
  ] },
};
/** ★2026-11-17 夜（相談役 Y2d）: 会計の丸め＝業態で決める（クラブ系＝キャバクラ・ラウンジ・クラブ・ホストは 1,000 円／スナック・ガールズバー・バーは 100 円・どちらも切り上げ）。
 *  業態は payload の stores.settings_json.biz_type（MUSE は店名 SNACK だが業態はキャバクラ＝裁定 N1014 B-4）。器は既存（stores.round_unit／round_mode を伝票に写す・check-calc roundAmount）＝計算の式は不変 */
export const BIZ_TYPE_OF = { muse: "snack", luna: "cabaret", noir: "lounge", ace: "cabaret", lily: "girlsbar", nest: "bar", host: "host" /* ★2026-11-18 夜（相談役 ④）: 0201o（11/18 手貼り）で業態 'host' が入った */ }; // ★2026-11-18（相談役 B）: デモの業態を店名に合わせる（MUSE＝スナック・NEST＝バー）。業態を読むのは初期設定の最初の選択と保存の検査だけ（デモの店は setup_done＝true＝影響なし）
/** ★2026-11-18（相談役 B）: 丸めの単位は店ごとに種で決める（業態から導かない）＝MUSE・LILY・NEST 100 円／LUNA・NOIR・ACE 1,000 円・どれも切り上げ */
export const ROUND_UNIT_OF = { muse: 100, luna: 1000, noir: 1000, ace: 1000, lily: 100, nest: 100, host: 1000 /* ★Y2c */ };
export function billRoundOf(code) { return { round_unit: ROUND_UNIT_OF[code] ?? 1, round_mode: "up" }; }
/** ★2026-11-18（相談役 B）: 月の売上の目標＝丸めを入れた後の実績に合わせ直した値（payload の store_sales_targets と検査 dp(2-3) ±1% の基準）。源泉の値は SRC_MONTH_GROSS に控える */
export const SRC_MONTH_GROSS = { muse: 3180000, luna: 7860000, noir: 13680000, ace: 9240000, lily: 5720000, nest: 4060000 };
export const MONTH_GROSS_TARGET = { muse: 3175700, luna: 7857000, noir: 13678000, ace: 9268000 /* ★2026-12-02（相談役 13:33）: VIP 料金の行を VIP の席だけにした後の実績（前 9,505,000） */, lily: 5711200, nest: 4053500, host: 22339000 /* ★2026-11-18 夜（相談役 ④）: ホスト＝LUNA の写し × 2.85 の丸めた後の実績 */ }; // 丸めた後の月の実績（2026-11-18 の生成・_report.json monthGross）
/** ★Y2c: ホストの源泉＝LUNA の源泉を写す（店・人・料金・プラン・伝票の目標など）。名前と料金とバックはここで上書き */
export const HOST_SOURCE = { from: "DEMO-CAB-01", storeId: "DEMO-HOST", code: "HOST", name: "CLUB VESPER", service_bps: 3000,
  // ★2026-11-18 夜（相談役 ④）: 写真の番号（HOST-CAST-NNN.jpg＝NEST-CAST-NNN.jpg の写し）に合わせる＝001〜005＝ユウキ・カイト・ハヤト・リョウ・シン（NEST の元の写真）／006〜012＝レオ〜ジン（11/18 に Agoora が足した写真）
  castNames: { "HOST-CAST-001": "ユウキ", "HOST-CAST-002": "カイト", "HOST-CAST-003": "ハヤト", "HOST-CAST-004": "リョウ", "HOST-CAST-005": "シン", "HOST-CAST-006": "レオ", "HOST-CAST-007": "アキラ" },
  staffNames: { "HOST-STAFF-001": "加藤", "HOST-STAFF-002": "佐々木" },
  // 料金（host_gap ②）：初回 60 分 1,500 円＝セットのカテゴリ「初回」1,049 円（＋サ 30%・税 10%＝1,500）／通常 セット 7,000・延長 3,000（30 分）・本指名 3,000・場内 2,000・テーブルチャージ 4,000
  set: { regular: 7000, minutes: 60, ext: 3000, extMinutes: 30, first: 1049 }, nomination: { hon: 3000, jonai: 2000, dohan: 0 }, tableCharge: 4000,
  plan: { name: "VESPER Standard", base: 0, hon: 1000, jonai: 500, dohan: 2000 },
  grossScale: 2.85 /* ★2026-11-18 夜（相談役 ④）: LUNA の写しの売上の目標（日・月・ヘッダ）を 2.85 倍＝本指名の伝票で人ごとの段（小計 30〜380 万）をまかなう */ };
/** ★2026-11-18 夜（相談役 ④）: ホストの人ごとの先月の売上（小計＝税・サ料の前）の目標と、指名・ヘルプの数。生成器が本指名（場内）の伝票を人ごとの目標へ割り振る（段の境から離す）。
 *  レオ＝No.1・幹部（最上位の段＋幹部手当）／アキラ 300 万以上 65%／ミナト 200 万台 60%／ソウマ 100 万台 55%／ハル 50 万台 50%／ルイ 30 万台 45%／ジン・ユウキ 30 万未満 40%／
 *  カイト・ハヤト・リョウ＝新人（最低保証 16 万）／シン＝ヘルプ中心（場内の小計 20 万 × 40%＝8 万＋ドリンク 200 円 × 50＝1 万）。ほかの人もヘルプのドリンクを少し。 */
export const HOST_PLAN = {
  ratio: 1.43, // 小計 → 請求額（サ 30%・税 10%）の目安
  casts: {
    レオ: { sub: 3800000, hon: 105, dohan: 8, drinks: 10 }, アキラ: { sub: 3300000, hon: 92, dohan: 7, drinks: 10 }, ミナト: { sub: 2500000, hon: 70, dohan: 5, drinks: 12 },
    ソウマ: { sub: 1500000, hon: 45, dohan: 3, drinks: 12 }, ハル: { sub: 750000, hon: 25, dohan: 2, drinks: 14 }, ルイ: { sub: 400000, hon: 15, dohan: 1, drinks: 14 },
    ジン: { sub: 220000, hon: 10, dohan: 0, drinks: 12 }, ユウキ: { sub: 180000, hon: 9, dohan: 0, drinks: 12 }, カイト: { sub: 100000, hon: 6, dohan: 0, drinks: 8 },
    ハヤト: { sub: 80000, hon: 5, dohan: 0, drinks: 8 }, リョウ: { sub: 60000, hon: 4, dohan: 0, drinks: 8 }, シン: { sub: 200000, jonai: 14, drinks: 50, jonaiOnly: true },
  },
};
/** ★2026-11-18 夜（相談役 ④）: 売上歩合の段（小計の 40〜65%・境 30／50／100／200／300 万）。
 *  basis＝'due'（今）：判定は請求額＝境 × 1.43・率 ÷ 1.43（custom_back_defs.value は integer＝小数の率は入らない→累積の率を整数に寄せる＝小計で 40.0／44.3／50.1／54.3／60.1／64.4% 相当）。
 *  basis＝'subtotal'（③＝collect が sales_basis を読む便が出た後）：判定と率を小計のまま（境 30〜300 万・率 40〜65%）＋店の鍵 sales_basis＝'subtotal'・sales_back_default_off＝true。★切り替えはこの 1 か所（HOST_COMMISSION_BASIS）。
 *  ★2026-11-19 朝（相談役 ③）: 小計の基準へ切り替えた（売上の基準の便 e2e7caee の後）。行の名前から「相当」を外す（小計の素の率）。生成器の人ごとの割り振りも小計で数える（ratio は請求額の基準へ戻すときだけ）。 */
export const HOST_COMMISSION_BASIS = "subtotal";
export const HOST_TIERS = [{ at: 0, pct: 40 }, { at: 300000, pct: 45 }, { at: 500000, pct: 50 }, { at: 1000000, pct: 55 }, { at: 2000000, pct: 60 }, { at: 3000000, pct: 65 }];
export function hostCommissionDefsOf(basis = HOST_COMMISSION_BASIS, ratio = HOST_PLAN.ratio) {
  const cum = HOST_TIERS.map((t) => (basis === "subtotal" ? t.pct : Math.round(t.pct / ratio)));
  const man = (y) => `${y / 10000} 万円`;
  return HOST_TIERS.map((t, i) => ({
    key: `tier${i}`,
    name: basis === "subtotal"
      ? (i === 0 ? `売上歩合（小計の ${t.pct}%）` : `売上歩合の加算（小計 ${man(t.at)}〜・小計の ${t.pct - HOST_TIERS[i - 1].pct}%）`)
      : (i === 0 ? `売上歩合（小計の ${t.pct}% 相当）` : `売上歩合の加算（小計 ${man(t.at)}〜・小計の ${t.pct - HOST_TIERS[i - 1].pct}% 相当）`),
    basis: "sales", value: i === 0 ? cum[0] : cum[i] - cum[i - 1],
    cond: i === 0 ? null : { metric: "sales", min: basis === "subtotal" ? t.at : Math.round(t.at * ratio) },
  }));
}
/** ★0202f（ホストの骨格 B・2026-11-22・枝 night1122-host-core）: VESPER の売上歩合の段を自由設計のバック 6 行からプランの段の表（comp_plans.commission_tiers）へ移す。
 *  true＝VESPER Standard と VESPER 新人に表 [0:40, 30 万:45, 50 万:50, 100 万:55, 200 万:60, 300 万:65]・自由設計のバック 6 行は作らない。false＝今のまま（6 行）。
 *  本番のデモは今のまま（0202f が本番に入るまで main に入れない）。 */
export const HOST_COMMISSION_TIERS_ON = true;
export const hostCommissionTiersOf = () => HOST_TIERS.map((t) => ({ at: t.at, rate: t.pct }));
export const hostStoreSettingsOf = (basis = HOST_COMMISSION_BASIS) => (basis === "subtotal" ? { sales_basis: "subtotal", sales_back_default_off: true } : {});
/** ★2026-11-18 夜（相談役 ④）: レオの幹部手当＝精算調整は控除だけ（加算の口が無い）→ 出勤ボーナスの表（attendance_incentives・宛先をレオだけ・理由「幹部手当」）で先月に 1 件 */
export const HOST_ALLOWANCE = { cast: "レオ", amount: 50000, reason: "幹部手当（役職手当・月額）" };
export const ADVANCES = { host: 0, muse: 50000, luna: 30000, noir: 30000, ace: 30000, lily: 30000, nest: 30000 };
export const EXTRA_PLANS = {
  muse: [{ key: "senior", name: "MUSE Senior", base: 2000, hon: 500, jonai: 300, dohan: 300 }],
  luna: [{ key: "premium", name: "LUNA Premium", base: 3500, hon: 1000, jonai: 500, dohan: 500 }, { key: "rookie", name: "LUNA 新人", base: 2500, hon: 500, jonai: 300, dohan: 300 }],
  noir: [], ace: [],
  lily: [{ key: "senior", name: "LILY Senior", base: 2200, hon: 300, jonai: 200, dohan: 200 }],
  nest: [{ key: "senior", name: "NEST Senior", base: 1800, hon: 300, jonai: 200, dohan: 200 }],
  host: [{ key: "rookie", name: "VESPER 新人", base: 0, hon: 1000, jonai: 500, dohan: 2000, guaranteeMin: 160000, casts: ["カイト", "ハヤト", "リョウ"] }], // ★2026-11-18（相談役 F）: 新人 3 人＝最低保証 160,000 円（8,000 円 × 20 日・月の総支給の床＝バック込みで比べる）／★夜（相談役 ④）: 新人＝カイト・ハヤト・リョウ（シンはヘルプ中心）
};
/** sys_* 9 キー（stores.settings_json）＝PROFILES.sys から。penalties は全店 false（裁定348: sales_rate は MUSE・point_slide は NOIR／MUSE） */
export function sysSettingsOf(code) {
  const s = PROFILES[code].sys;
  return { sys_wage_cut_rule: !!s.wage_cut_rule, /* ★便 SH-UI-a A-1: 就業規則に減給の定めがある（LILY だけ ON・保存先の白名単は 0175） */ sys_hourly: !!s.hourly, sys_backs: !!s.backs, sys_sales_rate: !!s.sales_rate, sys_points: !!s.points, sys_sales_slide: !!s.sales_slide, sys_point_slide: !!s.point_slide, sys_norms: !!s.norms, sys_penalties: s.penalties !== false /* ★便 X13-G W-18 ⑦: 6 店とも送り・前借りを使う＝精算調整・控除は ON（旧 false 固定＝控除・送りタブが空） */, sys_bonus: !!s.bonus }; // ★裁定348: sales_rate もプロファイル（MUSE）
}
/** 商品の分類（gen-demo の行＝type／category）→ バック表の鍵 */
export function backKeyOf(row) {
  if (row.type === "champ") return "champ";
  if (row.type === "bottle") return "bottle";
  if (row.type === "food") return "food";
  if (row.type === "other") return "food";
  if (/キャスト|スタッフ/.test(row.category ?? "")) return "cast";
  if (/ソフト/.test(row.category ?? "")) return "soft";
  return "glass";
}
const r100 = (n) => Math.max(100, Math.round(n / 100) * 100);
/** 率％型: 銘柄別に ±2pt の差（10〜30 に収める）・0 は「—」。4 段階型: 価格×率を 100 円単位・キャストドリンクは定額・フードは 0（—） */
export function backOf(code, row, i) {
  const p = PROFILES[code];
  const key = backKeyOf(row);
  if (p.back === "rate") {
    const base = p.rate[key] ?? 0;
    if (base === 0) return { back_mode: "rate", back_value: 0, unit4_json: null };
    const v = Math.min(30, Math.max(10, base + ((i % 3) - 1) * 2));
    return { back_mode: "rate", back_value: v, unit4_json: null };
  }
  if (key === "food" || (key !== "cast" && !(row.price > 0))) return { back_mode: "unit4", back_value: null, unit4_json: { hon: 0, jonai: 0, dohan: 0, free: 0 } };
  if (key === "cast") { const c = p.u4cast; const m = 1 + ((i % 3) - 1) * 0.2; return { back_mode: "unit4", back_value: null, unit4_json: { hon: r100(c.hon * m), jonai: r100(c.jonai * m), dohan: r100(c.dohan * m), free: r100(c.free * m) } }; }
  const m = 1 + ((i % 3) - 1) * 0.1;
  return { back_mode: "unit4", back_value: null, unit4_json: { hon: r100(row.price * p.u4.hon * m), jonai: r100(row.price * p.u4.jonai * m), dohan: r100(row.price * p.u4.dohan * m), free: r100(row.price * p.u4.free * m) } };
}
/** ★便 P173 T-2（起票110・0174 ★2）: 達成ボーナスの段＝params.thresholds の {pct, amount}（旧形 {pct} は廃止）。sys.bonus の店（MUSE／LILY 等）の全プランに同じ段。
 *  1 段目の amount＝コンポーネントの amount（一覧の互換）。値は従来どおり 100%＝¥10,000（デモの金額は不変）。 */
export const BONUS_TIERS = [{ pct: 100, amount: 10000 }];
/** ★便 P174 T-7b（裁定385 のデモ）: 延長パターン（1 料金ルールに複数・既定に印）。group＝料金ルールの display_group。
 *  ACE＝平日の通常（メイン）に 3 本（30 分 ¥7,000〈既定〉／60 分 ¥13,000／VIP 延長 30 分 ¥9,000＝席種は限定しない＝レジの延長ボタンで 3 択）。他店は従来どおり 1 本。 */
export const EXT_PATTERNS = {
  // ★便 SH-UI-c2 C2-14 ①（相談役案）: ACE は 3 本（上限 3）＝平日通常 60 分 ¥13,000（既定）／週末通常 30 分 ¥4,000（元データの行＝EXT_PATTERNS の外）／VIP 30 分 ¥9,000。平日 30 分 ¥7,000 は外した（4 本目＝上限超え）
  // ★裁定454（2026-11-05・デモデータ便）: ACE＝VIP 席の見本＝平日通常 延長 60／13,000（既定・月〜木）・VIP 延長 60／18,000（seat_kind VIP・月〜木）・週末通常 延長 60／15,000（金土＝extra＝元データの 4,000／30 を置き換え）＝単位は店内で 60 にそろえる
  ace: { group: "平日通常", rows: [
    { key: "ext60", name: "平日通常 延長 60 分", minutes: 60, amount: 13000, isDefault: true },
    { key: "extvip", name: "VIP 延長", minutes: 60, amount: 18000, isDefault: false, seatKind: "VIP" },
  ], extra: { "週末通常": [{ key: "extwe", name: "週末通常 延長", minutes: 60, amount: 15000, isDefault: false }] } },
};
