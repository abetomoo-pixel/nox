// 報酬シミュレーター core（F2f・純関数・DB を知らない＝verify で直接叩ける）。
// 仮パラメータ→CastRaw→buildPayInput→payOf の純経路を再利用（確定と同じ payOf を共有＝二重実装なし・
//   verify-nox-payroll と同じ叩き方）。collect/computePayrollDraft（DB 層）は通さない。
// 天引き3種（arDeduct/advanceDeduct/okuriDeduct）は呼び出し側が渡す:
//   cast モード＝自分の open 残（adv/okuri をパターン1 で client 読取・ar は receivables パターン2 で読めず注記誘導）。
//   店モード＝天引きなし（仮 cast に履歴なし）＝全 0。
// #12 雇用係数は payOf 内（withholdingOf の taxMode 分岐）と simAddedPay（追加出勤の限界額）で既に実装済み
//   （委託 1−0.1021／雇用 1.0）。社労士回答は pay.ts の当該1箇所差替で自動追従。

import { payOf, type PayResult, type CompPlan, type PlanOverride, type TaxMode, type ExtNomInput } from "../pay";
import { roundYen } from "../money";
import { buildPayInput, type CastRaw, type StoreMasters } from "./assemble";

export type SimInput = {
  periodDays: number; // ★計算期間の暦日数（源泉の 5,000円×日数）＝出勤日数 days とは別物・必須（裁定23）
  days: number; // 出勤日数
  hoursPerDay: number; // 1日あたり勤務時間
  sales: number; // 期間の総売上（円・per-day slide には days で均等割）
  // ★N3b（裁定288-7）: 翌月反映の店＝前月の売上合計・ポイント合計でその月の段を決める（'current'／未指定は日次のまま）
  slideApply?: "next" | "current";
  prevSales?: number;
  prevPts?: number;
  hon: number; // 本指名 回数
  jonai: number; // 場内指名 回数
  dohan: number; // 同伴 回数
  // mig0086: 率バックの母数（期間の指名料額・rate プランのときのみ payOf が読む。未指定=0）
  honShimeiAmt?: number;
  jonaiShimeiAmt?: number;
  productBack: { drink: number; champ: number; bottle: number }; // 商品バック（円・集計済み想定・product_rule のときだけ効く）
  // ★裁定113/123: plan 方式の母数（close が凍結する product_sales_base／数量Σ の sim 側入力）。未指定=0。
  //   plan_rate＝商品売上（按分後・円）Σ×rate／plan_fixed＝販売数（按分後・点）Σ×fixed。product_rule では読まない。
  productSales?: { drink: number; champ: number; bottle: number };
  productQty?: { drink: number; champ: number; bottle: number };
  pointProducts: number; // 本指名商品pt
  champCnt: number; // シャンパン本数（自由バック metrics 用）
  bottleCnt: number; // ボトル本数
  lateN: number; // 遅刻回数
  absentN: number; // 欠勤回数
  norm: { days: number; dohan: number }; // ノルマ目標
  // ★便 P173 T-2（起票110）: 達成ボーナスの目標（売上ノルマ・円）。0／未指定＝不適用（従来と同値）。段は plan.components の thresholds
  salesTarget?: number;
  plan: CompPlan; // 報酬プラン（cast=自分の割当・店=選択/編集）
  override?: PlanOverride;
  masters: StoreMasters; // 店共通マスタ（penalty/normConfig/deductions/customBackDefs）
  taxMode: TaxMode; // 委託/雇用
  arDeduct?: number; // 売掛天引き（既定 0・cast の ar は注記誘導ゆえ通常 0）
  advanceDeduct?: number; // 前借り天引き（cast の open 残・既定 0）
  okuriDeduct?: number; // 送り実費天引き（cast の open 残・既定 0）
  ext?: ExtNomInput; // ★束 E-3 版 2（U8）: 延長指名の回（未指定＝0＝今と同じ・確定と同じ payOf の式）
};

// 仮パラメータから CastRaw を組み、buildPayInput→payOf を回す（DB 非依存の純経路）。
//   daily は「D 個の均等シフト（各 hours=hoursPerDay・sales=総売上/D）」に合成する。
//   wageDetail は per-day sales で slide（売上/pt/保証の時給階段）を判定するため、均等割で per-day 平均を当てる。
export function simulate(inp: SimInput): PayResult {
  const days = Math.max(0, Math.floor(inp.days));
  const perDaySales = days > 0 ? inp.sales / days : 0;
  const daily = Array.from({ length: days }, (_, i) => ({
    // bizDate は buildPayInput の dayNum(slice(8,10)) 用の妥当な 'YYYY-MM-DD'（d は表示用ラベルのみ・計算不使用）。
    bizDate: `2000-01-${String((i % 28) + 1).padStart(2, "0")}`,
    hours: inp.hoursPerDay,
    sales: perDaySales,
  }));
  // ★裁定113/123: 商品販売バックの方式分を close の凍結形と同形で合成する（check_close との二鏡像＝教訓52 型・台帳 113 節）。
  //   plan_rate＝round(Σ売上×rate/100)（roundYen 1回・check_close の round(base×rate/100) と同丸め）
  //   plan_fixed＝Σ数量×fixed（整数×整数＝丸め不要）／product_rule＝0（従来と1バイト同値）。
  //   plan_rate/plan_fixed では商品3列（productBack）は close が 0 凍結する＝sim でも 0 に落とす。payOf は不変（凍結値Σ一本）。
  const pbMode = inp.plan.productBackMode ?? "product_rule";
  const sum3 = (v?: { drink: number; champ: number; bottle: number }) => (v ? (v.drink || 0) + (v.champ || 0) + (v.bottle || 0) : 0);
  const calculatedBack =
    pbMode === "plan_rate" ? roundYen(sum3(inp.productSales) * (inp.plan.productBackRate ?? 0) / 100)
    : pbMode === "plan_fixed" ? sum3(inp.productQty) * (inp.plan.productBackFixed ?? 0)
    : 0;
  const raw: CastRaw = {
    castId: "sim",
    castName: "シミュレーション",
    sales: inp.sales,
    hon: inp.hon,
    jonai: inp.jonai,
    dohan: inp.dohan,
    honShimeiAmt: inp.honShimeiAmt ?? 0,
    jonaiShimeiAmt: inp.jonaiShimeiAmt ?? 0,
    daily,
    productBack: pbMode === "product_rule" ? inp.productBack : { drink: 0, champ: 0, bottle: 0 },
    calculatedBack,
    pointProducts: inp.pointProducts,
    champCnt: inp.champCnt,
    bottleCnt: inp.bottleCnt,
    days,
    lateN: inp.lateN,
    absentN: inp.absentN,
    anomalyCount: 0,
    plan: inp.plan,
    override: inp.override,
    norm: { ...inp.norm, salesTarget: inp.salesTarget ?? 0 }, // ★便 P173 T-2: 達成ボーナスの目標（assemble→PayInput.salesTarget）
    ...(inp.slideApply === "next" ? { slideApply: "next" as const, prevMonthTotals: { "2000-01": { sales: inp.prevSales ?? 0, pts: inp.prevPts ?? 0 } } } : {}), // ★N3b
    taxProfileMode: inp.taxMode,
    // ★裁定98: sim は employment/平均賃金を持たない＝payOf の sim 経路（sanction は現行式同値・cap なし）。
    employment: null,
    avgDailyWage: null,
    ...(inp.ext ? { ext: inp.ext } : {}), // ★束 E-3 版 2（U8）: 入力がある時だけキーを持つ（無い＝今と 1 バイト同じ）
  };
  return payOf(
    // ★extrasTotal=0＝シミュレータは出勤ボーナスを扱わない（確定側の incentives は DB 由来で仮パラメータに無い）。
    buildPayInput(raw, inp.taxMode, inp.masters, inp.periodDays, 0, inp.arDeduct ?? 0, inp.advanceDeduct ?? 0, inp.okuriDeduct ?? 0),
  );
}
