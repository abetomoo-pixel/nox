// payOf 純関数（NOX の給与計算の心臓部）。
// 実装元: docs/NOX_payOf_精密仕様_モック抽出.md（正本）＋ mock/nox-nightwork-app.html の
//         te（assembler）/ Py（スライド時給）/ fp（階段関数）/ Vy（自由バック）/ uS（売上率）/ vS（商品バック）。
// 原則:
//  - DB を知らない純関数（入力は集計済み plain object・シミュレーターと給与確定が同じ payOf を呼ぶ）。
//  - お金は整数（円）。丸めは money.ts の roundYen/roundPt1 に集約（floor 差替は1箇所）。
//  - 打刻照合（遅刻/当欠の回数算出）は payOf の外＝回数を入力で受ける。
// モック忠実で実装し F2 ゲートで差し替える点（精密仕様 §7）:
//  - 源泉の日数 = 計算期間の暦日数（出勤日数ではない＝T1 回答・裁定23）。日次精算の 5,000 円×日数の扱いは税理士 T17 待ち（裁定431 ⑤＝現状維持）
//  - 送り実費 vs 一律送り代の二重控除ガード = 無し（モック両取り忠実・F2 で仕様決定。
//    okuriDeduct と deductions は分離入力なのでガード追加は payOf 内1箇所で済む）
//  - 売上バック率テーブル = モック値をデフォルト引数に（店設定化は F2 判断）

import { roundYen, roundPt1, floorYen, withholding1021Of } from "./money";
import { canonApplyOf, canonNextWageOf, canonOutcomeOf, type CanonCtx, type CanonOutcome, type NextWage } from "./rules-0175/canon"; // ★便 P175-prep P-5（裁定418）: フラグ true のときだけ collect が input.rules0175 を渡す
import { adjustOf, effectiveAdjustmentsOf, type AdjustmentRow } from "./payroll/adjust"; // 裁定258／264: run 別調整控除（純関数・roundYen は money.ts）
import { ADVANCE_WITHHOLDING_FORMULA, autoWithholdingOf, effectiveWithholdingOf, isAutoWithholdingKind, employeeDeductionLinesOf, employeeDeductionsTotalOf, type EmployeeDeductionRow, type WithholdingKind } from "./payroll/withholding-kind"; // ★裁定432: 源泉区分と控除の入れ方
import { bonusOf, bonusTiersOf } from "./bonus-tiers";
import { bandHourlyOf, type BandSeg } from "./payroll/hourly-bands"; // ★時間帯の時給（枝 hourly-bands-1124・旗 HOURLY_BANDS_ON＝false の間は collect が渡さない＝1 バイト同値） // ★便 P173 T-2（起票110）: 達成ボーナスの多段（純関数）

// ── 型 ────────────────────────────────────────────────────────

export type Slide = { at: number; wage: number };

/** 指名バック方式（mig0086・率バック設計 v1）。undefined は per_count と同義＝既存 fixture 無改変。 */
export type BackMode = "per_count" | "rate";

export type CompPlan = {
  id: string;
  name: string;
  base: number; // 基本時給（裁定282-1: プラン側の時給＝期限なし。「保証時給」はキャスト個別・期限つき＝overrides.guarantee）
  honBack: number; // 円/本（mode='rate' でも保持＝裁定v・切替往復で値が消えない）
  jonaiBack: number;
  dohanBack: number;
  salesSlide: Slide[]; // 日次売上→時給（3段・昇順・最後にマッチした段が有効）
  pointSlide: Slide[]; // 日次pt→時給
  // mig0086: 指名バック方式（hon/jonai 独立＝裁定ii・dohan は円/本据え置き＝裁定i）。
  //   optional＝未指定は per_count（既存プラン・既存テスト fixture が1バイト不変で通る）。
  honBackMode?: BackMode;
  honBackRate?: number | null; // %（0-100）。mode='rate' のとき非 null（RPC/CHECK が保証）
  jonaiBackMode?: BackMode;
  jonaiBackRate?: number | null;
  // mig0114（C1-1 読み経路段）: dohan の対称化＋行型コンポーネント。
  //   ★本段は「読めるようにする」まで＝payOf は一切参照しない（挙動段の v2 で結線）。
  //   optional＋既定 per_count/[]＝既存 fixture・golden（玲奈 5931/125802）が1バイト不変で通る。
  dohanBackMode?: BackMode;
  dohanBackRate?: number | null;
  components?: CompComponent[];
  // ★0202f（2026-11-22 ホストの骨格 B・相談役 0:15 の ■3b）: 歩合の段の表＝[{ at: 売上の下限, rate: %（整数） }]（at の昇順・10 段まで）。
  //   売上の全額 × 届いた段の率・丸めは 1 回。表がある人は既定の売上歩合の表（DEFAULT_SALES_BACK_TABLE／店の止め）を使わない。null・空＝今のまま（1 バイト同値）。
  commissionTiers?: { at: number; rate: number }[] | null;
  // ★裁定113（mig0132）＋裁定123（mig0133）: 商品販売バック3方式。optional＝未指定は product_rule（既存 fixture・golden 不変）。
  //   方式判定は close 側（check_close が確定スナップへ凍結）＝**給与側は凍結値 Σ のみ**（方式判定を持ち込まない・例外なし）。
  //   3項は読取保持（UI 表示・sim 用）で payOf はどれも参照しない。
  productBackMode?: "product_rule" | "plan_rate" | "plan_fixed";
  productBackRate?: number | null;  // %（plan_rate のとき非 null）
  productBackFixed?: number | null; // 円／販売数1点あたり（plan_fixed のとき非 null・杯・品も同一計算＝close が Σ数量×固定額を凍結）
  // ★0279（裁定567-3）: 延長時のバック額（円/回）。null・未指定＝その種別の指名バック（honBack／jonaiBack・override の後）と同額・0＝付けない・数字＝別額。定額（per_count）だけが読む
  honExtBack?: number | null;
  jonaiExtBack?: number | null;
};

/** ★0279（裁定567・568・525）: 延長指名のバックの入力（check_ext_nominations の支給対象の行を集めた物・collect.loadExtNominations）。
 *  未指定＝延長のバック 0・無料の指名の除外 0（既存の呼び出し・fixture・玲奈 golden は 1 バイト同値）。
 *  hon100／hon50＝支給対象の回の数を back_pct（100／50）で分けた物（定額＝行ごとに 延長時のバック額×back_pct÷100 を切り捨て＝裁定525-2）。
 *  honAmt＝支給対象の回の請求した額の和（割合＝請求した額×率・半額をもう一度掛けない＝裁定567-6・567-7）。
 *  honFree＝刻みが false の伝票で、その子の本指名料の行が全部 0 円の伝票の数（基の指名の定額バックの本数から引く＝裁定568-2・568-7） */
export type ExtNomInput = { hon100: number; hon50: number; jonai100: number; jonai50: number; honAmt: number; jonaiAmt: number; honFree: number; jonaiFree: number };

/** mig0114: comp_plan_components の行型（v2.0 kind 2種・読み経路段では素通しの器）。 */
export type CompComponent = {
  kind: "guarantee_min" | "achievement_bonus" | string;
  mode: "amount" | "rate" | string;
  amount: number | null;
  rate: number | null;
  params: Record<string, unknown>;
  priority: number;
  is_active?: boolean; // collect は true のみ渡す。payOf 直呼び fixture 用に false は payOf 側でも除外
};

export type PlanOverride = Partial<
  Pick<CompPlan,
    "base" | "honBack" | "jonaiBack" | "dohanBack"
    | "honBackMode" | "honBackRate" | "jonaiBackMode" | "jonaiBackRate">
> & {
  // ★0154 D2（裁定291 追補1 B／294-5）: 報酬型（cast_plan.overrides_json の 3 キー・set_cast_plan の白名単）。欠損＝'actual'（現行式）
  pay_rule?: PayRule;
  per_shift_amount?: number; // per_shift: 1 稼働あたりの額（円）
  fixed_amount?: number;     // fixed: 期の定額（円・期中入退店は calcPeriodDays／periodDays で暦日按分）
};
/** 報酬型: actual＝実働時間払い（現行）／shift_guarantee＝日ごと max(実働, 確定シフト時間)（雇用）／fixed＝期の定額（雇用）／per_shift＝出勤回数×額（委託） */
export type PayRule = "actual" | "shift_guarantee" | "fixed" | "per_shift";
export const PAY_RULES: readonly PayRule[] = ["actual", "shift_guarantee", "fixed", "per_shift"];
/** 契約区分ごとに選べる報酬型（set_cast_plan の 'bad pay_rule for employment' と同じ規則） */
export function payRulesFor(employment: "委託" | "雇用" | null | undefined): PayRule[] {
  return employment === "雇用" ? ["actual", "shift_guarantee", "fixed"] : ["actual", "per_shift"];
}
export type PayRuleDetail = {
  rule: PayRule;
  timePayActual: number;     // 現行式（実働）の timePay＝比較・明細用
  guaranteedHours?: number;  // shift_guarantee: Σmax(実働, シフト)（roundPt1）
  fixedAmount?: number; calcDays?: number; periodDays?: number; // fixed: 按分の分子・分母
  perShiftAmount?: number; shiftCount?: number; // per_shift
};

export type DailyRecord = { d: number; hours: number; sales: number };

export type WageBasis = "売上" | "ポイント" | "保証" | "体入"; // ★裁定490: 体入の日（体入の時給・スライドなし）

export type WageDay = {
  d: number;
  sales: number;
  pts: number;
  hours: number;
  hourly: number;
  basis: WageBasis;
  trial?: boolean; // ★裁定490（2026-11-13）: 体入の時給を当てた日（無い日はキーを持たない＝従来と同値）
  gua?: boolean; // ★便 PR-1 R-2（裁定416）: 保証行が効いた日（basis の「保証」は基本時給の日にも付く＝区間の区分はこの印で分ける）
  bands?: true; // ★時間帯の時給を当てた日（hourly は日の加重平均＝表示用・額は帯ごと）。無い日はキーを持たない＝従来と同値
  edgeRates?: [number, number]; // ★不足の控除＝シフトの開始・終了の時刻の帯の時給（帯のある日だけ）
};

// ★夜間便 N3（裁定287-5・2026-09-18）: キャスト個別・期限つきの保証時給（cast_plan.overrides_json.guarantee=true の行）を営業日単位で base に当てる。
//   保証が 1 日でも効いた cast にだけ guarantee（基本／保証の 2 区分＝時間数と金額・期間）を返す＝無い cast の出力は従来と 1 バイト同値。
export type GuaranteeSpan = { from: string; to: string | null; base: number }; // 'YYYY-MM-DD'（to null＝期末まで）
export type GuaranteeDetail = {
  spans: GuaranteeSpan[];
  baseHours: number; basePay: number;   // 保証の効かない日（基本時給・スライド）の Σhours／Σ(日時給×hours)
  guaHours: number; guaPay: number;     // 保証の効く日の Σhours／Σ(日時給×hours)（スライドが上回る日も保証期間として数える）
};

// ★N3b（裁定288）: 翌月反映のときだけ返す判定材料（前月合計→段→時給）＝breakdown_json に凍結・右パネルに表示
export type SlideBasisMonth = { month: string; prevMonth: string; sales: number; pts: number; salesWage: number; ptsWage: number };
export type SlideBasisDetail = { apply: "next"; months: SlideBasisMonth[] };

/** ★裁定490（2026-11-13 Agoora 確定）: 体入の日の内訳＝体入の時給を当てた日がある cast にだけ返す（breakdown_json に凍結・無い cast は従来と 1 バイト同値） */
export type TrialDetail = { days: number; hours: number; pay: number; backNone: boolean; backExcluded?: number };
/** ★裁定490-4: バック「なし」のとき、体入の日の分（collect が日ごとに集める）。各バックの母数から引く（売上の合計・pt・スライド・ボーナスは減らさない） */
export type TrialBackExclude = {
  hon: number; jonai: number; dohan: number;              // 体入の日の指名本数（per_count の母数）
  honShimeiAmt: number; jonaiShimeiAmt: number;          // 体入の日の指名料（rate の母数）
  drink: number; champ: number; bottle: number;          // 体入の日の商品バック（凍結値）
  calculated: number;                                     // 体入の日の calculatedBack（凍結値）
  sales: number;                                          // 体入の日の売上（売上歩合の母数・率は期の合計の段のまま）
  metrics?: Partial<Metrics>;                            // 体入の日の自由設計バックの指標（自由設計バックの計算にだけ使う）
  ext?: ExtNomInput;                                      // ★0279（R1＝体入中のバックの設定にそろえる・裁定490-2・490 の追記 4）: 体入の日の延長指名の回と無料の伝票（無ければ引かない）
};

export type WageDetail = {
  wage: number; // 加重平均時給
  timePay: number; // roundYen(Σ 日時給×hours)
  wHours: number; // roundPt1(Σ hours)
  wbasis: Partial<Record<WageBasis, number>>; // 採用日数の内訳
  wdays: WageDay[]; // 日次内訳（明細表示用）
  guarantee?: GuaranteeDetail; // ★N3: 保証が効いた日があるときだけ
  slideBasis?: SlideBasisDetail; // ★N3b: 'next' のときだけ
  trial?: TrialDetail; // ★裁定490: 体入の日があるときだけ
  bands?: { days: number; hours: number; pay: number }; // ★時間帯の時給：帯を当てた日があるときだけ
};

export type MetricKey =
  | "hon"
  | "jonai"
  | "dohan"
  | "days"
  | "sales"
  | "pt"
  | "champCnt"
  | "bottleCnt";

export type Metrics = Record<MetricKey, number>;

export type BackDef = {
  id: string;
  name: string;
  basis: MetricKey | "flat";
  value: number;
  cond?: { metric: MetricKey; min: number };
};

export type CBack = {
  id: string;
  name: string;
  basis: BackDef["basis"];
  amount: number;
  met: boolean;
  cond: { metric: MetricKey; min: number } | null;
};

// ★裁定98（mig0115/0117）: 控除種別の固定語彙6値。
export type DeductionKind =
  | "unworked" | "sanction" | "statutory" | "agreed_cost" | "store_receivable" | "advance_settlement";

export type Deduction = {
  id: string;
  name: string;
  amount: number;
  per: "day" | "month" | "rate" | "pay_rate"; // rate は売上に対する %・★0195（M-73）: pay_rate＝報酬（手取りの前の支払額＝gross）に対する %
  /** ★0195（裁定447 差し替え版）: 日ごとのルールの既定（always＝毎出勤に引く／pick＝その日に選ぶ）。未指定＝always（従来） */
  dayRule?: "always" | "pick";
  /** ★0195: per=day の「引く日数」（assemble が cast_day_deductions から数える）。未指定＝出勤日数（従来と 1 バイト同値） */
  dayCount?: number;
  // ★裁定98: kind 未指定は非 sanction 扱い（既存 fixture・旧呼び出しと1バイト互換）。
  kind?: DeductionKind;
  basisConfirmedAt?: string | null; // sanction の根拠確認日時（表示用・計算には使わない）
};

export type PenaltyConfig = {
  fineAbsent: number; // 当欠罰金/回
  fineLate: number; // 遅刻罰金/回
  hoursPerShift: number; // シミュレーター用 1シフト時間
};

export type NormPenaltyConfig = {
  on: boolean;
  daysFlat: number;
  daysPer: number;
  dohanFlat: number;
  dohanPer: number;
};

export type TaxMode = "委託" | "雇用";

export type SalesBackStep = { at: number; rate: number };

// モックの uS（ハードコード率）をデフォルトに（店設定化は F2 判断）
export const DEFAULT_SALES_BACK_TABLE: SalesBackStep[] = [
  { at: 1_500_000, rate: 0.1 },
  { at: 800_000, rate: 0.07 },
  { at: 400_000, rate: 0.05 },
  { at: 0, rate: 0.03 },
];

export type NomType = "hon" | "jonai" | "dohan" | "free";

export type Product = {
  id: string;
  name: string;
  price: number;
  rate: number; // rate モード時の %
  backMode: "rate" | "unit4";
  unit4: Record<NomType, number>;
  honPt?: number; // 本指名時の商品pt
  type: "drink" | "champ" | "bottle" | "food" | "other"; // ★裁定272-4: food／other（バック計算は kind 別＝food/other は 0）
};

/** ★裁定571（案 B-1）: 前半分の支払いの行の和（額面・源泉・D1）と後半分の日数 D2 */
export type FirstHalfPay = { gross: number; withholding: number; days: number; secondHalfDays: number; /** ★裁定572-9: 結果だけ＝指定額（月の合計）がある人のその額 */ overrideTotal?: number;
  /** ★0291（裁定575-1・束 F Q2）: 1〜15 日に渡した前払（purpose なし）の額面と引いた源泉＝前半分の累計に入る（前半分の行がある人だけ・無ければキーなし） */ advanceGross?: number; advanceWithheld?: number };

export type PayInput = {
  cast: {
    hon: number; jonai: number; dohan: number; days: number; sales: number;
    // mig0086: 率バックの母数＝窓内 Σcheck_lines.line_total（fee_kind 別・cast_id=本人・裁定iii/vi）。
    //   per_count 経路では読まれない。未指定（既存呼び出し・fixture）は 0 扱い。
    honShimeiAmt?: number; jonaiShimeiAmt?: number;
    ext?: ExtNomInput; // ★0279: 延長指名のバック（未指定＝0）
  };
  daily: DailyRecord[]; // 日次（本番は実 punch＋実売上）
  plan: CompPlan;
  override?: PlanOverride; // cast_plan.overrides_json
  productBack: { drink: number; champ: number; bottle: number }; // 会計から集計済み
  // ★裁定113/123: plan_rate・plan_fixed の凍結値 Σcheck_cast_backs.calculated_back_amount（null=0＝旧行フォールバック）。
  //   optional＝既存呼び出し・fixture は 0 扱い。再計算しない（凍結値の単純Σ）。
  calculatedBack?: number;
  pointProducts: number; // 本指名商品pt（モック Ci 相当）
  customBackDefs: BackDef[]; // バック種別マスタ
  metrics?: Partial<Metrics>; // champCnt/bottleCnt 等の補助集計（未指定キーは cast/pointProducts から補完）
  deductions: Deduction[]; // 控除マスタ
  penalty: PenaltyConfig;
  normConfig: NormPenaltyConfig;
  norm: { days: number; dohan: number }; // キャスト×期間ノルマ
  fine: { absentN: number; lateN: number }; // 打刻照合の結果（回数）
  arDeduct: number; // 売掛天引き（集計済み）
  advanceDeduct: number; // 前借り天引き
  okuriDeduct: number; // 送り実費天引き
  // ★裁定96-②（挙動段）: achievement_bonus の目標（cast_norms.sales_target）。0/未指定=不適用。
  salesTarget?: number | null;
  periodDays: number; // ★源泉の 5,000円×日数 に使う「計算期間の日数」（暦日数・両端含む）。出勤日数ではない（裁定23）
  extrasTotal: number; // ★出勤ボーナス等の加算合計（源泉対象＝gross に含める・裁定23-b ①）
  // ★夜間便 N3（裁定287-5）: 営業日ごとの保証時給（d＝日番号→base）。未指定＝従来と 1 バイト同値。spans は表示・凍結用
  guaranteeByDay?: Record<number, number>;
  guaranteeSpans?: GuaranteeSpan[];
  // ★夜間便 N3b（裁定288）: slide_apply='next' のときだけ、営業日 d が属する暦月の「前月の合計」（sales／pts）を渡す。未指定＝従来と 1 バイト同値
  slideByDay?: Record<number, { month: string; sales: number; pts: number }>;
  // ★裁定490（2026-11-13 Agoora 確定・案 B）: 体入の日（d→体入の時給）。その日の時給＝体入の時給（保証の日は max(保証, 体入の時給)）・売上スライドとポイントスライドは使わない（R）。
  //   未指定・空＝従来と 1 バイト同値（golden 5931／125802・5170／117241 不変）
  trialWageByDay?: Record<number, number>;
  // ★時間帯の時給（枝 hourly-bands-1124）: 日番号→帯で切った区切り（働いた区間＝打刻・勤務時間の基準・打刻しない店に合わせて collect が作る）。無い日・未指定＝従来と 1 バイト同値
  hourlyBandsByDay?: Record<number, BandSeg[]>;
  hourlyBandsShiftByDay?: Record<number, BandSeg[]>; // shift_guarantee＝確定シフトの区間で切った区切り（打刻で切った額と高い方）
  hourlyBandEdgesByDay?: Record<number, [number | null, number | null]>; // 不足の控除＝シフトの開始・終了の時刻の帯の額（null＝帯なし）
  // ★裁定490-4: バック「なし」のとき、体入の日の分を各バック（指名・商品・売上歩合・自由設計）から引く。ボーナスは対象外。未指定＝引かない
  trialBackExclude?: TrialBackExclude;
  // ★裁定98: sanction 二層ガードの文脈。employment 未設定（null/undefined）で sanction 行がある cast は
  //   core が 'no_employment' blocker で先に止める＝payOf がここで null を見るのは sim 経路のみ（現行式同値で計算）。
  employment?: "委託" | "雇用" | null; // casts.employment
  avgDailyWage?: number | null; // 裁定98-C 平均賃金（直近3確定期）。null=暫定式（provisional）
  // ★0154 D2（裁定291 追補1 B）: 報酬型の入力。未指定＝従来と 1 バイト同値（override.pay_rule が無ければ読まない）。
  shiftHoursByDay?: Record<number, number>; // d→確定シフトの時間（shift_guarantee＝日ごと max(実働, シフト)）
  // ★裁定324-1／324-2（0159 client 前倒し・便 L-2-3）: 勤務時間の計算基準（店設定）。'shift'＝時給部分の hours を確定シフトの時間に置き換える（出勤した日だけ・無断欠勤は 0）。
  //   未指定・'punch'＝従来と 1 バイト同値（golden 不変）。不足分の控除行（shortfall）は別途 payroll_adjustments に積む＝ここでは扱わない。
  payTimeBasis?: "punch" | "shift";
  attendanceDays?: number;                  // 出勤した日の数（★門 17（484）: collect の attendedDatesOf＝打刻の出勤日・予定の無い日を含む・記録を優先・当欠は数えない＝cast.days と同じ数）（per_shift＝回数×額・未指定は cast.days）
  calcPeriodDays?: number;                  // 計算期間の暦日数（fixed の按分＝calcPeriodDays／期の暦日数・未指定は期の暦日数＝按分なし）
  // ★起票255: 期（run）の暦日数＝fixed の按分の分母と、懲戒の上限の暫定式（平均賃金 null のとき）の暦日数。源泉の日数（periodDays＝その人の計算期間の暦日数）とは別のキー。
  //   未指定＝periodDays（計算期間＝期の人・fixture・シミュ＝従来と 1 バイト同値）。buildPayInput は計算期間があるときだけ足す
  runPeriodDays?: number;
  taxMode: TaxMode; // cast_tax_profiles.mode
  salesBackTable?: SalesBackStep[];
  sim?: { days?: number; dohan?: number }; // シミュレーター上書き（days は timePay を変えない）
  // ★裁定258／264: run 別調整控除の行（payroll_adjustments・当該 cast 分）。optional＝未指定は []（既存呼び出し・fixture・golden 不変）。
  //   率の分母は payOf 内で確定する gross（258-2）＝集計済み額ではなく行で受ける。
  adjustments?: AdjustmentRow[];
  // ★0156（裁定309-6・便 V-2）: 日払い済み（daily_pays の期間内合計）。未指定＝従来と 1 バイト同値（golden 不変）。
  //   dailyPaidGross＝支給後控除行「日払い済み」（gross 合計・net から引く）／dailyWithheld＝源泉の既徴収額（源泉＝max(0, 源泉 − 既徴収)）。
  dailyPaidGross?: number;
  dailyWithheld?: number;
  // ★0172（裁定349・便 P172）: 日払いの種別。settlement（日次精算＝1 日分控除済み）は期間精算から除外＝源泉の課税ベースから引き、既徴収の相殺はしない。
  //   advance（前払・仮払＝控除なし）は従来どおり支給後控除（日払い済み）だけ。未指定＝両方 0（golden 不変）。
  dailySettlementGross?: number;
  dailyAdvanceGross?: number;
  // ★裁定571（案 B-1・半月ごとの独立計算・2026-12-02）: 前半分の支払い（daily_pays purpose 'first_half'・取消でない・控除する月＝この期）。
  //   gross＝額面 P1・withholding＝発行の時に引いた源泉 W1（行の値・ここでは計算し直さない）・days＝D1（行の値）・secondHalfDays＝D2（計算期間のうち 16 日〜末日の暦日数）。
  //   渡したときだけ：後半分の源泉＝源泉の式(総支給 − 源泉前の調整 − 日次精算 − P1, D2)。使い残しの控除は回さない。W1 は dailyWithheld（凍結）に入っている＝ここでは引かない。
  //   未指定（月 1 回の店・前半分の行が無い人）＝従来と 1 バイト同値（golden 不変）。
  firstHalf?: FirstHalfPay;
  // ★0291（裁定575-1＝前払の源泉 案 A 累計・束 F）: 前払（daily_pays kind 'advance'・purpose なし・取消でない）を渡す時に引いた源泉の和。
  //   月末は「月の式 − これ」を引く（負は返す＝束 F Q3）。指定額の人は max(0, 指定額 − これ)（束 F Q4）。月 2 回の店で前半分の行がある人は 16 日〜の前払の分だけ（1〜15 日の分は firstHalf の累計）。
  //   未指定・0＝従来と 1 バイト同値（golden 不変）。式は advanceSettleWithholdingOf の 1 か所（札＝withholding-kind.ts の ADVANCE_WITHHOLDING_FORMULA）。
  advanceWithheld?: number;
  // ★0172（裁定349）: 雇用の甲欄／乙欄（扶養控除等申告書の提出あり＝甲・なし＝乙）。税額表は器なし（起票113＝第 2 期）＝源泉は 0 のまま・区分だけ凍結に残す
  taxClass?: EmployeeTaxClass;
  // ★便 P175-prep P-5（裁定418 CANON 型・0175 v2）: 報酬率軸のスライド・支給率・倍率・規定・免除・提案の文脈。未指定＝従来と 1 バイト同値（golden 不変）。RULES_0175_APPLIED=false の間は collect が渡さない
  rules0175?: CanonCtx;
  // ★裁定432（0183 ★4・フラグ MIG_0183_APPLIED 配下）: 源泉区分（未指定＝従来の taxMode の式＝golden 不変）・委託の指定額（その期だけ）・社員の控除（入れた分だけ支給後に引く）
  withholdingKind?: WithholdingKind;
  withholdingOverride?: number | null;
  employeeDeductions?: readonly EmployeeDeductionRow[];
  /** ★0188（裁定433 ①）: 源泉の税率表の行を選ぶ支払日（YYYY-MM-DD・省略＝今日）。率は 2 世代とも 10.21%＝golden 不変 */
  withholdingPayDate?: string | null;
};

// ★裁定98: sanction（制裁控除）の二層ガード結果。
//   雇用＝労基法91条（1回=平均賃金の半日分・総額=一賃金支払期の賃金総額の1/10）をシステム強制。
//   委託＝上限なし（現行式）・警告は core 側（sanction_contractor）。
export type SanctionResult = {
  original: number; // 現行式どおりの sanction 控除合計（cap 前）
  applied: number; // 実際に控除した額（雇用=cap 後／委託=original）
  capEach: number | null; // 雇用: floor(平均賃金/2)。委託・未設定は null
  capTotal: number | null; // 雇用: floor(gross/10)。委託・未設定は null
  avgDailyWage: number; // 採用した平均賃金（暫定式含む・委託は未使用=入力値または0）
  provisional: boolean; // 平均賃金が暫定式（確定期 0 本）か
};

export type PayResult = {
  plan: CompPlan;
  eplan: CompPlan;
  hasOv: boolean;
  wage: number;
  timePay: number;
  wHours: number;
  wbasis: Partial<Record<WageBasis, number>>;
  wdays: WageDay[];
  payRule?: PayRuleDetail; // ★0154 D2: 報酬型が actual 以外の cast だけ（breakdown_json に凍結される・actual はキー無し＝golden 不変）
  guarantee?: GuaranteeDetail; // ★N3: 保証が効いた cast だけ（breakdown_json に凍結される）
  slideBasis?: SlideBasisDetail; // ★N3b: 'next' の店だけ（breakdown_json に凍結される）
  trial?: TrialDetail; // ★裁定490: 体入の日がある cast だけ（breakdown_json に凍結される）
  bands?: { days: number; hours: number; pay: number }; // ★時間帯の時給を当てた日がある cast だけ
  honBack: number;
  jonaiBack: number;
  dohanBack: number;
  drinkBack: number;
  champBack: number;
  bottleBack: number;
  // ★裁定113/123: 商品販売バックの plan 方式分＝凍結値の Σ（plan_rate／plan_fixed とも・product_rule では 0＝従来と同値）
  calculatedBack: number;
  extHonBack?: number;   // ★0279（裁定525-7）: 延長本指名バック（入力 ext がある cast だけキーを持つ＝凍結の形は 1 バイト同じ）
  extJonaiBack?: number; // ★0279: 延長場内指名バック
  sRate: number;
  salesBack: number;
  cbacks: CBack[];
  customTotal: number;
  // ★裁定96（挙動段）: components の結線結果
  achievementBonus: number;
  guaranteeAdd: number;
  /** ★0202f: 日給の保証（unit＝'day' の部品があるときだけ） */ guaranteeDay?: { perDay: number; days: number; floor: number };
  /** ★0202f: 歩合の段の表（プランに表があるときだけ）＝凍結の形に表と率を残す */ commission?: { tiers: { at: number; rate: number }[]; rate: number; base: number };
  compSkipped: string[];
  canon?: CanonOutcome & { backsDelta: number; timeDelta: number; bonus: number; payPctDelta: number; grossBefore: number; forecast?: NextWage | null }; // ★便 ON-4（C2-22）: forecast＝来期の時給見込み（表示だけ・金額に効かない） // ★便 P175-prep P-5（裁定418）: rules0175 を渡した cast だけ
  gross: number;
  fixedDed: number;
  // ★裁定98: sanction 二層ガードの明細（sanction 行が無ければ null＝既存 payslips 凍結と互換）
  sanction: SanctionResult | null;
  fine: number;
  withholding: number;
  arDeduct: number;
  advanceDeduct: number;
  okuriDeduct: number;
  normPenalty: number;
  // ★裁定258／264: 調整控除。adjBefore=源泉前（源泉対象額から引く）・adjAfter=源泉後。
  //   adjustOverflow=net 0 床で引ききれなかった超過額（264-11・保持のみ・繰越消費は 0147）。
  //   恒等: net = gross − (fixedDed+fine+withholding+ar+adv+okuri+normPenalty+adjBefore+adjAfter) + adjustOverflow。
  adjBefore: number;
  adjAfter: number;
  adjustOverflow: number;
  // ★0156（裁定309-6）: 日払い（キーは日払いがある cast だけ持つ＝既存 payslip 凍結と golden の互換）。
  //   dailyWithholdingShort＝既徴収が当期源泉を超えた分（源泉は 0 で止める・core が warn 'daily_withholding_exceeds'）。
  dailyPaidGross?: number;
  dailyWithheld?: number;
  dailyWithholdingShort?: number;
  dailySettlementGross?: number; // ★0172（裁定349）: 日次精算の合計（課税ベースから除外した額・あるときだけ）
  dailyAdvanceGross?: number;    // ★0172（裁定349）: 前払の合計（支給後控除のみ・あるときだけ）
  firstHalf?: FirstHalfPay;      // ★裁定571（案 B-1）: 前半分の支払いがある人だけ（月の源泉の合計＝withholding（後半分）＋firstHalf.withholding（前半分））
  advanceWithheld?: number;      // ★0291（裁定575-1）: 前払で引いた源泉の和（月末の源泉＝月の式 − これ・あるときだけ＝0 の人はキーなし）
  taxClass?: EmployeeTaxClass;   // ★0172（裁定349）: 雇用の甲／乙（雇用のときだけ・表示用＝税額は計算しない＝裁定432）
  // ★裁定432: 区分を渡した cast だけキーを持つ（凍結の互換）。withholdingAuto＝自動額・withholdingOverride＝指定額（あるときだけ）・employeeDeductions＝入れた行だけ
  withholdingKind?: WithholdingKind;
  withholdingAuto?: number;
  withholdingOverride?: number;
  employeeDeductions?: { label: string; amount: number; kind: string }[];
  employeeDeductionTotal?: number;
  net: number;
  lateN: number;
  absentN: number;
  // ★裁定28: 税区分を PayResult に載せ、payslips.breakdown_json->'pay' へ凍結する。
  //   納付書は 委託（報酬・料金）／雇用（給与）で様式が別＝集計は凍結値のみを根拠にする
  //   （cast_tax_profiles.mode は現在値で履歴を持たず、後から過去月の集計が動くため使わない）。
  taxMode: TaxMode;
};

// ── 部品関数 ──────────────────────────────────────────────────

/** ★N3b: 'YYYY-MM' の前月（表示用・lib/nox/payroll/slide.ts と同式・pay.ts は DB／payroll を知らないためここに複製しない＝算術のみ） */
function prevYm(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** 階段関数（モック fp）: at 以上で段の wage・最後にマッチした段が有効・無マッチは 0 */
export function slideAt(slides: Slide[] | undefined, value: number): number {
  let w = 0;
  for (const s of slides ?? []) {
    if (value >= s.at) w = s.wage;
  }
  return w;
}

/** override 反映（モック te 冒頭）: base/各バック単価のみ上書き可 */
export function applyOverride(
  plan: CompPlan,
  override?: PlanOverride,
): { eplan: CompPlan; hasOv: boolean } {
  const ov = override ?? {};
  const eplan: CompPlan = {
    ...plan,
    base: ov.base ?? plan.base,
    honBack: ov.honBack ?? plan.honBack,
    jonaiBack: ov.jonaiBack ?? plan.jonaiBack,
    dohanBack: ov.dohanBack ?? plan.dohanBack,
  };
  // mig0086: 方式はペア原子で適用（RPC の原子性検証と同輪郭＝TS 側でも片側合成を作らない）。
  //   mode='rate' は rate が override に揃うときだけ・mode='per_count' は対の円/本値が揃うときだけ
  //   反映し、揃わない不正 override は方式上書きごと無視（plan の方式のまま＝安全側）。
  //   rate 単独（mode なし）も反映しない＝「mode だけ plan・値だけ override」の合成が生まれない。
  if (ov.honBackMode === "rate" && typeof ov.honBackRate === "number") {
    eplan.honBackMode = "rate";
    eplan.honBackRate = ov.honBackRate;
  } else if (ov.honBackMode === "per_count" && typeof ov.honBack === "number") {
    eplan.honBackMode = "per_count";
    eplan.honBackRate = null;
  }
  if (ov.jonaiBackMode === "rate" && typeof ov.jonaiBackRate === "number") {
    eplan.jonaiBackMode = "rate";
    eplan.jonaiBackRate = ov.jonaiBackRate;
  } else if (ov.jonaiBackMode === "per_count" && typeof ov.jonaiBack === "number") {
    eplan.jonaiBackMode = "per_count";
    eplan.jonaiBackRate = null;
  }
  return { eplan, hasOv: Object.keys(ov).length > 0 };
}

/**
 * スライド時給の加重平均（モック Py・精密仕様 §0.1）。
 * 月の総pt を日次売上比で按分し、各日で max(売上スライド, ポイントスライド, 保証) を採用、
 * 労働時間で加重平均する。日次データが空なら wage=base・timePay=0。
 */
export function wageDetail(
  daily: DailyRecord[],
  eplan: CompPlan,
  pts: number,
  fallbackSales: number,
  baseByDay?: Record<number, number>,   // ★N3: 営業日ごとの保証時給（無い日は eplan.base）
  spans?: GuaranteeSpan[],
  slideByDay?: Record<number, { month: string; sales: number; pts: number }>,   // ★N3b: 'next'＝前月合計で段判定（無い日は日次）
  trialByDay?: Record<number, number>,   // ★裁定490: 体入の日（d→体入の時給）
  bandOpt?: { byDay?: Record<number, BandSeg[]>; shiftByDay?: Record<number, BandSeg[]>; pickMax?: boolean; edgesByDay?: Record<number, [number | null, number | null]> }, // ★時間帯の時給
): WageDetail {
  let bDays = 0, bHoursT = 0, bPayT = 0; // ★時間帯の時給の集計（帯を当てた日だけ）
  let gHours = 0, gPay = 0, bHours = 0, bPay = 0, gAny = false;
  let tDays = 0, tHours = 0, tPay = 0; // ★裁定490
  const sbMonths = new Map<string, SlideBasisMonth>();
  const totalSales =
    daily.reduce((sum, r) => sum + r.sales, 0) || fallbackSales || 1;
  let weighted = 0; // Σ 日時給×hours
  let hours = 0; // Σ hours
  const wdays: WageDay[] = [];
  const wbasis: Partial<Record<WageBasis, number>> = {};
  for (const r of daily) {
    const dayPts = roundPt1(pts * (r.sales / totalSales));
    const sb = slideByDay?.[r.d];   // ★N3b: 'next' の日は前月合計（月間閾値）・無ければ日次（1 日あたり閾値）
    const bySales = sb ? slideAt(eplan.salesSlide, sb.sales) : slideAt(eplan.salesSlide, r.sales);
    const byPts = sb ? slideAt(eplan.pointSlide, sb.pts) : slideAt(eplan.pointSlide, dayPts);
    if (sb && !sbMonths.has(sb.month)) sbMonths.set(sb.month, { month: sb.month, prevMonth: prevYm(sb.month), sales: sb.sales, pts: sb.pts, salesWage: bySales, ptsWage: byPts });
    const gBase = baseByDay?.[r.d];
    const base = gBase !== undefined ? Math.max(gBase, eplan.base || 0) : (eplan.base || 0);   // ★N3: 保証期間の日は max(保証額, 基本)＝minimum 相当（287-3）   // ★N3: 保証期間の日は max(保証額, 基本)＝minimum 相当（287-3）
    // ★裁定490（2026-11-13 Agoora 確定）: 体入の日＝体入の時給で置き換える（max にしない）・保証の日は max(保証, 体入の時給)・スライドは使わない（R）
    const tw = trialByDay?.[r.d];
    // ★時間帯の時給：帯の区切りがある日（体入の日は使わない）＝区切りごとに max(段, 保証, 帯の額 ?? 基本)・額 0 は 0。shift_guarantee は打刻で切った額とシフトで切った額の高い方
    const segs = tw === undefined ? bandOpt?.byDay?.[r.d] : undefined;
    if (segs) {
      const slideMax = Math.max(bySales, byPts), base0 = eplan.base || 0;
      const payOfSegs = (xs: BandSeg[]) => xs.reduce((a, x) => a + bandHourlyOf(x.amount, slideMax, base0, gBase) * x.minutes / 60, 0);
      const hoursOfSegs = (xs: BandSeg[]) => xs.reduce((a, x) => a + x.minutes, 0) / 60;
      let dPay = payOfSegs(segs), dHours = hoursOfSegs(segs);
      const alt = bandOpt?.pickMax ? bandOpt.shiftByDay?.[r.d] : undefined;
      if (alt && payOfSegs(alt) > dPay) { dPay = payOfSegs(alt); dHours = hoursOfSegs(alt); }
      const dHourly = dHours > 0 ? roundYen(dPay / dHours) : 0;
      if (gBase !== undefined) { gAny = true; gHours += dHours; gPay += dPay; } else { bHours += dHours; bPay += dPay; }
      bDays += 1; bHoursT += dHours; bPayT += dPay;
      const basisB: WageBasis = slideMax > 0 && slideMax >= base && bySales >= byPts ? "売上" : slideMax > 0 && slideMax >= base ? "ポイント" : "保証";
      weighted += dPay; hours += dHours; wbasis[basisB] = (wbasis[basisB] || 0) + 1;
      const ed = bandOpt?.edgesByDay?.[r.d];
      wdays.push({ d: r.d, sales: r.sales, pts: dayPts, hours: dHours, hourly: dHourly, basis: basisB, ...(gBase !== undefined ? { gua: true } : {}), bands: true, ...(ed ? { edgeRates: [bandHourlyOf(ed[0], slideMax, base0, gBase), bandHourlyOf(ed[1], slideMax, base0, gBase)] as [number, number] } : {}) });
      continue;
    }
    const hourly = tw !== undefined ? (gBase !== undefined ? Math.max(gBase, tw) : tw) : Math.max(bySales, byPts, base);
    if (tw !== undefined) { tDays += 1; tHours += r.hours; tPay += hourly * r.hours; }
    if (gBase !== undefined) { gAny = true; gHours += r.hours; gPay += hourly * r.hours; } else { bHours += r.hours; bPay += hourly * r.hours; }
    // 同値時の優先: 売上 > ポイント > 保証（モックの判定式そのまま）
    const basis: WageBasis = tw !== undefined
      ? (gBase !== undefined && gBase > tw ? "保証" : "体入")
      : hourly === bySales && bySales >= byPts && bySales >= base
        ? "売上"
        : hourly === byPts && byPts >= base
          ? "ポイント"
          : "保証";
    weighted += hourly * r.hours;
    hours += r.hours;
    wbasis[basis] = (wbasis[basis] || 0) + 1;
    wdays.push({ d: r.d, sales: r.sales, pts: dayPts, hours: r.hours, hourly, basis, ...(tw !== undefined ? { trial: true } : {}), ...(gBase !== undefined ? { gua: true } : {}) });   // ★PR-1 R-2: 保証の日に印（無い日はキーを持たない＝従来と同値）
  }
  return {
    wage: hours > 0 ? roundYen(weighted / hours) : eplan.base || 0,
    timePay: roundYen(weighted),
    ...(gAny ? { guarantee: { spans: spans ?? [], baseHours: roundPt1(bHours), basePay: roundYen(bPay), guaHours: roundPt1(gHours), guaPay: roundYen(gPay) } } : {}),
    ...(sbMonths.size > 0 ? { slideBasis: { apply: "next" as const, months: [...sbMonths.values()] } } : {}),
    ...(tDays > 0 ? { trial: { days: tDays, hours: roundPt1(tHours), pay: roundYen(tPay), backNone: false } } : {}),   // ★裁定490: 体入の日がある cast だけ
    ...(bDays > 0 ? { bands: { days: bDays, hours: roundPt1(bHoursT), pay: roundYen(bPayT) } } : {}),   // ★時間帯の時給を当てた日がある cast だけ
    wHours: roundPt1(hours),
    wbasis,
    wdays,
  };
}

/** 商品バック単価×数量（モック vS の単品版・F1b 会計確定時の配分にも使う） */
export function productBackOf(p: Product, nom: NomType, qty: number): number {
  if (p.backMode === "rate") return roundYen((p.price * p.rate) / 100) * qty;
  return (p.unit4[nom] ?? 0) * qty;
}

/**
 * 数量の最大剰余法分配（精密仕様 §2.2.1・会計時のキャスト別バック分配の正本）。
 * 床 = floor(qty×w_i/Σw)。残数は整数剰余 (qty×w_i) mod Σw の降順・同値は先頭（position 昇順）へ配布。
 * 浮動小数を使わない＝DB 側（check_close）と決定的に同一結果。Σ返り値 = qty が恒等的に成立。
 */
export function allocateQty(qty: number, weights: number[]): number[] {
  const n = weights.length;
  if (n === 0) return [];
  const sumW = weights.reduce((a, b) => a + b, 0);
  const alloc = weights.map((w) => Math.floor((qty * w) / sumW));
  const rem = weights.map((w) => (qty * w) % sumW);
  let rest = qty - alloc.reduce((a, b) => a + b, 0);
  const used = new Array<boolean>(n).fill(false);
  while (rest > 0) {
    let best = -1;
    for (let i = 0; i < n; i++) {
      if (!used[i] && (best === -1 || rem[i] > rem[best])) best = i;
    }
    used[best] = true;
    alloc[best] += 1;
    rest--;
  }
  return alloc;
}

/** 売上バック率（モック uS）: 降順テーブルの最初のマッチ */
/** ★裁定490-4: 指標から体入の日の分を引く（数の項目だけ・0 未満にしない） */
function lessMetrics(m: Metrics, x: Partial<Metrics>): Metrics {
  const out = { ...m } as Record<string, unknown>;
  for (const [k, v] of Object.entries(x)) { const cur = out[k]; if (typeof cur === "number" && typeof v === "number") out[k] = Math.max(0, cur - v); }
  return out as Metrics;
}

/** ★0202f: 歩合の段の表の率（%・整数）＝at の昇順の表で、売上が届いた最後の段の率（どこにも届かなければ 0） */
export function commissionRateOf(sales: number, tiers: { at: number; rate: number }[]): number {
  let r = 0;
  for (const t of tiers) if (sales >= t.at) r = t.rate;
  return r;
}

export function salesRateOf(
  sales: number,
  table: SalesBackStep[] = DEFAULT_SALES_BACK_TABLE,
): number {
  for (const step of table) {
    if (sales >= step.at) return step.rate;
  }
  return 0;
}

/** 自由設計バック（モック Vy）: cond 未達は amount=0（met=false） */
export function customBacks(defs: BackDef[], metrics: Metrics): CBack[] {
  return defs.map((d) => {
    const met = !d.cond || metrics[d.cond.metric] >= d.cond.min;
    const amount =
      d.basis === "sales"
        ? roundYen((metrics.sales * d.value) / 100)
        : d.basis === "flat"
          ? d.value
          : metrics[d.basis] * d.value;
    return {
      id: d.id,
      name: d.name,
      basis: d.basis,
      amount: met ? amount : 0,
      met,
      cond: d.cond ?? null,
    };
  });
}

/** 控除マスタの合算（モック te 内 qa）: per=day→×日数（★0195: d.dayCount があればその日数） / rate→売上% / pay_rate→報酬%（★0195 M-73: gross＝源泉の前の支払額・渡さなければ 0） / month→定額 */
export function fixedDedOf(
  deductions: Deduction[],
  days: number,
  sales: number,
  gross = 0,
): number {
  return deductions.reduce(
    (sum, d) =>
      sum +
      (d.per === "day"
        ? d.amount * (d.dayCount ?? days)
        : d.per === "rate"
          ? roundYen(((sales || 0) * d.amount) / 100)
          : d.per === "pay_rate"
            ? roundYen(((gross || 0) * d.amount) / 100)
            : d.amount),
    0,
  );
}

/** ★0291（裁定575-1＝前払の源泉 案 A・束 F）: 月末の源泉の精算（式の差し替え点 TS の 1 か所・SQL は advance_withholding_step の 1 か所）。
 *  札（withholding-kind.ts の ADVANCE_WITHHOLDING_FORMULA）が "cumulative"（今）のとき：月末＝月の式 − 前払で引いた源泉（負＝返す）。
 *  指定額の人（overridden）＝max(0, 指定額 − 前払で引いた源泉)（束 F Q4・B-1 の 572-9 と同じ形）。
 *  "per_payment"（差し替え）のとき：前払の源泉はその回で完結＝月末は呼ぶ側が「残りの報酬と残りの日数」で月の式を作って monthly に渡す（ここは引かない）。 */
export function advanceSettleWithholdingOf(a: { monthly: number; advanceWithheld: number; overridden: boolean }): number {
  const w = Math.trunc(a.advanceWithheld);
  if (!(w > 0)) return a.monthly;
  if (ADVANCE_WITHHOLDING_FORMULA === "per_payment") return a.monthly;
  return a.overridden ? Math.max(0, a.monthly - w) : a.monthly - w;
}

/** 源泉（精密仕様 §0.3・裁定23/23-b で確定）: 委託のみ。
 *  ★日数 = **計算期間の日数**（暦日数・両端含む）。営業日数でも出勤日数でもない
 *    （タックスアンサー No.2807 の例示・最判平成22年3月2日で決着）。
 *  ★丸め = **円未満切捨**（同ページ注記）＝floorYen。roundYen は使わない。
 *  ★課税ベース = 報酬総額（時給・各種バック・売上バック・出勤ボーナスの合算＝payOf の gross）。 */
export function withholdingOf(
  gross: number,
  periodDays: number,
  taxMode: TaxMode,
  _taxClass?: EmployeeTaxClass,
): number {
  return taxMode === "委託"
    ? withholding1021Of(Math.max(0, gross - 5000 * periodDays)) // ★裁定431 ②: 整数（floor(課税額×1021÷10000)）
    : 0; // ★裁定432 ③: 雇用（社員）は NOX が税額を計算しない（税額表の自動計算は撤去・控除は手入力＝employeeDeductions）
}

/** ★0172（裁定349・便 P172）: 雇用キャストの源泉区分＝扶養控除等申告書の提出あり＝甲欄／なし＝乙欄（日額表／月額表は支払方式で選ぶ）。 */
export type EmployeeTaxClass = "甲" | "乙";
export const employeeTaxClassOf = (dependentsForm: boolean | null | undefined): EmployeeTaxClass => (dependentsForm === true ? "甲" : "乙");

/** ★裁定373（GV-B W-3・2026-10-15）: ノルマ未達の減額は軸ごと「定額／不足 1 件ごと」の 1 方式。両方入っている既存店は「不足ごと」扱い（定額は使わない） */
export type NormPenaltyMode = "flat" | "per";
export const normPenaltyModeOf = (flat: number, per: number): NormPenaltyMode => (per > 0 ? "per" : "flat");
/** 1 方式の減額額（軸 1 つ分）: 未達でなければ 0・per＞0 なら不足件数×per・それ以外は定額 */
export function normPenaltyOneOf(flat: number, per: number, target: number, actual: number): number {
  if (target <= 0 || actual >= target) return 0;
  return normPenaltyModeOf(flat, per) === "per" ? (target - actual) * per : flat;
}
/** ノルマ未達ペナルティ（精密仕様 §3）: on 時のみ・達成で 0 */
export function normPenaltyOf(
  cfg: NormPenaltyConfig,
  norm: { days: number; dohan: number },
  days: number,
  dohan: number,
): number {
  if (!cfg.on) return 0;
  let p = 0;
  if (norm.days > 0 && days < norm.days) {
    p += cfg.daysFlat + (norm.days - days) * cfg.daysPer;
  }
  if (norm.dohan > 0 && dohan < norm.dohan) {
    p += cfg.dohanFlat + (norm.dohan - dohan) * cfg.dohanPer;
  }
  return p;
}

/**
 * シミュレーターの追加出勤加算（精密仕様 §0.2）。
 * 係数はハードコード 0.8979 ではなく 1−源泉率（委託）/ 1.0（雇用）として実装。
 */
export function simAddedPay(
  wage: number,
  hoursPerShift: number,
  simDays: number,
  taxMode: TaxMode,
): number {
  const coef = taxMode === "委託" ? 1 - 0.1021 : 1.0;
  return simDays * roundYen(wage * hoursPerShift * coef);
}

// ── assembler（モック te の翻訳） ─────────────────────────────

export function payOf(input: PayInput): PayResult {
  const { cast } = input;
  // sim 上書き: days/dohan のみ（days 上書きは timePay を変えない＝Py は実 daily で計算）
  const effDays = input.sim?.days ?? cast.days;
  const effDohan = input.sim?.dohan ?? cast.dohan;

  const { eplan, hasOv } = applyOverride(input.plan, input.override);

  // ★0154 D2（裁定291 追補1 B）: 報酬型。actual＝現行式（1 バイト同値）。shift_guarantee＝日ごと max(実働, 確定シフト時間) で時給計算。
  //   fixed＝期の定額（暦日按分）。per_shift＝出勤回数×額。timePay だけを置き換え、バック・控除・源泉の式は不変。
  const rule: PayRule = input.override?.pay_rule ?? "actual";
  const runDays = input.runPeriodDays ?? input.periodDays; // ★起票255: 期（run）の暦日数（未指定＝periodDays＝従来と同値）
  // ★324-2（便 L-2-3）: 'shift'＝実働（in〜out）がある日の hours を確定シフトの時間に置き換える（打刻が無い日＝hours 0 のまま＝支給なし・シフトが無い日は実働のまま）
  const dailyBase: DailyRecord[] = input.payTimeBasis === "shift"
    ? input.daily.map((r) => (r.hours > 0 && input.shiftHoursByDay?.[r.d] !== undefined ? { ...r, hours: input.shiftHoursByDay[r.d] } : r))
    : input.daily;
  const dailyEff: DailyRecord[] = rule === "shift_guarantee"
    ? dailyBase.map((r) => ({ ...r, hours: Math.max(r.hours, input.shiftHoursByDay?.[r.d] ?? 0) }))
    : dailyBase;
  const wd0 = rule === "shift_guarantee"
    ? wageDetail(dailyEff, eplan, castPts(cast, input.pointProducts), cast.sales, input.guaranteeByDay, input.guaranteeSpans, input.slideByDay, input.trialWageByDay, input.hourlyBandsByDay ? { byDay: input.hourlyBandsByDay, shiftByDay: input.hourlyBandsShiftByDay, pickMax: true, edgesByDay: input.hourlyBandEdgesByDay } : undefined)
    : null;
  const wd = wageDetail(dailyBase, eplan, castPts(cast, input.pointProducts), cast.sales, input.guaranteeByDay, input.guaranteeSpans, input.slideByDay, input.trialWageByDay, input.hourlyBandsByDay ? { byDay: input.hourlyBandsByDay, edgesByDay: input.hourlyBandEdgesByDay } : undefined); // ★N3／N3b（★324-2: 'shift' は dailyBase＝確定シフト時間・'punch' は input.daily と同一参照）
  let payRule: PayRuleDetail | undefined;
  let timePayRule = wd.timePay;
  if (rule === "shift_guarantee" && wd0) {
    timePayRule = wd0.timePay;
    payRule = { rule, timePayActual: wd.timePay, guaranteedHours: wd0.wHours };
  } else if (rule === "fixed") {
    const fixedAmount = Math.max(0, Math.trunc(input.override?.fixed_amount ?? 0));
    const pd = runDays > 0 ? runDays : 1; // ★起票255: 分母＝期の暦日数（periodDays＝源泉の日数は計算期間の暦日数＝分母に使わない）
    const cd = Math.min(pd, Math.max(0, input.calcPeriodDays ?? pd));
    timePayRule = roundYen((fixedAmount * cd) / pd);
    payRule = { rule, timePayActual: wd.timePay, fixedAmount, calcDays: cd, periodDays: pd };
  } else if (rule === "per_shift") {
    const perShiftAmount = Math.max(0, Math.trunc(input.override?.per_shift_amount ?? 0));
    const shiftCount = Math.max(0, Math.trunc(input.attendanceDays ?? effDays));
    timePayRule = perShiftAmount * shiftCount;
    payRule = { rule, timePayActual: wd.timePay, perShiftAmount, shiftCount };
  }

  // 指名バック（hon/jonai は実績・dohan は sim 上書き可＝モック te と同一）
  // mig0086: mode='rate' は Σ指名料行×%（母数=check_lines・裁定iii/vi・丸めは Σ後 roundYen 1回=裁定iv）。
  //   ★per_count 側の式は従来と1バイト不変（玲奈 golden 5170/5931 の経路）。dohan は円/本のみ（裁定i）。
  // ★裁定490-4（2026-11-13 Agoora 確定）: バック「なし」＝体入の日の分を母数から引く（trialBackExclude が無ければ母数は従来のまま＝1 バイト同値）
  const tx = input.trialBackExclude;
  const less = (v: number, x: number | undefined): number => (tx ? Math.max(0, v - (x ?? 0)) : v);
  // ★0279（裁定568-2・568-7）: 無料（0 円）の指名を支給対象に数えない伝票の本数を、定額の本数から引く（ext 未指定＝0＝従来と同じ式）
  // ★0279（R1・裁定490-2・490 の追記 4）: 体入中のバック「なし」の店は、体入の日の延長指名のバックも 0＝体入の日の回の数と額を引く（体入の日の無料の伝票は tx.hon で既に引かれる＝二重に引かない）
  const xn0 = cast.ext;
  const te = tx?.ext;
  const sub0 = (a: number, b: number | undefined) => Math.max(0, a - (b ?? 0));
  const xn = xn0 && te ? { hon100: sub0(xn0.hon100, te.hon100), hon50: sub0(xn0.hon50, te.hon50), jonai100: sub0(xn0.jonai100, te.jonai100), jonai50: sub0(xn0.jonai50, te.jonai50),
    honAmt: sub0(xn0.honAmt, te.honAmt), jonaiAmt: sub0(xn0.jonaiAmt, te.jonaiAmt), honFree: sub0(xn0.honFree, te.honFree), jonaiFree: sub0(xn0.jonaiFree, te.jonaiFree) } : xn0;
  const honBack = eplan.honBackMode === "rate"
    ? roundYen(((less(cast.honShimeiAmt ?? 0, tx?.honShimeiAmt)) * (eplan.honBackRate ?? 0)) / 100)
    : less(xn ? Math.max(0, cast.hon - xn.honFree) : cast.hon, tx?.hon) * eplan.honBack;
  const jonaiBack = eplan.jonaiBackMode === "rate"
    ? roundYen(((less(cast.jonaiShimeiAmt ?? 0, tx?.jonaiShimeiAmt)) * (eplan.jonaiBackRate ?? 0)) / 100)
    : less(xn ? Math.max(0, cast.jonai - xn.jonaiFree) : cast.jonai, tx?.jonai) * eplan.jonaiBack;
  // ★0279（裁定567-3・567-6・567-7・525-2）: 延長指名のバック。定額＝回ごとに 延長時のバック額×back_pct÷100 を切り捨て（行ごと）・割合＝請求した額の和×率（Σ の後に roundYen 1 回＝指名バックの率と同じ）。
  //   延長時のバック額＝プランの honExtBack（null＝その種別の指名バックと同額）。体入の日の分は上の xn で引いた後（バック「同じ」の店は tx が無い＝引かない）。
  const extBackOf = (mode: BackMode | undefined, rate: number | null | undefined, amt: number, n100: number, n50: number, per: number): number =>
    mode === "rate" ? roundYen((amt * (rate ?? 0)) / 100) : n100 * per + n50 * Math.floor((per * 50) / 100);
  const extHonBack = xn ? extBackOf(eplan.honBackMode, eplan.honBackRate, xn.honAmt, xn.hon100, xn.hon50, eplan.honExtBack ?? eplan.honBack) : 0;
  const extJonaiBack = xn ? extBackOf(eplan.jonaiBackMode, eplan.jonaiBackRate, xn.jonaiAmt, xn.jonai100, xn.jonai50, eplan.jonaiExtBack ?? eplan.jonaiBack) : 0;
  // ★裁定490-4: 同伴の時間帯のバック（dohanBandBack＝帯の率×同伴伝票の額）は日で割れない＝体入の日だけの期（同伴が全部体入の日）なら 0・混ざる期は割らずに残す（判断待ち＝trial.backExcluded に入れない）
  const dohanBack = input.rules0175?.dohanBandBack != null
    ? (tx && effDohan > 0 && (tx.dohan ?? 0) >= effDohan ? 0 : input.rules0175.dohanBandBack)
    : less(effDohan, tx?.dohan) * eplan.dohanBack; // ★便 ON-2（CANON ④）: 同伴バックの時間帯（plan_rate_bands）があるプランは帯の率×同伴伝票のキャスト分（無ければ従来の円／本＝golden 不変）

  // 商品バック（会計確定時に配分・集計済みの値を読む）
  const drinkBack = less(input.productBack.drink || 0, tx?.drink);
  const champBack = less(input.productBack.champ || 0, tx?.champ);
  const bottleBack = less(input.productBack.bottle || 0, tx?.bottle);
  // ★裁定113（設計書 v1.1 §4）＋裁定123: plan_rate／plan_fixed とも凍結値（check_cast_backs.calculated_back_amount）の
  //   単純Σ・再計算しない（plan_fixed は close が Σ按分数量×固定額を凍結＝0132 の「期間固定・payOf 側加算」は 0133 で廃止）。
  //   product_rule／未指定＝0（従来 grossBase と1バイト同値＝golden 5931/125802 の構造保証）。丸め不要（整数の Σ）。
  const calculatedBack = less(input.calculatedBack ?? 0, tx?.calculated);

  // 売上バック
  // ★0202f: プランに歩合の段の表があれば、その率を売上の全額に掛ける（丸め 1 回・既定の表は使わない）。表が無い人は次の 2 行（今のまま）
  const cTiers = eplan.commissionTiers && eplan.commissionTiers.length > 0 ? eplan.commissionTiers : null;
  const cRate = cTiers ? commissionRateOf(cast.sales, cTiers) : null;
  const sRate = cTiers ? (cRate as number) / 100 : salesRateOf(cast.sales, input.salesBackTable);
  const salesBack = cTiers ? roundYen((less(cast.sales, tx?.sales) * (cRate as number)) / 100) : roundYen(less(cast.sales, tx?.sales) * sRate); // ★裁定490-4: 率は期の合計の段のまま・母数から体入の日の売上を引く
  const commission = cTiers ? { tiers: cTiers.map((t) => ({ at: t.at, rate: t.rate })), rate: cRate as number, base: less(cast.sales, tx?.sales) } : null; // ★0202f: 凍結の形に表と率を残す

  // 自由設計バック（metrics は cast 実績＋pointProducts で補完・sim 上書きは反映しない＝モック Vy(u) と同一）
  const metrics: Metrics = {
    hon: cast.hon,
    jonai: cast.jonai,
    dohan: cast.dohan,
    days: cast.days,
    sales: cast.sales,
    pt: input.pointProducts,
    champCnt: input.metrics?.champCnt ?? 0,
    bottleCnt: input.metrics?.bottleCnt ?? 0,
    ...stripUndefined(input.metrics),
  };
  // ★裁定490-4: 自由設計バックは体入の日の指標を引いた値で計算（metrics そのもの＝スライド・表示は減らさない）
  const cbacks0 = customBacks(input.customBackDefs, tx?.metrics ? lessMetrics(metrics, tx.metrics) : metrics);
  // ★裁定490（B2-3・2026-11-16 相談役）: 自由設計の定額のバック（basis flat）は指標を引いても残る＝バック「なし」（tx あり）で、その期の出勤した日（実働 > 0）が全部体入の日（trialWageByDay にある日）なら 0。
  //   体入の日と本採用の日が混ざる期は残す。tx が無い・出勤した日が 0 日＝従来のまま（1 バイト同値）
  const attendedDs = tx ? dailyBase.filter((r) => r.hours > 0).map((r) => r.d) : [];
  const allTrialFlat0 = !!tx && attendedDs.length > 0 && attendedDs.every((d) => input.trialWageByDay?.[d] !== undefined);
  const cbacks = allTrialFlat0 ? cbacks0.map((c) => (c.basis === "flat" ? { ...c, amount: 0 } : c)) : cbacks0;
  const customTotal = cbacks.reduce((sum, c) => sum + c.amount, 0);

  // ── ★C1/C2 挙動段（裁定96 ①②③・mig0114/0115）: 行型コンポーネントの結線 ──
  //   適用順＝バック・歩合（上の各項）→ achievement_bonus（priority 順）→ guarantee_min（最後）→ 控除。
  //   amount モードのみ結線。rate モードは v2.0 では**明示スキップ**（compSkipped に記録＝黙殺しない）。
  //   components 空＋salesTarget 未指定なら加算 0＝従来 gross と1バイト同値（golden 5931/125802 の構造保証）。
  const comps = (input.plan.components ?? [])
    .filter((c) => c.is_active !== false)
    .slice()
    .sort((x, y) => x.priority - y.priority);
  const compSkipped = comps.filter((c) => c.mode !== "amount" || c.amount === null).map((c) => `${c.kind}:${c.mode}`);
  const amountComps = comps.filter((c) => c.mode === "amount" && c.amount !== null);
  // ② achievement_bonus: 目標 = cast_norms.sales_target（0/なし=不適用）・実績 = 期間売上（cast.sales）。
  //   ★便 P173 T-2（起票110・0174 ★2）: params.thresholds の全段を読む＝目標×pct/100 に届いた段のうち★裁定404＝max（最上段のみ・既定）。店設定 bonus_tier_mode（0175）までは max 固定（lib/nox/bonus-tiers.ts）。
  //   旧形 {pct}／{pct, add}＝amount はコンポーネントの amount（1 段・100%＝旧実装と同値＝golden 不変）。
  const salesTarget = input.salesTarget ?? 0;
  let achievementBonus = 0;
  if (salesTarget > 0) {
    for (const c of amountComps) {
      if (c.kind !== "achievement_bonus") continue;
      achievementBonus += bonusOf(bonusTiersOf(c.params, c.amount), cast.sales, salesTarget, "max").total; // ★裁定404: 0175／P175 で店設定 bonus_tier_mode に接続
    }
  }

  // 総支給（★extrasTotal＝出勤ボーナス等の報奨金も役務提供の対価＝報酬総額に含める・裁定23-b ①）
  const grossBase =
    timePayRule +      // ★0154 D2: 報酬型（actual＝wd.timePay と同値）
    honBack +
    jonaiBack +
    extHonBack +       // ★0279（ext 未指定＝0）
    extJonaiBack +     // ★0279
    dohanBack +
    drinkBack +
    champBack +
    bottleBack +
    calculatedBack +    // ★裁定113/123 plan_rate・plan_fixed（凍結Σ一本）
    salesBack +
    customTotal +
    input.extrasTotal;

  // ③ achievement を足した総額に ① guarantee_min が**最後に床を張る**（差額補填・priority 順＝逐次適用は max と同値）
  let guaranteeAdd = 0;
  let guaranteeDay: { perDay: number; days: number; floor: number } | null = null; // ★0202f（ホストの骨格 A-1）: params.unit＝'day' の床＝日給 × 出勤日数（unit が無い・'month'＝今のまま）
  let topFloor = -1; // ★0202f（相談役 11/22 3:00）: 明細の日給の行は、効いた床（一番高い床）が日給のときだけ（額の式＝逐次の差額補填は変えない）
  for (const c of amountComps) {
    if (c.kind !== "guarantee_min") continue;
    const unit = (c.params as { unit?: unknown } | null | undefined)?.unit;
    let floor = c.amount as number;
    let day: { perDay: number; days: number; floor: number } | null = null;
    if (unit === "day") {
      const days = Math.max(0, Math.trunc(input.attendanceDays ?? effDays)); // 出勤日数＝attendanceDays（★門 17（484）: 打刻の出勤日・予定の無い日を含む・記録を優先・当欠は数えない・早退の日も 1 日）
      floor = (c.amount as number) * days;
      day = { perDay: c.amount as number, days, floor };
    }
    if (floor > topFloor) { topFloor = floor; guaranteeDay = day; } // 同じ高さなら先の部品（priority 順）
    const cur = grossBase + achievementBonus + guaranteeAdd;
    if (cur < floor) guaranteeAdd += floor - cur;
  }
  let gross = grossBase + achievementBonus + guaranteeAdd; // ①=控除前総支給への床（控除はこの後）
  // ★便 P175-prep P-5（裁定418）: CANON 型＝報酬率の段（UP 累積は時給履歴側・ここは倍率／支給率／減率／ボーナス／支給可否）を gross に差し込む。input.rules0175 が無ければ通らない
  let canon: (CanonOutcome & { backsDelta: number; timeDelta: number; bonus: number; payPctDelta: number; grossBefore: number; forecast?: NextWage | null }) | null = null;
  if (input.rules0175) {
    const o = canonOutcomeOf(input.rules0175, timePayRule);
    const backsTotal = honBack + jonaiBack + dohanBack + drinkBack + champBack + bottleBack + calculatedBack + salesBack + customTotal;
    const ap = canonApplyOf(o, { timePay: timePayRule, backsTotal, gross, salesSubtotal: input.rules0175.salesSubtotal });
    canon = { ...o, backsDelta: ap.backsDelta, timeDelta: ap.timeDelta, bonus: ap.bonus, payPctDelta: ap.payPctDelta, grossBefore: gross, forecast: canonNextWageOf(input.rules0175, timePayRule, wd.wage || eplan.base || 0) }; // ★ON-4 live: 基準＝今期の決定時給（加重平均＝スライド・保証・履歴の結果）＝プランの基本ではない // ★便 ON-4（C2-22）: 来期の時給見込み（金額に効かない）
    gross = ap.gross;
  }

  // ★裁定258／264: 調整控除＝gross 確定後・fixedDed 前に確定（率の分母は上の gross・全率行が同じ gross＝258-2）。
  //   before 群は源泉対象額から引く（264-6）・after 群は net 式で引く。sanction cap（下）の基底は生 gross のまま不変（264-5）。
  // ★裁定431 ①（Agoora 確定 10/26）: 委託（ホステス等報酬）は精算調整（遅刻・当欠・罰金ダイアログ・ノルマ未達の減額＝source settlement）を源泉の計算基礎から外す＝源泉の後に手取りから引く
  //   （裁判例：罰金は違約金で報酬の減額要素ではない）。雇用の懲戒減給（sanction）・不就労（shortfall）は従来どおり源泉前。行の before_withholding より優先
  const adj = adjustOf(effectiveAdjustmentsOf(input.adjustments ?? [], input.taxMode), gross);

  // 控除 ── ★裁定98: sanction（制裁）を他の kind から分離（二層ガード）。非 sanction は現行式と1バイト同値。
  const sanctionRows = (input.deductions ?? []).filter((d) => d.kind === "sanction");
  const otherDeds = sanctionRows.length ? input.deductions.filter((d) => d.kind !== "sanction") : input.deductions;
  const fixedDedBase = fixedDedOf(otherDeds, effDays, cast.sales, gross); // ★0195: pay_rate の分母＝gross（源泉の前）
  let sanction: SanctionResult | null = null;
  if (sanctionRows.length > 0) {
    const original = fixedDedOf(sanctionRows, effDays, cast.sales, gross); // 現行式（cap 前）★0195: pay_rate も
    if (input.employment === "雇用") {
      // 労基法91条: 1回 = 平均賃金の半日分・総額 = 一賃金支払期の賃金総額（=gross）の 1/10。
      // 平均賃金 null は暫定式 = max(floor(gross/暦日数), floor(gross/出勤日数×0.6))（整数演算・effDays=0 は前者のみ）。
      const provisional = input.avgDailyWage == null;
      const principle = Math.floor(gross / runDays); // ★起票255: 暫定式の暦日数＝期の暦日数（今までと同じ値・計算期間の日数にするかは決め待ち）
      const avg = input.avgDailyWage
        ?? (effDays > 0 ? Math.max(principle, Math.floor((gross * 3) / (effDays * 5))) : principle);
      const capEach = Math.floor(avg / 2);
      const capTotal = Math.floor(gross / 10);
      let subtotal = 0;
      for (const d of sanctionRows) {
        // 1回あたりの額は現行式（rate は売上%）。回数: day=effDays / month=1 / rate=1。
        const eachRaw = d.per === "rate" ? roundYen(((cast.sales || 0) * d.amount) / 100) : d.per === "pay_rate" ? roundYen(((gross || 0) * d.amount) / 100) : d.amount; // ★0195: pay_rate
        const count = d.per === "day" ? (d.dayCount ?? effDays) : 1; // ★0195: 日ごとのルールの引く日数
        subtotal += Math.min(eachRaw, capEach) * count;
      }
      const applied = Math.min(subtotal, capTotal);
      sanction = { original, applied, capEach, capTotal, avgDailyWage: avg, provisional };
    } else {
      // 委託＝上限なし（現行式そのまま）。employment 未設定は core が blocker 化済み＝ここは sim 経路のみ（同値計算）。
      sanction = { original, applied: original, capEach: null, capTotal: null,
        avgDailyWage: input.avgDailyWage ?? 0, provisional: false };
    }
  }
  const fixedDed = fixedDedBase + (sanction?.applied ?? 0);
  // ★0154 D3（裁定293-3・弁護士 L3）: 罰金の自動計算（当欠×額＋遅刻×額）は撤去＝常に 0。回数（fine.absentN／lateN）と閾値（penalty_config）は
  //   「遅刻・当欠の検知」として残し、減額は精算調整（payroll_adjustments source='settlement'＝裁定293 追補1）で店が個別に登録する。
  //   キー fine は凍結形・恒等式（net = gross − (fixedDed+fine+…)）の互換のため残す（旧 payslip の fine>0 は表示のみ）。
  const fine = 0;
  // ★源泉のみ periodDays（計算期間の暦日数）。fixedDedOf / normPenaltyOf は実出勤日数 effDays のまま（裁定23 #3）。
  // ★264-6: before 群の合計を源泉対象額から引く（0 未満は 0 で止める）。adjustments 空なら従来と 1 バイト同値（生 gross）。
  // ★0156（裁定309-6・便 V-2）: 日払い時に徴収済みの源泉を差し引く（負なら 0・超過は dailyWithholdingShort に保持＝core が warn）。日払いが無ければ従来式そのまま。
  // ★0172（裁定349・便 P172）: 日払いの種別で分岐＝settlement（日次精算）は期間精算から除外＝課税ベースから引く・既徴収の相殺はしない（日次で完結）。
  //   advance（前払）は課税ベースを変えず支給後控除だけ。dailyWithheld は凍結用に残す（源泉からは引かない＝dailyWithholdingShort は常に 0）。
  const dailySettlement = input.dailySettlementGross ?? 0;
  const dailyAdvance = input.dailyAdvanceGross ?? 0;
  const taxBase = Math.max(0, gross - adj.before - dailySettlement);
  // ★裁定571（案 B-1）: 前半分の行がある人だけ、後半分の課税の基礎から P1 を外し（taxBase2）、日数を D2 にする。無い人は下の式が今の文のまま（1 バイト同値）
  const fh = input.firstHalf && input.firstHalf.gross > 0 ? input.firstHalf : null;
  const taxBase2 = fh ? Math.max(0, taxBase - fh.gross - (fh.advanceGross ?? 0)) : taxBase; // ★0291: 1〜15 日の前払も前半分の累計に入る（無い人は 0＝今の式）
  const whDays = fh ? Math.max(0, fh.secondHalfDays) : input.periodDays;
  const wkind = input.withholdingKind ?? null; // ★裁定432: 区分を渡したときだけ区分の式（hostess＝従来の委託と同値・other_fee＝定率・manual／none＝0）
  // ★0188（裁定434 ④・T17 ②）: 二重控除の除外＝日次精算（settlement）は settlement_cycle='daily' の店だけ（RPC が拒否）。daily の店は日次で完結（課税ベースから除外＝上の dailySettlement）・
  //   それ以外の店は前払（advance）だけ＝課税ベースを変えず支給後控除だけ。したがって月次の 5,000 円×日数の控除と日次の 5,000 円×1 日が同じ期で重なることは無い。
  //   区分の自動額は税率表（withholding-rates.ts）を支払日で引く（withholdingPayDate・省略＝今日）。
  const withholdingAuto = fh
    ? (wkind ? autoWithholdingOf(wkind, taxBase2, whDays, input.withholdingPayDate) : withholdingOf(taxBase2, whDays, input.taxMode, input.taxClass)) // ★裁定571: 後半分＝(残り − 5,000×D2)
    : wkind ? autoWithholdingOf(wkind, taxBase, input.periodDays, input.withholdingPayDate) : withholdingOf(taxBase, input.periodDays, input.taxMode, input.taxClass);
  // ★裁定572-9: 指定額（裁定432-②＝その期の源泉の額の上書き）は月の合計と読む＝前半分の行がある人の後半分＝max(0, 指定額 − W1)。前半分の無い人は今の文のまま
  const overrideHalf = fh && typeof input.withholdingOverride === "number" && Number.isFinite(input.withholdingOverride) && input.withholdingOverride >= 0 ? Math.max(0, Math.trunc(input.withholdingOverride) - fh.withholding - (fh.advanceWithheld ?? 0)) : null;
  const withholdingFull = fh && overrideHalf != null
    ? (wkind ? effectiveWithholdingOf(wkind, withholdingAuto, overrideHalf) : withholdingAuto)
    : wkind ? effectiveWithholdingOf(wkind, withholdingAuto, input.withholdingOverride) : withholdingAuto;
  const empDedLines = wkind === "manual" ? employeeDeductionLinesOf(input.employeeDeductions) : []; // ★裁定432 ③: 社員の控除＝入れた分だけ
  const empDed = employeeDeductionsTotalOf(empDedLines);
  const dailyPaid = input.dailyPaidGross ?? dailySettlement + dailyAdvance + (fh ? fh.gross : 0); // ★裁定571: 前半分の額面 P1 も支給後控除（collect の dailyPaidGross には入っている）
  const dailyWithheld = input.dailyWithheld ?? 0;
  // ★0291（裁定575-1・案 A 累計）: 前払で引いた源泉がある人だけ月末で精算（advanceSettleWithholdingOf＝式の 1 か所）。無い人は今の文のまま（1 バイト同値）
  const advWh = typeof input.advanceWithheld === "number" && Number.isFinite(input.advanceWithheld) && input.advanceWithheld > 0 ? Math.trunc(input.advanceWithheld) : 0;
  const withholding = advWh > 0
    ? advanceSettleWithholdingOf({ monthly: withholdingFull, advanceWithheld: advWh, overridden: wkind != null && isAutoWithholdingKind(wkind) && (fh ? overrideHalf != null : typeof input.withholdingOverride === "number" && Number.isFinite(input.withholdingOverride) && input.withholdingOverride >= 0) })
    : withholdingFull;
  const dailyWithholdingShort = 0;
  // ★0154 D3（裁定293-3）: ノルマ未達の罰金も撤去＝常に 0（normPenaltyOf は純関数として残す・normConfig は検知の器）。
  const normPenalty = 0;
  void normPenaltyOf; void effDohan;

  // ★258-8／264-11: 調整控除を引いた差引が負なら net=0 で止め、超過額を adjustOverflow に保持（DB 列は作らない）。
  //   床は調整控除が食い込む分に限る（min(調整合計, −netRaw)）＝adjustments 空なら従来式そのまま（既存の負 net も不変＝回帰）。
  //   恒等: net = gross − (fixedDed+fine+withholding+ar+adv+okuri+normPenalty+adjBefore+adjAfter+dailyPaidGross) + adjustOverflow（★0156: 日払い済みは支給後控除＝源泉後に引く・無ければ 0）。
  const adjTotal = adj.before + adj.after;
  const netRaw =
    gross -
    fixedDed -
    fine -
    withholding -
    input.arDeduct -
    input.advanceDeduct -
    input.okuriDeduct -
    normPenalty -
    adjTotal -
    dailyPaid -
    empDed; // ★裁定432 ③: 社員の控除（無ければ 0＝従来式）
  const adjustOverflow = Math.min(adjTotal, Math.max(0, -netRaw));
  const net = netRaw + adjustOverflow;

  return {
    plan: input.plan,
    eplan,
    hasOv,
    wage: wd.wage,
    timePay: timePayRule, // ★0154 D2: 報酬型（actual は wd.timePay と同値）
    ...(payRule ? { payRule } : {}), // ★0154 D2: actual はキー無し（golden 不変）
    wHours: wd.wHours,
    wbasis: wd.wbasis,
    wdays: wd.wdays,
    ...(wd.guarantee ? { guarantee: wd.guarantee } : {}), // ★N3: 保証が効いた cast だけキーを持つ（凍結の互換）
    ...(wd.slideBasis ? { slideBasis: wd.slideBasis } : {}), // ★N3b: 'next' の店だけ
    ...((wd0 ?? wd).bands ? { bands: (wd0 ?? wd).bands } : {}), // ★時間帯の時給を当てた日がある cast だけ（無い cast はキーを持たない＝凍結の形も 1 バイト同じ）
    ...(wd.trial || tx ? { trial: { ...(wd.trial ?? { days: 0, hours: 0, pay: 0 }), backNone: !!tx } } : {}), // ★裁定490: 体入の日がある cast だけ（無い cast は従来と 1 バイト同値）
    honBack,
    jonaiBack,
    ...(xn ? { extHonBack, extJonaiBack } : {}), // ★0279: 入力 ext がある cast だけキーを持つ
    dohanBack,
    drinkBack,
    champBack,
    bottleBack,
    calculatedBack,   // ★裁定113/123 凍結Σ
    sRate,
    salesBack,
    cbacks,
    customTotal,
    achievementBonus, // ★裁定96-②
    guaranteeAdd,     // ★裁定96-①
    ...(guaranteeDay ? { guaranteeDay } : {}), // ★0202f: unit＝'day' の部品があるときだけキーを持つ（今の明細と凍結は 1 バイト同値）
    ...(commission ? { commission } : {}),     // ★0202f: 段の表があるときだけ
    compSkipped,      // ★rate モード等の明示スキップ（黙殺しない）
    ...(canon ? { canon } : {}), // ★便 P175-prep P-5: CANON 型の判定と差分（rules0175 を渡した cast だけキーを持つ＝凍結の互換）
    gross,
    fixedDed,
    sanction, // ★裁定98
    fine,
    withholding,
    arDeduct: input.arDeduct,
    advanceDeduct: input.advanceDeduct,
    okuriDeduct: input.okuriDeduct,
    normPenalty,
    adjBefore: adj.before, // ★裁定258／264
    adjAfter: adj.after,
    adjustOverflow,
    ...(dailyPaid || dailyWithheld ? { dailyPaidGross: dailyPaid, dailyWithheld, dailyWithholdingShort } : {}), // ★0156: 日払いがある cast だけキーを持つ（golden 不変）
    ...(dailySettlement ? { dailySettlementGross: dailySettlement } : {}), // ★0172（裁定349）: 種別別の合計（あるときだけ）
    ...(dailyAdvance ? { dailyAdvanceGross: dailyAdvance } : {}),
    ...(fh ? { firstHalf: { gross: fh.gross, withholding: fh.withholding, days: fh.days, secondHalfDays: fh.secondHalfDays, ...(overrideHalf != null && wkind ? { overrideTotal: Math.trunc(input.withholdingOverride as number) } : {}), ...(fh.advanceGross ? { advanceGross: fh.advanceGross, advanceWithheld: fh.advanceWithheld ?? 0 } : {}) } } : {}), // ★0291: 1〜15 日の前払がある人だけ
    ...(advWh > 0 ? { advanceWithheld: advWh } : {}), // ★0291（裁定575-1）: 前払で源泉を引いた人だけキーを持つ（golden 不変） // ★裁定572-9: 指定額の人だけ月の合計の指定額を残す // ★裁定571（案 B-1）: 前半分の行がある人だけキーを持つ（凍結の互換・golden 不変）
    ...(input.taxMode === "雇用" && input.taxClass ? { taxClass: input.taxClass } : {}), // ★0172（裁定349）: 雇用の甲／乙（雇用のときだけ）
    ...(wkind ? { withholdingKind: wkind, withholdingAuto, ...(withholdingFull !== withholdingAuto || typeof input.withholdingOverride === "number" ? { withholdingOverride: withholdingFull } : {}) } : {}), // ★裁定432
    ...(empDedLines.length ? { employeeDeductions: empDedLines, employeeDeductionTotal: empDed } : {}), // ★裁定432 ③
    net,
    lateN: input.fine.lateN,
    absentN: input.fine.absentN,
    taxMode: input.taxMode, // ★凍結（供給源は buildPayInput の input.taxMode）
  };
}

/** 月の総pt（精密仕様 §0.1）: 本指名3・同伴2・場内1 ＋ 本指名商品pt */
export function castPts(
  cast: { hon: number; jonai: number; dohan: number },
  pointProducts: number,
): number {
  return cast.hon * 3 + cast.jonai * 1 + cast.dohan * 2 + pointProducts;
}

function stripUndefined<T extends object>(obj?: T): Partial<T> {
  if (!obj) return {};
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}
