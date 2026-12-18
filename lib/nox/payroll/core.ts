// 給与ドラフト計算のオーケストレーション（プレビュー／確定が同じ core を通る）。
// 窓解決 → 対象 cast 収集 → cast ごとに buildPayInput → payOf → net 恒等（B）→ PreviewRow[]。
// 確定前ガード（blockers）: cast_plan 未設定（no_plan）／cast_tax_profiles 未登録（no_tax）。
//   プレビューは既定 '委託' で試算しつつ blocker を警告返し。確定は blocker があれば route が 422（論点2）。

import { slideBasisForPeriodOf, slideScopeFreezeOf } from "./slide"; // ★裁定338（0168・便 P168）・★裁定343（0170・便 W5-2b）
import { punchRoundNoteExtraOf } from "./round-note"; // ★0213（相談役 11/25 の便 E2）
import { punchBreakNoteExtraOf } from "../punch/break-view"; // ★起票170（便 M の M2-8）: 休憩の注記（0 円）
import { normProposalOf, NORM_REASON_PREFIX, type NormProposal } from "./norm-proposal"; // ★便 X13-I I-5
import type { SupabaseClient } from "@supabase/supabase-js";
import { payOf, type PayResult, type TaxMode } from "../pay";
import { allocDue } from "../sales-alloc"; // #32 pooled の最大剰余法（sales 按分と同一の整数分配・純関数）
import { takeHomeFloor } from "../money"; // F2e-1 手取り0下限（social gate TODO）
import { arBudgetOf } from "./ar-deduct"; // ★売掛の束（PLAN_AR_1208 Q3＝B）
import { resolvePayrollWindow, periodDaysBetween } from "./window";
import { collectPeriod, loadPayrollAdjustments, loadDailyPays, loadDeductionOverrides, loadDeductionRuleCasts, loadDayDeductions } from "./collect"; // ★0156: 日払い済み・run 別控除上書き ★0195: キャスト別の適用・日ごとの on／off
import { mig0195On } from "../rules-0175/flag"; // ★0195
import { shortfallRowsOf, type ShortfallRow } from "./shortfall"; // ★裁定324-3／324-4（便 L-2-4）: 不就労控除の行（'shift' の店だけ・route が payroll_shortfall_sync へ渡す）
import { LATE_GRACE_MIN_DEFAULT } from "../punch-match";
import { guaranteeEndNoteOf, guaranteeStateOf } from "../cast/guarantee"; // ★便 L-3-1: 保証時給の終了の注記（当期内または 7 日以内）
import { bizDateOf } from "../biz-date";
import { effectiveAdjustmentsOf, frozenAdjustmentsOf, splitAdditionsOf, additionExtrasOf, type FrozenAdjustment, type AdjustmentRow } from "./adjust"; // 裁定264-10: 凍結形（show_detail=true の行だけ理由を持つ） ★0239（裁定511-8b）: 加算の行を分ける
import { buildPayInput, applyDeductionOverrides, type Extra, type DeductionOverride } from "./assemble";
import type { Advance, Transport } from "./collect"; // ★0239（裁定511-8a）: 前の月の分の行（origPeriod）
import { loadFirstHalfRows, type FirstHalfRowSum } from "./first-half-load"; // ★裁定571（案 B-1）: 前半分の行（月 2 回の店だけ）
import type { PriorMonthLine } from "./breakdown-lines"; // ★0239（裁定511-8a）

/** ★0239（裁定511-8a・#70）: 今期に引く送り・前借りのうち、記録の日の月（乗車日・貸付日）が今期より前の分＝明細の「送り（10月分）」等の行。
 *  種類（okuri→adv）・月・送りの方式ごとに合算。無ければ空（PreviewRow にも凍結形にもキーを足さない＝従来と 1 バイト同値）。 */
export function priorMonthLinesOf(
  period: string,
  okuri: { id: string; amount: number }[], transports: readonly Pick<Transport, "id" | "origPeriod" | "mode">[],
  adv: { id: string; amount: number }[], advances: readonly Pick<Advance, "id" | "origPeriod">[],
): PriorMonthLine[] {
  const acc = new Map<string, PriorMonthLine>();
  const add = (line: PriorMonthLine) => {
    const k = `${line.kind}|${line.period}|${line.mode ?? ""}`;
    const cur = acc.get(k); if (cur) cur.amount += line.amount; else acc.set(k, { ...line });
  };
  for (const d of okuri) {
    const t = transports.find((x) => x.id === d.id);
    if (t && t.origPeriod < period && d.amount > 0) add({ kind: "okuri", period: t.origPeriod, amount: d.amount, mode: t.mode === "flat" ? "flat" : "actual" });
  }
  for (const d of adv) {
    const a = advances.find((x) => x.id === d.id);
    if (a && a.origPeriod < period && d.amount > 0) add({ kind: "adv", period: a.origPeriod, amount: d.amount });
  }
  return [...acc.values()].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "okuri" ? -1 : 1) || a.period.localeCompare(b.period) || (a.mode ?? "").localeCompare(b.mode ?? ""));
}
/** ★裁定490（12 点の 2・0201l の後の結線）: 体入の期間が期に掛かるのに体入の時給が店にも本人にも無い＝プランの時給で計算（確定は止めない） */
export const TRIAL_WAGE_UNSET_DETAIL = "体入の時給が店にも本人にも入っていないため、プランの時給で計算しています（店舗設定の「体験入店の条件」かキャストの詳細で入れてください）";

// 天引きの消し込み計画（finalize に同梱＝receivable/advance/transport 遷移の指示）
export type ArDeducted = { receivable_id: string; amount: number };
export type ArCarried = { receivable_id: string };
// F2e-2 前借り（advances・繰越あり）／送り実費（transport・繰越なし＝carried は無い）
export type AdvDeducted = { advance_id: string; amount: number };
export type AdvCarried = { advance_id: string };
export type OkuriDeducted = { transport_id: string; amount: number };

export type PreviewRow = {
  /** ★便 X13-I I-5: ノルマ未達の減額の提案（無い行はキーなし＝凍結形・golden は従来どおり） */
  normProposal?: NormProposal & { applied?: number };
  castId: string;
  castName: string;
  net: number;
  pay: PayResult;
  extras: Extra[]; // #32 出勤インセンティブの attendance_bonus 行（無ければ空）
  anomalyCount: number;
  missingOutDates: string[]; // ★N3 AV-4: 退勤の記録が無い勤務（表示のみ）
  attendedDates?: string[]; // ★門 17（484）: 出勤した営業日（collect の attendedDatesOf＝勤怠の表の出勤日数・前半分の回数が読む・表示のみ）
  openBreakDates?: string[]; // ★0214: 閉じていない休憩のまま退勤がある日（ある cast だけ・表示のみ）
  noShiftDates?: string[]; // ★便 M-10: シフト無し出勤（時給なし・ある行だけ）
  beforeJoinedDates?: string[]; // ★起票255（決め ウ）: 入店日より前の出勤の日（ある行だけ）＝要対応の赤の 1 行と確定の止め
  calcPeriodStart?: string; calcPeriodEnd?: string; // ★0154 D6（294-8）: 計算期間（finalize が payslips.calc_period_* へ写す）
  taxMode: TaxMode;
  arDeducted: ArDeducted[]; // F2e-1: 今期天引きする receivable と額
  arCarried: ArCarried[]; // F2e-1: 今期引かず翌 period へ繰越する receivable
  arDeductTotal: number; // 今期売掛天引き合計
  arCarriedTotal: number; // 売掛繰越合計（残額）
  advDeducted: AdvDeducted[]; // F2e-2: 今期天引きする前借りと額
  advCarried: AdvCarried[]; // F2e-2: 今期引かず翌 period へ繰越する前借り
  advDeductTotal: number; // 今期前借り天引き合計
  advCarriedTotal: number; // 前借り繰越合計（残額）
  okuriDeducted: OkuriDeducted[]; // F2e-2: 今期天引きする送り実費と額（繰越なし＝carried 無し）
  okuriDeductTotal: number; // 今期送り実費天引き合計
  /** ★0239（裁定511-8a）: 今期に引く送り・前借りのうち前の月の分（ある行だけ・明細の「送り（10月分）」等）。finalize は breakdown.prior_months に凍結 */
  priorMonths?: PriorMonthLine[];
  // ★裁定264-10: 凍結する調整行（show_detail=true のみ・入力順）と、false 行の合算額（理由は持たない）
  adjustmentsShown: FrozenAdjustment[];
  adjustmentsHiddenTotal: number;
  // ★0156（裁定309-6／309-8・便 V-2）: 日払い済み（gross 合計・源泉既徴収・件数）と適用した控除上書き（breakdown_json に凍結）
  dailyPaidGross: number;
  dailyWithheld: number;
  dailyN: number;
  dailySettlementGross: number; // ★0172（裁定349・便 P172）: 日次精算（課税ベースから除外）の合計
  dailyAdvanceGross: number;    // ★0172（裁定349）: 前払（支給後控除のみ）の合計
  deductionOverridesApplied: DeductionOverride[];
};
export type Blocker = { castId: string; castName: string; reason: "no_plan" | "no_tax" | "no_employment" };
// ★裁定98: 確定は止めないが人が見るべき事象（blocker と別枠・warnEmptyPool は IncentiveSummary 側に温存）
export type PayrollWarning = {
  castId: string;
  castName: string;
  kind: "sanction_capped" | "sanction_contractor" | "avg_wage_provisional" | "daily_withholding_exceeds" | "guarantee_ending" | "trial_wage_unset"; // ★裁定490（12 点の 2）: 体入の時給が未設定 // ★0156: 日払いの既徴収源泉が当期源泉を超えた（源泉は 0 で止める・起票）
  detail: string;
};
// 可視化: incentive ごとの総配分額・受給者数（受給者0の pooled は警告・ブロックしない）
export type IncentiveSummary = {
  id: string;
  bizDate: string;
  amountMode: "per_head" | "pooled";
  amount: number;
  recipientCount: number;
  distributedTotal: number;
  warnEmptyPool: boolean;
};
export type PayrollDraft = { rows: PreviewRow[]; blockers: Blocker[]; warnings: PayrollWarning[]; incentives: IncentiveSummary[]; period: string; storeId: string;
  /** ★裁定324（便 L-2-4）: 店の勤務時間の計算基準（'shift' のときだけ shortfall を持つ・'punch'＝undefined） */
  payTimeBasis?: "shift"; shortfall?: { castId: string; rows: ShortfallRow[] }[] };

// ★裁定98: sanction 系の blocker/warning 導出（純関数）。export＝verify が DB 非依存で判別的に係留するため
//   （allocateCategory と同じ建付け）。core 本体はこの2関数を経由する＝検証対象と実挙動が一致する。
export function employmentBlockerOf(
  c: { castId: string; castName: string; employment: "委託" | "雇用" | null },
  hasSanction: boolean,
): Blocker | null {
  // 店に active な sanction 控除があるとき、employment 未設定は二層のどちらを通すか決められない＝blocker。
  return hasSanction && c.employment == null
    ? { castId: c.castId, castName: c.castName, reason: "no_employment" }
    : null;
}

export function sanctionWarningsOf(
  c: { castId: string; castName: string; employment: "委託" | "雇用" | null },
  sanction: PayResult["sanction"],
): PayrollWarning[] {
  const out: PayrollWarning[] = [];
  if (!sanction || sanction.original <= 0) return out;
  if (c.employment === "雇用" && sanction.applied < sanction.original) {
    out.push({ castId: c.castId, castName: c.castName, kind: "sanction_capped",
      detail: `制裁控除 ${sanction.original}円 → ${sanction.applied}円（労基法91条: 1 回は平均賃金の 1 日分の半額まで ${sanction.capEach}円・総額≤賃金総額の1/10 ${sanction.capTotal}円）` });
  }
  if (c.employment === "委託") {
    out.push({ castId: c.castId, castName: c.castName, kind: "sanction_contractor",
      detail: `委託への制裁控除 ${sanction.applied}円（法定上限なし＝契約の根拠を確認した記録が適用条件）` });
  }
  if (c.employment === "雇用" && sanction.provisional) {
    out.push({ castId: c.castId, castName: c.castName, kind: "avg_wage_provisional",
      detail: `平均賃金が暫定式（確定済み給与 0 期）＝当期 gross から概算 ${sanction.avgDailyWage}円/日で上限を計算` });
  }
  return out;
}

// カテゴリ共通の budget 引き当て（古い順に rem まで partial・各 item は deducted か carried の一方に1回＝重複なし）。
//   carryable=false（transport＝繰越なし）は rem 切れの残を carried にせず据置＝再回収しない（L4 裁定・台帳 #33）。
//   返り値 remAfter を次カテゴリへ渡すことで単一 budget を送り→前借り→売掛の順に消費する（L4 順序）。
//   export＝verify が floor cap（L2）と順序（L4）を DB 非依存で判別的に係留するため（takeHomeFloor()=0 でも判別可）。
export function allocateCategory(
  items: { id: string; remaining: number }[],
  rem: number,
  carryable: boolean,
): { deducted: { id: string; amount: number }[]; carried: { id: string }[]; deduct: number; carriedTotal: number; remAfter: number } {
  const deducted: { id: string; amount: number }[] = [];
  const carried: { id: string }[] = [];
  let deduct = 0;
  for (const it of items) {
    if (rem <= 0) { if (carryable) carried.push({ id: it.id }); continue; }
    const take = Math.min(it.remaining, rem); // 残額 budget まで（最後の1件は残 budget だけ partial）
    deducted.push({ id: it.id, amount: take });
    deduct += take;
    rem -= take;
  }
  const total = items.reduce((s, it) => s + it.remaining, 0);
  return { deducted, carried, deduct, carriedTotal: total - deduct, remAfter: rem };
}

export async function computePayrollDraft(
  admin: SupabaseClient,
  managerClient: SupabaseClient,
  storeId: string,
  period: string,
  opts: { previewDefaults: boolean },
): Promise<PayrollDraft> {
  const win = await resolvePayrollWindow(admin, storeId, period);
  // ★源泉の「計算期間の日数」＝window の両端を含む暦日数（裁定23）。
  //   period_bounds が月初/月末を返すため 28〜31。写像は periodDaysBetween（裁定98 で関数化・過去期と共通）。
  const periodDays = periodDaysBetween(win.periodStart, win.periodEnd);
  if (!Number.isFinite(periodDays) || periodDays <= 0) {
    throw new Error(`periodDays 解決不能（period ${period} / ${win.periodStart}〜${win.periodEnd}）`);
  }
  const { casts, masters, incentives, recipientsByDate, receivablesByCast, advancesByCast, transportByCast } = await collectPeriod(admin, managerClient, storeId, win);
  // ★裁定258／264: run 別調整控除を cast に載せる（buildPayInput が両段の payOf へ素通し）。対象 cast（sales ∪ punch）に無い cast の行は計算に乗らない。
  const adjByCast = await loadPayrollAdjustments(admin, storeId, period);
  // ★0239（裁定511-8b・#245）: 加算（mode 'add'）の行は控除に載せない＝c.adjustments は控除だけ・加算は addByCast から extras（総支給・源泉の対象）へ
  const addByCast = new Map<string, AdjustmentRow[]>();
  for (const c of casts) {
    const sp = splitAdditionsOf(adjByCast.get(c.castId) ?? []);
    c.adjustments = sp.deductions;
    if (sp.additions.length) addByCast.set(c.castId, sp.additions);
  }
  // ★0156（裁定309-6／309-8・便 V-2）: 日払い済み（期間内 daily_pays の cast 別合計）と run 別控除上書きを cast に載せる（buildPayInput が両段の payOf へ素通し）。
  //   無い cast はキーを持たない＝従来と 1 バイト同値。
  const [dailyByCast, ovByCast] = await Promise.all([loadDailyPays(admin, storeId, win), loadDeductionOverrides(admin, storeId, period)]);
  // ★0195（裁定447 差し替え版＋④）: キャスト別の適用（deduction_rule_casts）と日ごとの on／off（cast_day_deductions）＝フラグ true のときだけ読む・無い cast はキーを持たない＝従来と 1 バイト同値
  const [rcByCast, ddByCast] = mig0195On() ? await Promise.all([loadDeductionRuleCasts(admin, storeId), loadDayDeductions(admin, storeId, win)]) : [new Map<string, never[]>(), new Map<string, never[]>()];
  // ★裁定571（案 B-1）: 月 2 回払いの店だけ、前半分の行（額面・源泉・D1）を読む。前半分の額面は前払（advanceGross）の和に入っているので、そこから外して firstHalf に分ける（dailyPaid.gross と withheld はそのまま＝差引から額面を引き、凍結の dailyWithheld に W1 が入る）。
  //   月 1 回の店（鍵なし）は読まない＝空＝従来と 1 バイト同値
  const fhByCast = masters.paySplit === "twice" ? await loadFirstHalfRows(admin, storeId, period) : new Map<string, FirstHalfRowSum>();
  for (const c of casts) {
    const dp = dailyByCast.get(c.castId); if (dp) c.dailyPaid = dp;
    const fh = fhByCast.get(c.castId);
    if (fh && fh.gross > 0 && c.dailyPaid) {
      // ★0291（裁定575-1・束 F Q2）: 1〜15 日の前払（h1Advance*）は前半分の累計に入る＝firstHalf に寄せ、16 日〜の前払の源泉だけを月末の精算（advanceWithheld）に残す。1〜15 日の前払が無い人は今の文と同じ値
      const h1g = c.dailyPaid.h1AdvanceGross ?? 0, h1w = c.dailyPaid.h1AdvanceWithheld ?? 0;
      c.firstHalf = h1g > 0 ? { ...fh, advanceGross: h1g, advanceWithheld: h1w } : fh;
      c.dailyPaid = { ...c.dailyPaid, advanceGross: Math.max(0, (c.dailyPaid.advanceGross ?? 0) - fh.gross - h1g), ...(c.dailyPaid.advanceWithheld != null ? { advanceWithheld: Math.max(0, c.dailyPaid.advanceWithheld - h1w) } : {}) };
    }
    const ov = ovByCast.get(c.castId); if (ov && ov.length) c.deductionOverrides = ov;
    const rc = rcByCast.get(c.castId); if (rc && rc.length) c.ruleCastOverrides = rc;
    const dd = ddByCast.get(c.castId); if (dd && dd.length) c.dayDeductions = dd;
  }

  // #32: cast の出勤インセンティブ extras を算出（受給者=final∈{ok,late}・確認1／pooled は最大剰余法・端数+1=cast_id 最小）。
  const incentiveExtrasFor = (castId: string): Extra[] => {
    const out: Extra[] = [];
    for (const inc of incentives) {
      // E8-4（mig0095）: 対象指定あり＝受給者は「出勤受給者 ∩ 対象」（出勤していない対象者は受給しない＝
      //   現行の受給原則を維持）。targetCastIds=null は現行経路と完全同値（交差を作らない＝golden 構造保証）。
      const attended = recipientsByDate.get(inc.bizDate) ?? [];
      const recips = inc.targetCastIds === null
        ? attended
        : attended.filter((cid) => inc.targetCastIds!.includes(cid)); // 交差後も cast_id 昇順（attended が昇順ソート済み）
      if (!recips.includes(castId)) continue; // 受給者のみ（シフト無し raw は recipientsByDate に不在）
      let amt: number;
      if (inc.amountMode === "per_head") {
        amt = inc.amount; // 定額（確定と一致）
      } else {
        // pooled: allocDue（weight=1・position=交差後 cast_id 昇順の索引＝端数 +1 は cast_id 最小へ）
        const parts = allocDue(inc.amount, recips.map((cid, i) => ({ castId: cid, weight: 1, position: i })));
        amt = parts.find((p) => p.castId === castId)?.part ?? 0;
      }
      out.push({ kind: "attendance_bonus", amount: amt, label: `出勤ボーナス ${inc.bizDate}`, source: inc.id });
    }
    return out;
  };

  const rows: PreviewRow[] = [];
  const blockers: Blocker[] = [];
  const warnings: PayrollWarning[] = [];
  const shortfall: { castId: string; rows: ShortfallRow[] }[] = []; // ★324-3（便 L-2-4）
  const bizToday = bizDateOf(new Date().toISOString(), win.cutoffHm); // ★便 L-3-1: 保証時給の残り日数の基準（店の営業日）
  // ★裁定98: 店に active な sanction 控除があるとき、employment 未設定の cast は二層のどちらを
  //   通すか決められない＝blocker（sanction が無ければ従来どおり・blocker なし）。
  const hasSanction = masters.deductions.some((d) => d.kind === "sanction");
  for (const c of casts) {
    if (!c.plan) {
      blockers.push({ castId: c.castId, castName: c.castName, reason: "no_plan" });
      continue; // プラン未設定は計算不能＝プレビューでも行を作らない
    }
    const eb = employmentBlockerOf(c, hasSanction);
    if (eb) {
      blockers.push(eb);
      continue; // 雇用/委託が決まらないと sanction の上限計算が定まらない＝行を作らない
    }
    let taxMode = c.taxProfileMode;
    if (!taxMode) {
      blockers.push({ castId: c.castId, castName: c.castName, reason: "no_tax" });
      if (!opts.previewDefaults) continue; // 確定は税区分必須（gate）＝行を作らない
      taxMode = "委託"; // プレビューのみ既定で試算表示（論点2）
    }
    const extras = [...incentiveExtrasFor(c.castId), ...(c.punchRoundNote ? [punchRoundNoteExtraOf(c.punchRoundNote)] : []), ...(c.punchBreakNote ? [punchBreakNoteExtraOf(c.punchBreakNote)] : []), ...additionExtrasOf(addByCast.get(c.castId) ?? [])]; /* ★起票170: 休憩の注記（0 円） */ /* ★0239（裁定511-8b）: 加算＝extras（総支給に入る・源泉の対象・明細の支給の 1 行・無ければ足さない） */ // #32 attendance_bonus（無ければ空）★0213（E2）: 丸めの注記（0 円）

    // F2e-2 三カテゴリ天引き（二段 payOf・L4 順序＝送り→前借り→売掛・共通 budget を順に消費）:
    //  1) 全0 で pay0 → available = pay0.net + Σextras（インセンティブ込みの手取り）
    //  2) budget rem0 = max(0, available − takeHomeFloor())。allocateCategory を送り→前借り→売掛の順に呼び、
    //     remAfter を次へ渡す＝高優先カテゴリが先に budget を消費・売掛は残りだけ（transport は繰越なし）。
    //  3) 確定額（ar/adv/okuri）で再 payOf → net = available − (okuri+adv+ar) ≥ floor（L2）。
    //  ★裁定258／264: 調整控除（c.adjustments＝loadPayrollAdjustments）は buildPayInput が両段の PayInput に同じ行を載せる＝
    //    pay0 の時点で引かれ available が減る（配分順序は現状維持・ar/adv/okuri は残り budget で回る）。
    const extrasTotal = extras.reduce((s, e) => s + e.amount, 0);
    const pay0 = payOf(buildPayInput(c, taxMode, masters, periodDays, extrasTotal, 0, 0, 0));
    // ★extras は gross に入った（＝源泉後の pay0.net に既に反映）。外側での再加算は二重計上になるため撤去。
    const available = pay0.net;
    const rem0 = Math.max(0, available - takeHomeFloor());

    const trs = transportByCast.get(c.castId) ?? [];
    const advs = advancesByCast.get(c.castId) ?? [];
    const recvs = receivablesByCast.get(c.castId) ?? [];
    const okuriPlan = allocateCategory(trs, rem0, false); // 送り（繰越なし）を最優先で消費
    const advPlan = allocateCategory(advs, okuriPlan.remAfter, true); // 次に前借り（繰越あり）
    const arPlan = allocateCategory(recvs, arBudgetOf({ remAfterAdv: advPlan.remAfter, net0: pay0.net, employment: c.employment ?? null, capQuarter: masters.arDeductCapQuarter === true }), true); // 最後に売掛（繰越あり）・★売掛の束（Q3＝B）: 上限が ON の店の雇用は源泉の後の額の 1/4 まで（残りは翌月へ）

    const okuriDeducted: OkuriDeducted[] = okuriPlan.deducted.map((x) => ({ transport_id: x.id, amount: x.amount }));
    const priorMonths = priorMonthLinesOf(period, okuriPlan.deducted, trs, advPlan.deducted, advs); // ★0239（裁定511-8a）: 前の月の分（無ければ空）
    const advDeducted: AdvDeducted[] = advPlan.deducted.map((x) => ({ advance_id: x.id, amount: x.amount }));
    const advCarried: AdvCarried[] = advPlan.carried.map((x) => ({ advance_id: x.id }));
    const arDeducted: ArDeducted[] = arPlan.deducted.map((x) => ({ receivable_id: x.id, amount: x.amount }));
    const arCarried: ArCarried[] = arPlan.carried.map((x) => ({ receivable_id: x.id }));

    const pay = payOf(buildPayInput(c, taxMode, masters, periodDays, extrasTotal, arPlan.deduct, advPlan.deduct, okuriPlan.deduct));
    // ★裁定338＋追補1（0168・便 P168）: monthly／half の判定材料を凍結形へ（apply＝期間・provisional＝期首〜今日の暫定・pay.ts は 'next' 形のまま＝ここで写す）
    if (c.slidePeriod && pay.slideBasis) (pay as { slideBasis?: unknown }).slideBasis = slideBasisForPeriodOf(pay.slideBasis, c.slidePeriod, !!c.slideProvisional, c.slideApply === "next") /* ★便 P174 T-4（裁定395）: キャストのプラン→店設定で解決済み（collect） */;
    // ★裁定343（0170・便 W5-2b）: 判定基準（件数）と対象（ランク）を凍結形に足す。daily＋件数は months が営業日ごと（apply 'daily'）・対象外は months 空で scope.excluded＝明細に「対象外」
    if (c.slideBasis || c.slideScope) {
      const cur = (pay as { slideBasis?: { apply: string; provisional: boolean; months: { month: string; prevMonth: string; sales: number; pts: number; salesWage: number; ptsWage: number }[] } }).slideBasis;
      (pay as { slideBasis?: unknown }).slideBasis = slideScopeFreezeOf(cur ? { apply: c.slidePeriod ?? (c.slideBasis ? "daily" : cur.apply), provisional: cur.provisional ?? !!c.slideProvisional, months: cur.months } : null, c.slideScope, c.slideBasis ?? c.slideScope?.basis ?? "sales");
    }
    // ★裁定347 追補2（便 N1014 A-4）: 達成ボーナスの目標の出所（個別／プラン既定）を凍結形へ。プラン既定から継承したときだけ足す（既存 21 プランは既定 null＝従来の breakdown と 1 バイト同値）
    if (c.norm.salesTargetSource === "plan" && (c.norm.salesTarget ?? 0) > 0) (pay as { normTarget?: unknown }).normTarget = { sales: c.norm.salesTarget, source: "plan" };
    if (masters.salesBasis === "subtotal") (pay as { salesBasis?: unknown }).salesBasis = "subtotal"; // ★2026-11-19（相談役 ②）: 小計の店だけ凍結形に売上の基準（請求額の店はキーを足さない＝1 バイトも変えない）
    const net = pay.net; // = available − (okuri+adv+ar)（pay.net が3天引き込み・extras は gross 側で計上済み）
    // net 恒等（B・必須ステップ）: 凍結する net は必ず payOf の結果そのものを通す（クライアント値を使わない）。
    if (net !== pay.net) {
      throw new Error(`net 恒等崩れ（cast ${c.castId}）`);
    }
    // ★裁定98: sanction 由来の警告（確定は止めない・blocker と別枠・導出は純関数）
    warnings.push(...sanctionWarningsOf(c, pay.sanction));
    // ★0156（裁定309-6）: 日払い時の源泉既徴収が当期源泉を超えた＝源泉 0 で止め、超過は warn（起票＝返金／翌期調整は裁定待ち）
    if ((pay.dailyWithholdingShort ?? 0) > 0) {
      warnings.push({ castId: c.castId, castName: c.castName, kind: "daily_withholding_exceeds",
        detail: `日払いで徴収済みの源泉 ${c.dailyPaid?.withheld ?? 0}円が当期の源泉を ${pay.dailyWithholdingShort}円 超えています（当期の源泉は 0 にしています・超過分の扱いは税理士にご確認ください）` });
    }
    const ovApplied = applyDeductionOverrides(masters.deductions, c.deductionOverrides).applied; // ★0156（309-8）: 凍結用（実際の適用は buildPayInput 内）
    // ★裁定264-10: 凍結形＝show_detail=true の行だけ理由付きで・false は合算額のみ（率の分母は pay.gross＝payOf と同一）
    const frozenAdj = frozenAdjustmentsOf(effectiveAdjustmentsOf(c.adjustments ?? [], taxMode), pay.gross); // ★裁定431 ①: 明細の源泉前／後も計算と同じ
    // ★便 L-3-1（仮決め）: 保証時給の終了が当期内または今日から 7 日以内 → warning（確定は止めない・新規 fetch 0＝collect の guarantees）
    if (c.guarantees?.length) {
      const gst = guaranteeStateOf(c.guarantees.map((g) => ({ valid_from: g.validFrom, valid_to: g.validTo, overrides_json: { guarantee: true, base: g.base } })), bizToday);
      const note = guaranteeEndNoteOf(gst, c.plan?.base ?? null, { periodEnd: win.periodEnd });
      if (note) warnings.push({ castId: c.castId, castName: c.castName, kind: "guarantee_ending", detail: note });
    }
    if (c.trialWageUnset) warnings.push({ castId: c.castId, castName: c.castName, kind: "trial_wage_unset", detail: TRIAL_WAGE_UNSET_DETAIL }); // ★裁定490（12 点の 2）
    // ★324-3／324-4（便 L-2-4）: 'shift' の店＝営業日ごとの不足分（遅刻＝猶予あり・早上がり＝猶予なし）×その日の時給（pay.wdays の hourly＝保証時給込み）
    if (masters.payTimeBasis === "shift" && c.shortfallDays?.length) {
      const hourlyByDate: Record<string, number> = {};
      const edgeRatesByDate: Record<string, [number, number]> = {}; // ★時間帯の時給（帯のある日だけ・無ければ空＝従来と同じ式）
      for (const w of pay.wdays) hourlyByDate[`${period}-${String(w.d).padStart(2, "0")}`] = w.hourly;
      for (const w of pay.wdays) if (w.edgeRates) edgeRatesByDate[`${period}-${String(w.d).padStart(2, "0")}`] = w.edgeRates;
      const sfRows = shortfallRowsOf({ days: c.shortfallDays, hourlyByDate, lateGraceMin: masters.lateGraceMin ?? LATE_GRACE_MIN_DEFAULT, employment: c.employment ?? null, ...(Object.keys(edgeRatesByDate).length ? { edgeRatesByDate } : {}) });
      shortfall.push({ castId: c.castId, rows: sfRows });
    }
    // ★便 X13-I I-5（裁定410 追補）: ノルマ未達の減額の提案（検知が有効・採用軸・未達だけ）。委託＝提案額／雇用＝91 条キャップ（平均賃金なし＝算定不能・就業規則の定めなし＝出さない）。既に適用済み（理由が「ノルマ未達（」の調整行）なら applied
    const np4 = masters.normPenalty4 && c.normTargets4 ? normProposalOf({
      cfg: masters.normPenalty4.cfg, axes: masters.normPenalty4.axes, targets: c.normTargets4,
      actual: { days: c.days, dohan: c.dohan, shimei: masters.normPenalty4.shimeiScope === "hon_jonai" ? c.hon + c.jonai : c.hon, sales: c.sales },
      employment: c.employment ?? null,
      // ★241（相談役 11/27 20:30 の ■2・裁定512-12 のまま＝関数は変えない）: 上限の材料は「今の提案の式」と「登録の関数の式」（collect.loadSanctionCapBasis＝payroll_adjustment_add の sanction の枝・0206:203-224）の、上限が小さくなるほう。
      //   平均賃金＝小さいほう（どちらかが出せないときは出せない＝提案は「算定不能」）・当期の賃金総額＝小さいほう・既に入れた懲戒の減給＝大きいほう（残りが少なくなるほう）。
      //   ＝提案は関数の上限を超えない（月の確定が 'sanction cap' で止まらない）・今の提案より多い減額を出すことも無い。材料が無い呼び方（検査・シミュ）は前のまま。
      ...(c.sanctionCapBasis
        ? { avgDailyWage: c.avgDailyWage === null || c.sanctionCapBasis.avg === null ? null : Math.min(c.avgDailyWage, c.sanctionCapBasis.avg),
            gross: Math.min(pay.gross, c.sanctionCapBasis.gross ?? 0),
            sanctionSoFar: Math.max(pay.sanction?.applied ?? 0, c.sanctionCapBasis.soFar) }
        : { avgDailyWage: c.avgDailyWage, gross: pay.gross, sanctionSoFar: pay.sanction?.applied ?? 0 }),
      hasWorkRule: masters.normPenalty4.hasWorkRule,
    }) : null;
    const npApplied = (c.adjustments ?? []).filter((a) => a.reason.startsWith(NORM_REASON_PREFIX)).reduce((s, a) => s + (a.amount ?? 0), 0);
    rows.push({
      ...(np4 ? { normProposal: { ...np4, ...(npApplied > 0 ? { applied: npApplied } : {}) } } : {}),
      castId: c.castId, castName: c.castName, net, pay, extras, anomalyCount: c.anomalyCount, missingOutDates: c.missingOutDates ?? [], ...(c.attendedDates ? { attendedDates: c.attendedDates } : {}) /* ★門 17（484） */, ...(c.openBreakDates?.length ? { openBreakDates: c.openBreakDates } : {}) /* ★0214 */, taxMode,
      ...(c.noShiftDates?.length ? { noShiftDates: c.noShiftDates } : {}), // ★便 M-10
      ...(c.beforeJoinedDates?.length ? { beforeJoinedDates: c.beforeJoinedDates } : {}), // ★起票255（決め ウ）
      ...(c.calcPeriod ? { calcPeriodStart: c.calcPeriod.start, calcPeriodEnd: c.calcPeriod.end } : {}), // ★0154 D6
      arDeducted, arCarried, arDeductTotal: arPlan.deduct, arCarriedTotal: arPlan.carriedTotal,
      advDeducted, advCarried, advDeductTotal: advPlan.deduct, advCarriedTotal: advPlan.carriedTotal,
      okuriDeducted, okuriDeductTotal: okuriPlan.deduct,
      ...(priorMonths.length ? { priorMonths } : {}), // ★0239（裁定511-8a）: ある行だけ（無ければキーなし＝従来と同値）
      adjustmentsShown: frozenAdj.shown, adjustmentsHiddenTotal: frozenAdj.hiddenTotal,
      dailyPaidGross: c.dailyPaid?.gross ?? 0, dailyWithheld: c.dailyPaid?.withheld ?? 0, dailyN: c.dailyPaid?.n ?? 0, deductionOverridesApplied: ovApplied, // ★0156
      dailySettlementGross: c.dailyPaid?.settlementGross ?? 0, dailyAdvanceGross: c.dailyPaid?.advanceGross ?? 0, // ★0172（裁定349）
    });
  }

  // 可視化サマリ: 総配分額＝per_head:amount×N／pooled:N>0?amount:0（受給者0の pooled は警告）
  const incentiveSummary: IncentiveSummary[] = incentives.map((inc) => {
    const n = (recipientsByDate.get(inc.bizDate) ?? []).length;
    const distributedTotal = inc.amountMode === "per_head" ? inc.amount * n : n > 0 ? inc.amount : 0;
    return {
      id: inc.id, bizDate: inc.bizDate, amountMode: inc.amountMode, amount: inc.amount,
      recipientCount: n, distributedTotal, warnEmptyPool: inc.amountMode === "pooled" && n === 0,
    };
  });
  return { rows, blockers, warnings, incentives: incentiveSummary, period, storeId, ...(masters.payTimeBasis === "shift" ? { payTimeBasis: "shift" as const, shortfall } : {}) }; // ★324（便 L-2-4）: 'punch' はキーなし
}
