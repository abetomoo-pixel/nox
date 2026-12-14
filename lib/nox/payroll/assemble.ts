// PayInput 組み立て（純関数・DB を知らない＝verify で直接叩ける）。
// collect.ts が読んだ cast 1人分の raw ＋ 店共通マスタ → payOf の入力 object を作る。
// 天引き3種（arDeduct/advanceDeduct/okuriDeduct）は二段 payOf の確定天引き額（F2e-1 で ar・F2e-2 で adv/okuri を結線）。
// net = pay.net（B: サーバが net の責務）。★extras は gross に内在化され源泉対象＝外側加算は行わない（裁定26）。

import { periodKeyOf } from "./slide"; // ★裁定338（0168）
import { castPts, employeeTaxClassOf, type SalesBackStep } from "../pay"; // ★裁定343（0170・便 W5-2b）: daily＋件数基準の dayPts（pay.ts と同じ式）
import { roundPt1 } from "../money";
import { defaultWithholdingKindOf, withholdingKindOf } from "./withholding-kind"; // ★裁定432
import type {
  PayInput,
  CompPlan,
  PlanOverride,
  Deduction,
  PenaltyConfig,
  NormPenaltyConfig,
  BackDef,
  TaxMode,
} from "../pay";
import type { AdjustmentRow } from "./adjust"; // 裁定258／264
import { rateHistoryInputOf, type RateHistoryRow } from "@/lib/nox/rules-0175/rate-history"; // ★便 P175-prep P-1
import { halfDaysOf } from "./pay-split"; // ★裁定571（案 B-1）: 前半分／後半分の暦日数
import type { CanonCtx } from "@/lib/nox/rules-0175/canon"; // ★便 P175-prep P-5

// breakdown_json の器: { pay: PayResult, extras: Extra[] }。
// #32 出勤インセンティブは extras に {kind:'attendance_bonus', amount, label, source:incentive行id} を乗せる。
export type Extra = { kind: string; amount: number; label?: string; source?: string; /** ★起票170: punch_break_note の休憩の分（明細の 1 行に使う・0 円） */ minutes?: number };

// cast 1人分の集計済み raw（collect.ts が組む）。taxMode は core が解決して別引数で渡す。
export type CastRaw = {
  castId: string;
  castName: string;
  sales: number;
  hon: number;
  jonai: number;
  dohan: number;
  // mig0086: 率バックの母数＝窓内 Σcheck_lines.line_total（fee_kind 別・cast_id=本人・裁定iii/vi）。
  //   collect.ts が 0 埋めで必ず格納（per_count プランでは payOf が読まない）。
  honShimeiAmt: number;
  jonaiShimeiAmt: number;
  ext?: import("../pay").ExtNomInput; // ★0279（裁定567・568・525）: 延長指名のバック・無料の指名の除外（旗 mig0279On() が true のときだけ collect が格納）
  daily: { bizDate: string; sales: number; hours: number }[];
  /** ★時間帯の時給（旗 HOURLY_BANDS_ON の後ろ・帯のあるプランの人・★束 T（裁定584 の 1）: 上書きのある人は 0 円の区切りがある日だけ＝0 円でない区切りは null）: 営業日→帯で切った区切り・シフトの区間で切った区切り・シフトの開始と終了の時刻の帯の額 */
  hourlyBands?: { byDay: Record<string, import("./hourly-bands").BandSeg[]>; shiftByDay: Record<string, import("./hourly-bands").BandSeg[]>; edges: Record<string, [number | null, number | null]> };
  productBack: { drink: number; champ: number; bottle: number };
  calculatedBack: number; // ★裁定113: Σ check_cast_backs.calculated_back_amount（null=0・collect が必ず格納）
  pointProducts: number;
  champCnt: number;
  bottleCnt: number;
  days: number; // punch-match final ∈ {ok,late} の営業日数 ★門 17（484）: 出勤した日（attendedDatesOf・予定の無い日の出勤を含む・記録を優先）の数
  attendedDates?: string[]; // ★門 17（484）: 出勤した営業日（表示と前半分の数え・お金の式は読まない・fixture は省略可）
  lateN: number;
  absentN: number;
  anomalyCount: number; // out 欠損等 S8 anomaly のある日数（表示のみ・論点3）
  noShiftDates?: string[]; // ★便 M-10（2026-10-26）: シフト無し出勤の営業日（打刻 in あり・確定シフトなし・今日まで）＝時給なし・表示と要対応だけ
  beforeJoinedDates?: string[]; // ★起票255（決め ウ・Agoora 2026-11-30）: 入店日より前の出勤の営業日（期の中・in の打刻・ある cast だけ）＝表示と確定の止めだけ（buildPayInput は読まない＝お金は不変）
  punchRoundNote?: { days: number; unit: number; mode: string }; // ★0213（相談役 11/25 の便 E2）: 丸めが効いた日の数と規則（明細の注記 1 行・0 円）
  punchBreakNote?: { min: number; days: number }; // ★起票170（便 M の M2-8）: 勤務の時間から引いた休憩の分と日数（明細の注記 1 行・0 円）
  openBreakDates?: string[]; // ★0214（休憩・相談役 11/25 の D5）: 閉じていない休憩のまま退勤がある日（休憩開始〜退勤を休憩にした）。ある cast だけ・表示のみ
  missingOutDates?: string[]; // ★N3 AV-4（2026-09-24）: 退勤の記録が無い勤務の営業日（in あり・out なし・final ok|late）。表示のみ・fixture は省略＝従来と同値
  plan: CompPlan | null; // cast_plan 未設定なら null（core が blocker 化）
  override?: PlanOverride;
  // ★夜間便 N3（裁定287-5）: 期と重なる保証行（cast_plan.overrides_json.guarantee=true）。collect が格納・fixture は省略＝従来と同値
  guarantees?: { validFrom: string; validTo: string | null; base: number }[];
  // ★便 P175-prep P-1（裁定416・0175 v2 cast_rate_history）: フラグ true のとき collect が格納＝営業日ごとの基本＋段の累積加算と保証（履歴）を guaranteeByDay に写す。無ければ従来（保証 3 行形）
  rateHistory?: RateHistoryRow[];
  // ★便 P175-prep P-5（裁定418）: CANON 型の文脈（フラグ true のとき collect が格納）
  rules0175?: CanonCtx;
  // ★夜間便 N3b（裁定288）: slide_apply と「営業日の暦月→その前月の合計」。'next' の店でだけ collect が格納（'current'／fixture は無し＝従来と同値）
  slideApply?: "next" | "current";
  prevMonthTotals?: Record<string, { sales: number; pts: number }>; // key＝営業日が属する暦月 'YYYY-MM'（値＝その前月の合計）
  // ★裁定338＋追補1（0168・便 P168）: プランの判定期間（monthly／half のときだけ collect が格納・daily／fixture は無し＝従来と同値）。slideTotals＝期間キー→累計（'next' なら前の期間の累計）
  slidePeriod?: "monthly" | "half";
  slideTotals?: Record<string, { sales: number; pts: number }>;
  slideProvisional?: boolean; // 期の末日が今日より後＝期首〜今日の累計で暫定
  // ★裁定343（0170・便 W5-2b）: 判定基準と対象（sales・全員のときは collect が格納しない＝従来と同値）。
  //   slideBasis＝hon_count／dohan_count（monthly／half は slideTotals.sales に件数が入る・daily は slideDailyBasis＝bizDate→件数）。
  //   slideScope＝対象ランク（非空のときだけ）・excluded＝対象外（collect がプランの段を空にして base のまま・凍結形に印）。
  slideBasis?: "hon_count" | "dohan_count";
  slideDailyBasis?: Record<string, number>;
  slideScope?: { basis: "sales" | "hon_count" | "dohan_count"; rankIds: string[]; castRankId: string | null; excluded: boolean };
  /** ★便 X13-I I-5: 提案の目標（採用軸で解決済み・個別＞プラン既定）。未指定＝提案なし */
  normTargets4?: Partial<Record<import("./norm-proposal").NormAxis4, number | null>>;
  norm: { days: number; dohan: number; salesTarget?: number; salesTargetSource?: "override" | "plan" | null }; // ★裁定96-②: salesTarget=achievement の目標（0/なし=不適用）・★裁定347 追補2（便 N1014 A-4）: 出所（個別／プラン既定）＝core が凍結形へ
  taxProfileMode: TaxMode | null; // cast_tax_profiles 未登録なら null（core が gate）
  dependentsForm?: boolean | null; // ★0172（裁定349）: 扶養控除等申告書の提出（雇用の甲／乙・fixture は省略＝乙）
  /** ★裁定432（0183 ★4・フラグ MIG_0183_APPLIED のときだけ collect が格納＝false／fixture は無し＝従来と同値）: 区分の保存値（null＝既定）・その期の指定額・社員の控除 */
  w432?: { stored: string | null; override: number | null; deductions: import("./withholding-kind").EmployeeDeductionRow[] };
  employment: "委託" | "雇用" | null; // ★裁定98: casts.employment（null＋sanction 行ありは core が no_employment blocker）
  avgDailyWage: number | null; // ★裁定98-C: 平均賃金（直近3確定期）。null=payOf の暫定式
  /** ★241（相談役 11/27 20:30 の ■2・裁定512-12 のまま）: ノルマ未達の減額（雇用）の提案の上限の材料のうち、登録の関数と同じ式の側（collect.loadSanctionCapBasis）。core が「今の提案の式」と比べて、上限が小さくなるほうを使う。無ければ今までの材料だけ */
  sanctionCapBasis?: { avg: number | null; gross: number | null; soFar: number };
  // ★裁定258／264: run 別調整控除（payroll_adjustments・当該 cast 分）。optional＝collect の結線は次レーン（未結線は []）。
  //   二段 payOf（core 187／205）の両方へ同じ行が入る＝調整が先に引かれ available が減る（裁定258 配分順序）。
  adjustments?: AdjustmentRow[];
  // ★0154 D2／D6（裁定291 追補1 B・294-8）: 報酬型の入力と計算期間。collect が格納・fixture は省略＝従来と同値
  shiftHoursByDate?: Record<string, number>; // 確定シフトの時間（bizDate→h・shift_guarantee 用）
  shortfallDays?: { bizDate: string; shiftId: string; startHm: string; endHm: string; inHm: string | null; outHm: string | null }[]; // ★324-3（便 L-2-4）: 不就労控除の入力（collect が格納・fixture は省略）
  attendanceDays?: number;                   // 出勤区分（shukkin／late／dohan）の回数（per_shift 用）
  calcPeriod?: { start: string; end: string }; // 計算期間（入店日／退店日で run の期間を切る・payslips.calc_period_* へ凍結）
  // ★0156（裁定309-6／309-8・便 V-2）: 日払い済み（期間内の daily_pays 合計）と run 別控除上書き（当該 cast 分）。core が格納・fixture は省略＝従来と同値
  dailyPaid?: { gross: number; withheld: number; n: number; settlementGross?: number; advanceGross?: number; advanceWithheld?: number; h1AdvanceGross?: number; h1AdvanceWithheld?: number }; // ★0172（裁定349）: 種別別の合計（collect が格納）・★0291: 前払で引いた源泉（あるときだけ）
  /** ★裁定571（案 B-1）: 前半分の支払いの行の和（額面・源泉・D1＝行の値）。月 2 回の店で行がある人だけ core が格納（無ければキーなし＝従来と同値） */
  firstHalf?: { gross: number; withholding: number; days: number; advanceGross?: number; advanceWithheld?: number }; // ★0291: 1〜15 日の前払（前半分の累計）
  deductionOverrides?: DeductionOverride[];
  /** ★0195（裁定447 ④）: キャスト別の適用（deduction_rule_casts＝enabled／amount_override）。run 別（deductionOverrides）はこの後＝最優先のまま。無ければキーなし＝従来と同値 */
  ruleCastOverrides?: DeductionOverride[];
  /** ★0195（裁定447 差し替え版）: その期の cast_day_deductions（既定と違う日だけ行）。無ければキーなし＝従来と同値 */
  dayDeductions?: DayDeductionRow[];
  /** ★裁定490（0201l の後の結線・2026-11-16）: 体入の材料（collect が格納＝体入の期間が期に掛かり体入の時給がある cast だけ・fixture は無し＝従来と同値）。
   *  dates＝体入の時給を当てる日（体入の期間の中で出勤した日）・exclude＝バック「なし」の店だけ（体入の期間の営業日の分） */
  trial?: import("./trial").TrialRaw;
  /** ★裁定490（12 点の 2）: 体入の期間が期に掛かるのに体入の時給が店にも本人にも無い＝プランの時給のまま（core が注意を出す・確定は止めない） */
  trialWageUnset?: boolean;
};
/** ★0195: 日ごとの控除の on／off の行（cast_day_deductions） */
export type DayDeductionRow = { deductionId: string; bizDate: string; enabled: boolean };

// ★0156（裁定309-8＝300 追補1）: run 別・cast 別の固定控除の上書き行（payroll_run_deduction_overrides）。
export type DeductionOverride = { deductionId: string; enabled: boolean; amountOverride: number | null };

/** ★0156: 店の固定控除に cast 別の上書きを当てる（純関数）。enabled=false は除外・amount_override 非 null は amount を置換（per／kind は不変）。上書きが無ければ同じ配列を返す */
export function applyDeductionOverrides(deductions: Deduction[], overrides: DeductionOverride[] | undefined): { deductions: Deduction[]; applied: DeductionOverride[] } {
  if (!overrides || overrides.length === 0) return { deductions, applied: [] };
  const byId = new Map(overrides.map((o) => [o.deductionId, o]));
  const applied: DeductionOverride[] = [];
  const out: Deduction[] = [];
  for (const d of deductions) {
    const o = byId.get(d.id);
    if (!o) { out.push(d); continue; }
    applied.push(o);
    if (!o.enabled) continue;
    out.push(o.amountOverride != null ? { ...d, amount: o.amountOverride } : d);
  }
  return { deductions: out, applied };
}

/** ★0195（裁定447 ④）: 店のルール → キャスト別の適用（enabled／amount_override）→ run 別の上書き（0156＝最優先）の順に当てた控除（純関数・どちらも無ければ同じ配列） */
export function effectiveDeductionsOf(deductions: Deduction[], ruleCast: DeductionOverride[] | undefined, runOverrides: DeductionOverride[] | undefined): Deduction[] {
  return applyDeductionOverrides(applyDeductionOverrides(deductions, ruleCast).deductions, runOverrides).deductions;
}
/** ★0195（裁定447 差し替え版）: per=day の「引く日数」＝always は 出勤日数 − off にした出勤日・pick は on にした出勤日（出勤していない日の行は数えない）。行も pick も無ければ同じ配列（golden 不変） */
export function dayDeductionCountsOf(deductions: Deduction[], rows: readonly DayDeductionRow[] | undefined, workedDates: ReadonlySet<string>, days: number): Deduction[] {
  const rs = (rows ?? []).filter((r) => workedDates.has(r.bizDate));
  let changed = false;
  const out = deductions.map((d) => {
    if (d.per !== "day") return d;
    const mine = rs.filter((r) => r.deductionId === d.id);
    if (d.dayRule === "pick") { changed = true; return { ...d, dayCount: new Set(mine.filter((r) => r.enabled).map((r) => r.bizDate)).size }; }
    if (mine.length === 0) return d;
    changed = true;
    return { ...d, dayCount: Math.max(0, days - new Set(mine.filter((r) => !r.enabled).map((r) => r.bizDate)).size) };
  });
  return changed ? out : deductions;
}
/** ★0195: 日計の「控除」列＝その日に引いた日ごとの控除（always＝off の行が無い出勤日・pick＝on の行がある出勤日）＝金額と内訳 */
export function dailyDeductionsOf(deductions: readonly Deduction[], rows: readonly DayDeductionRow[] | undefined, workedDates: ReadonlySet<string>): Map<string, { amount: number; notes: string[] }> {
  const m = new Map<string, { amount: number; notes: string[] }>();
  const dayRules = deductions.filter((d) => d.per === "day");
  if (dayRules.length === 0) return m;
  const key = (id: string, d: string) => `${id}|${d}`;
  const state = new Map<string, boolean>();
  for (const r of rows ?? []) state.set(key(r.deductionId, r.bizDate), r.enabled);
  for (const d of [...workedDates].sort()) {
    for (const rule of dayRules) {
      const st = state.get(key(rule.id, d));
      const on = st ?? rule.dayRule !== "pick";
      if (!on || !(rule.amount > 0)) continue;
      const cur = m.get(d) ?? { amount: 0, notes: [] };
      cur.amount += rule.amount; cur.notes.push(`${rule.name}（¥${rule.amount.toLocaleString("en-US")}）`);
      m.set(d, cur);
    }
  }
  return m;
}

// 店共通マスタ（loadStoreMasters が組む）。
export type StoreMasters = {
  payTimeBasis?: "punch" | "shift"; // ★裁定324（便 L-2-3）
  paySplit?: "twice"; // ★裁定571（案 B-1）: 月 2 回払いの店だけ（collect が格納・月 1 回の店はキーなし＝従来と同値）。core が前半分の行を読むかの印
  salesBasis?: "subtotal"; // ★2026-11-19（相談役 ②）: 店の売上の基準が小計のときだけ（請求額の店はキーなし＝従来と 1 バイト同値）＝明細の凍結形へ写す
  lateGraceMin?: number; // ★裁定324-3（便 L-2-4）: 遅刻の猶予（penalty_config.late_grace_min・未設定＝punch-match の既定 10）: 店の勤務時間の計算基準（run の期の初日で解決済み・未指定＝'punch'）
  penalty: PenaltyConfig;
  normConfig: NormPenaltyConfig;
  /** ★便 X13-I I-5: ノルマ未達の減額の提案（4 軸の設定・採用軸・就業規則の定め）。未指定＝提案なし（fixture／golden は従来どおり） */
  normPenalty4?: { cfg: import("./norm-proposal").NormPenalty4; axes: Record<import("./norm-proposal").NormAxis4, boolean>; shimeiScope: "hon" | "hon_jonai"; hasWorkRule: boolean };
  deductions: Deduction[];
  customBackDefs: BackDef[];
  /** ★便 GV-C C-10（R-5c）: 店の sys_sales_rate が OFF のとき []（売上率テーブルを効かせない）。未指定＝pay.ts の既定（従来どおり・golden 不変） */
  salesBackTable?: SalesBackStep[];
  /** ★売掛の束（PLAN_AR_1208 Q3＝B）: 雇用のキャストの売掛の天引きを源泉の後の額の 1/4 まで（店の設定 ar_deduct_cap_quarter が true の時だけ・既定はキーなし） */
  arDeductCapQuarter?: true;
};

// 'YYYY-MM-DD' → 日（payOf の DailyRecord.d は日次表示用の識別子・期間は単月なので日で一意）。
function dayNum(bizDate: string): number {
  return Number.parseInt(bizDate.slice(8, 10), 10);
}

// 二段 payOf の確定天引き額を注入（1回目 全0 で available 算出→送り→前借り→売掛の順に共通 budget 消費→
//   確定額で再計算）。arDeduct=F2e-1・advanceDeduct/okuriDeduct=F2e-2。positional 追加＝既存4引数呼び出しと後方互換。
// ★periodDays / extrasTotal は必須（既定値を置かない＝呼び出し側が必ず明示する）。
//   periodDays は「計算期間の暦日数（両端含む）」＝源泉の 5,000円×日数 の日数（裁定23）。
//   extrasTotal は出勤ボーナス等の加算合計＝gross に入り源泉対象になる（裁定23-b ①）。
/** ★N3: 保証行（valid_from〜valid_to）を営業日ごとの base に写す。保証行が期の日に 1 日も掛からなければ {}（キーを足さない） */
/** ★便 P175-prep P-1（裁定416）: 履歴（cast_rate_history）があれば営業日ごとの rate を履歴で解く＝基本＋段の累積加算（up）・手動・保証を日別の床として guaranteeByDay に乗せる（wageDetail は max(gBase, eplan.base) を取る＝従来経路の流用）。履歴が無ければ従来の保証 3 行形 */
export function rateInputOf(raw: Pick<CastRaw, "daily" | "guarantees" | "rateHistory" | "plan">): Pick<PayInput, "guaranteeByDay" | "guaranteeSpans"> {
  const g3 = guaranteeInputOf(raw);
  if (!raw.rateHistory || raw.rateHistory.length === 0) return g3;
  const planBase = raw.plan?.base ?? 0;
  const { baseByDay, guaranteeByDay } = rateHistoryInputOf(raw.rateHistory, raw.daily.map((d) => d.bizDate), planBase, dayNum);
  const merged: Record<number, number> = { ...(g3.guaranteeByDay ?? {}) };
  for (const [d, v] of Object.entries(guaranteeByDay)) merged[Number(d)] = Math.max(merged[Number(d)] ?? 0, v);
  for (const [d, v] of Object.entries(baseByDay)) if (v > planBase) merged[Number(d)] = Math.max(merged[Number(d)] ?? 0, v); // 基本と同額の日は床を作らない（従来と同じ行になる）
  const spans = raw.rateHistory.filter((r) => r.kind === "guarantee").map((r) => ({ from: r.valid_from, to: r.valid_to, base: r.rate }));
  return Object.keys(merged).length ? { guaranteeByDay: merged, guaranteeSpans: [...(g3.guaranteeSpans ?? []), ...spans] } : {};
}
export function guaranteeInputOf(raw: Pick<CastRaw, "daily" | "guarantees">): Pick<PayInput, "guaranteeByDay" | "guaranteeSpans"> {
  const gs = raw.guarantees ?? [];
  if (gs.length === 0) return {};
  const byDay: Record<number, number> = {};
  for (const d of raw.daily) {
    const g = gs.find((x) => x.validFrom <= d.bizDate && (x.validTo === null || d.bizDate <= x.validTo));
    if (g) byDay[dayNum(d.bizDate)] = g.base;
  }
  if (Object.keys(byDay).length === 0) return {};
  return { guaranteeByDay: byDay, guaranteeSpans: gs.map((g) => ({ from: g.validFrom, to: g.validTo, base: g.base })) };
}

/** ★N3b: 'next' の店の営業日ごとに「その暦月の前月の合計」を写す。'current'／欠損・前月データ無し＝{}（キーを足さない） */
export function slideInputOf(raw: Pick<CastRaw, "daily" | "slideApply" | "prevMonthTotals" | "slidePeriod" | "slideTotals"> & Partial<Pick<CastRaw, "slideBasis" | "slideDailyBasis" | "sales" | "hon" | "jonai" | "dohan" | "pointProducts">>): Pick<PayInput, "slideByDay"> {
  // ★裁定338＋追補1（0168・便 P168）: monthly／half＝その営業日が属する期間の累計を全日に載せる（同じ段がその期間の全勤務時間に当たる・pay.ts は不変）
  //   ★裁定343（0170・便 W5-2b）: 件数基準（hon_count／dohan_count）は collect が slideTotals.sales に件数を入れる＝ここは同じ式（判定値の意味だけ変わる）
  if (raw.slidePeriod === "monthly" || raw.slidePeriod === "half") {
    const byDay: Record<number, { month: string; sales: number; pts: number }> = {};
    for (const d of raw.daily) { const key = periodKeyOf(d.bizDate, raw.slidePeriod); const t = raw.slideTotals?.[key] ?? { sales: 0, pts: 0 }; byDay[dayNum(d.bizDate)] = { month: key, sales: t.sales, pts: t.pts }; }
    return Object.keys(byDay).length ? { slideByDay: byDay } : {};
  }
  // ★裁定343: daily＋件数基準＝その日の件数で段（month＝営業日・pts は pay.ts の dayPts と同じ式＝月の総 pt を日次売上比で按分）。'next' の店は従来（前月売上）を優先しない＝基準が件数なら件数
  if (raw.slideBasis && raw.slideDailyBasis) {
    const pts = castPts({ hon: raw.hon ?? 0, jonai: raw.jonai ?? 0, dohan: raw.dohan ?? 0 }, raw.pointProducts ?? 0);
    const totalSales = raw.daily.reduce((s, d) => s + d.sales, 0) || raw.sales || 1;
    const byDay: Record<number, { month: string; sales: number; pts: number }> = {};
    for (const d of raw.daily) byDay[dayNum(d.bizDate)] = { month: d.bizDate, sales: raw.slideDailyBasis[d.bizDate] ?? 0, pts: roundPt1(pts * (d.sales / totalSales)) };
    return Object.keys(byDay).length ? { slideByDay: byDay } : {};
  }
  if (raw.slideApply !== "next") return {};
  const byDay: Record<number, { month: string; sales: number; pts: number }> = {};
  for (const d of raw.daily) {
    const month = d.bizDate.slice(0, 7);
    const t = raw.prevMonthTotals?.[month] ?? { sales: 0, pts: 0 }; // 前月の実績が無い＝0＝最下段（288-3）
    byDay[dayNum(d.bizDate)] = { month, sales: t.sales, pts: t.pts };
  }
  return Object.keys(byDay).length ? { slideByDay: byDay } : {};
}

/** 計算期間の暦日数（両端含む・UTC 差分＝window.periodDaysBetween と同式） */
export function calcDaysOf(p: { start: string; end: string }): number {
  return Math.round((Date.parse(p.end + "T00:00:00Z") - Date.parse(p.start + "T00:00:00Z")) / 86_400_000) + 1;
}
/** ★0154 D6（裁定294-8／税理士 T1）: 計算期間＝run の期間を入店日（joined_on）／退店日（left_on）で切る。両方 null なら run の期間 */
export function calcPeriodOf(win: { periodStart: string; periodEnd: string }, joinedOn: string | null | undefined, leftOn: string | null | undefined): { start: string; end: string } {
  const start = joinedOn && joinedOn > win.periodStart ? joinedOn : win.periodStart;
  const end = leftOn && leftOn < win.periodEnd ? leftOn : win.periodEnd;
  return { start, end: end < start ? start : end };
}
export function buildPayInput(
  raw: CastRaw,
  taxMode: TaxMode,
  masters: StoreMasters,
  periodDays: number,
  extrasTotal: number,
  arDeduct = 0,
  advanceDeduct = 0,
  okuriDeduct = 0,
): PayInput {
  if (!raw.plan) throw new Error(`buildPayInput: plan 未設定（cast ${raw.castId}）`);
  return {
    cast: {
      hon: raw.hon, jonai: raw.jonai, dohan: raw.dohan, days: raw.days, sales: raw.sales,
      honShimeiAmt: raw.honShimeiAmt, jonaiShimeiAmt: raw.jonaiShimeiAmt, // mig0086
      ...(raw.ext ? { ext: raw.ext } : {}), // ★0279: 無ければキーを持たない（1 バイト同値）
    },
    daily: raw.daily.map((d) => ({ d: dayNum(d.bizDate), hours: d.hours, sales: d.sales })),
    plan: raw.plan,
    override: raw.override,
    ...rateInputOf(raw), // ★N3: 保証行が無ければ何も足さない（キー自体を持たない＝従来と 1 バイト同値）。★P175-prep P-1: 履歴があれば履歴で（フラグ true のときだけ collect が格納）
    ...(raw.rules0175 ? { rules0175: raw.rules0175 } : {}), // ★P175-prep P-5
    ...(masters.payTimeBasis === "shift" ? { payTimeBasis: "shift" as const } : {}), // ★324（便 L-2-3）: 'shift' のときだけキーを足す（'punch'／未指定＝従来と 1 バイト同値）
    ...slideInputOf(raw), // ★N3b: 'next' でなければ何も足さない
    // ★裁定490（0201l の後の結線）: 体入の日（日番号→体入の時給）とバック「なし」の除外。trial が無ければキーを足さない＝従来と 1 バイト同値（golden 不変）
    ...(raw.trial && raw.trial.dates.length ? { trialWageByDay: Object.fromEntries(raw.trial.dates.map((d) => [dayNum(d), raw.trial!.wage])) } : {}),
    ...(raw.trial?.exclude ? { trialBackExclude: raw.trial.exclude } : {}),
    ...(raw.hourlyBands ? { // ★時間帯の時給（無い人はキーを足さない＝従来と 1 バイト同値）
      hourlyBandsByDay: Object.fromEntries(Object.entries(raw.hourlyBands.byDay).map(([k, v]) => [dayNum(k), v])),
      hourlyBandsShiftByDay: Object.fromEntries(Object.entries(raw.hourlyBands.shiftByDay).map(([k, v]) => [dayNum(k), v])),
      hourlyBandEdgesByDay: Object.fromEntries(Object.entries(raw.hourlyBands.edges).map(([k, v]) => [dayNum(k), v])),
    } : {}),
    productBack: raw.productBack,
    calculatedBack: raw.calculatedBack, // ★裁定113
    pointProducts: raw.pointProducts,
    customBackDefs: masters.customBackDefs,
    metrics: { champCnt: raw.champCnt, bottleCnt: raw.bottleCnt }, // 論点1: check_lines kind から集計
    deductions: dayDeductionCountsOf(effectiveDeductionsOf(masters.deductions, raw.ruleCastOverrides, raw.deductionOverrides), raw.dayDeductions, new Set(raw.daily.filter((d) => d.hours > 0).map((d) => d.bizDate)), raw.days), // ★0195: キャスト別の適用 → run 別 → 日ごとの引く日数（どれも無ければ従来と同じ配列） // ★0156（309-8）: cast 別の上書き（無ければ店の控除そのまま）
    penalty: masters.penalty,
    ...(masters.salesBackTable ? { salesBackTable: masters.salesBackTable } : {}), // ★便 GV-C C-10（R-5c）: OFF の店だけ []
    normConfig: masters.normConfig,
    norm: raw.norm,
    // ★裁定96-②③: components（plan 由来）は payOf が input.plan.components を読む。
    //   achievement の目標だけ PayInput へ明示で渡す（norm ペナルティの days/dohan とは別用途）。
    salesTarget: raw.norm.salesTarget ?? 0,
    fine: { absentN: raw.absentN, lateN: raw.lateN },
    arDeduct, // 売掛天引き（E9 で算出した確定額）
    advanceDeduct, // 前借り天引き（F2e-2・E9 同型）
    okuriDeduct, // 送り実費天引き（F2e-2・繰越なし）
    periodDays: raw.calcPeriod ? calcDaysOf(raw.calcPeriod) : periodDays, // ★計算期間の暦日数（源泉専用・出勤日数 raw.days とは別物）。★0154 D6: 計算期間があればその暦日数（欠損は従来）
    extrasTotal, // ★加算合計（gross に入る＝源泉対象）
    // ★0154 D2: 報酬型の入力（未指定キーは足さない＝従来と 1 バイト同値）
    ...(raw.shiftHoursByDate ? { shiftHoursByDay: Object.fromEntries(Object.entries(raw.shiftHoursByDate).map(([d, h]) => [dayNum(d), h])) } : {}),
    ...(raw.attendanceDays !== undefined ? { attendanceDays: raw.attendanceDays } : {}),
    ...(raw.calcPeriod ? { calcPeriodDays: calcDaysOf(raw.calcPeriod), runPeriodDays: periodDays } : {}), // ★起票255: 期の暦日数は別のキーで渡す（ここで periodDays を期の日数に戻すと、上の源泉の日数＝計算期間の暦日数を上書きしてしまう）
    employment: raw.employment, // ★裁定98: sanction 二層ガードの分岐キー
    avgDailyWage: raw.avgDailyWage, // ★裁定98-C: null=暫定式
    taxMode,
    adjustments: raw.adjustments ?? [], // ★裁定258／264: 行のまま渡す（率の分母 gross は payOf 内で確定）
    // ★0156（309-6）: 日払い済み（無ければキーを足さない＝従来と 1 バイト同値）
    ...(raw.dailyPaid && (raw.dailyPaid.gross > 0 || raw.dailyPaid.withheld > 0) ? { dailyPaidGross: raw.dailyPaid.gross, dailyWithheld: raw.dailyPaid.withheld, dailySettlementGross: raw.dailyPaid.settlementGross ?? 0, dailyAdvanceGross: raw.dailyPaid.advanceGross ?? 0 } : {}), // ★0172（裁定349）: 種別別
    ...(raw.dailyPaid && (raw.dailyPaid.advanceWithheld ?? 0) > 0 ? { advanceWithheld: raw.dailyPaid.advanceWithheld } : {}), // ★0291（裁定575-1）: 前払で源泉を引いた人だけ（無ければキーなし＝従来と 1 バイト同値）
    // ★裁定571（案 B-1）: 前半分の行がある人だけ＝後半分の日数 D2（計算期間のうち 16 日〜末日の暦日数・計算期間が無ければ期の 16 日〜末日）を足して渡す
    ...(raw.firstHalf && raw.firstHalf.gross > 0 ? { firstHalf: { ...raw.firstHalf, secondHalfDays: halfDaysOf(raw.calcPeriod ?? { start: "", end: "" }, periodDays).d2 } } : {}),
    ...(taxMode === "雇用" ? { taxClass: employeeTaxClassOf(raw.dependentsForm) } : {}), // ★0172（裁定349）: 雇用の甲／乙（委託はキーなし＝golden 不変）
    ...(raw.w432 ? { withholdingKind: withholdingKindOf(raw.w432.stored, defaultWithholdingKindOf({ subject: "cast", taxMode })), withholdingOverride: raw.w432.override, employeeDeductions: raw.w432.deductions } : {}), // ★裁定432
  };
}

// ★computeNet は削除した（裁定26・①実施）。extras は payOf の gross に内在化され源泉対象になったため、
//   「pay.net に extras を外側で足す」関数は二重加算の罠にしかならない。net は常に payOf の結果そのもの。
