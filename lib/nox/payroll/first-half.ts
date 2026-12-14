// ★裁定560（Agoora 2026-11-29・月 2 回払い）: 「前半分の支払い（1〜15 日）」の見込みの額を出す純関数（DB を知らない）。
//   式（READ.md 7 節の ウ＝決め 6）: 1〜15 日の日計の和 − 源泉の見込み − その月にもう出した日払い・前払（取消を除く）。上限＝その時点の下書きの差引（全部引いた後）。
//   ★裁定571（案 B-1・2026-12-02）: 額は「額面」＝1〜15 日の日計の和 − その月にもう出した額（源泉の見込みは引かない）。源泉 W1＝(額面 − 5,000×D1)×10.21% は
//     発行の時に関数 first_half_pay_issue_bulk が計算して行に書く（この関数の firstHalfW1EstOf は画面の見込みだけ・同じ式＝今の源泉の式を日数 D1・指定額なしで呼ぶ）。
//   ・日計＝今ある「日ごとの算定給与」（lib/nox/payroll/daily-pay.ts の DailyPayRow.total＝時給分＋バック−罰金・減額−日ごとの控除）を、営業日が 15 日までの行だけ足す。新しい式は作らない。
//   ・源泉の見込み＝その和に、今の源泉の式（lib/nox/pay.ts の withholdingOf／lib/nox/payroll/withholding-kind.ts の autoWithholdingOf・effectiveWithholdingOf）を、
//     月末の計算と同じ引数の形（区分・月の暦日数・指定額）で呼んだ結果。式そのものは 1 字も変えていない（呼ぶだけ）。
//   ・月で決まる支給（スライドの上がり・売上バック・手当・達成ボーナス・保証の足し）は入れない（月末まで決まらない＝後半の支払いに回る）。
//   ・月額の控除・貸付の返済・売掛・送りは引かない（月末に 1 回引く今の形のまま）。
//   ・報酬型（決め 16）：出勤回数払い（per_shift）＝時給分を「1〜15 日の出勤の回数 × 額」に置き換える（バック・罰金・日ごとの控除は日計のまま）／月給（fixed）＝額を出さない（店が入れる）。
//     実働保証（shift_guarantee）の人は日計の時給分（実働の時間）のまま＝保証で増える分は月末に付く。
//   確定・下書きの計算（core／assemble／pay）はこの関数を呼ばない。月 1 回の店では、この関数はどこからも呼ばれない。
import { withholdingOf, type TaxMode } from "../pay";
import { autoWithholdingOf, effectiveWithholdingOf, type WithholdingKind } from "./withholding-kind";
import { FIRST_HALF_LAST_DAY, type FirstHalfMode } from "./pay-split";

/** 日ごとの算定給与の 1 行（DailyPayRow から要る物だけ） */
export type FirstHalfDay = { bizDate: string; backs: number; fine: number; ded: number; total: number };
export type FirstHalfInput = {
  period: string; // 'YYYY-MM'
  /** その人の日ごとの算定給与（月の全部を渡してよい＝営業日が 1〜15 日の行だけ足す） */
  days: readonly FirstHalfDay[];
  /** 下書きの pay.payRule（報酬型が actual の人はキーなし＝null） */
  payRule?: { rule: string; perShiftAmount?: number; fixedAmount?: number; periodDays?: number } | null;
  /** ★相談役 12/2 13:33: 前半分の源泉の日数 D1（月給の人の上限＝月額 × D1 ÷ 期の暦日数）。省略＝月給の人は額を出さない（案 A の形） */
  d1?: number;
  /** ★相談役 12/2 13:33: 日給の保証（pay.guaranteeDay.perDay＝guarantee_min の unit 'day'）の人の 1 日の額。無い人は null */
  guaranteeDayPerDay?: number | null;
  /** 出勤した日付（出勤回数払いの回数の元＝collect の attendedDatesOf と同じ数え方・★門 17（484）・1〜15 日だけ数える） */
  attendedDates?: readonly string[];
  taxMode: TaxMode;
  /** 下書きの pay.withholdingKind（区分を渡していない人は null＝taxMode の式） */
  withholdingKind?: WithholdingKind | null;
  /** 下書きの pay.withholdingOverride（指定額・無ければ null） */
  withholdingOverride?: number | null;
  /** 源泉の日数＝月の暦日数（下書きの計算が源泉に渡している日数） */
  periodDays: number;
  /** 源泉の税率表を引く支払日（省略＝今日＝下書きの計算と同じ） */
  payDate?: string | null;
  /** その月にもう出した日払い・前払（取消を除く・下書きの dailyPaidGross） */
  alreadyPaid: number;
  /** その時点の下書きの差引（全部引いた後・その人） */
  draftNet: number;
};
export type FirstHalfEstimate = {
  mode: FirstHalfMode;
  /** ア＝1〜15 日の日計の和（月給の人は null） */
  sumDaily: number | null;
  alreadyPaid: number;
  /** ウ＝ア − 源泉の見込み − もう出した額（0 未満は 0・月給の人は null） */
  estimate: number | null;
  /** 上限＝その時点の下書きの差引（0 未満は 0） */
  cap: number;
  /** 画面の最初の額＝min(ウ, 上限)（月給の人は null） */
  suggested: number | null;
  /** 上限に合わせて小さくしたか */
  capped: boolean;
  shiftCount?: number; perShiftAmount?: number;
  /** ★相談役 12/2 13:33: 月給の人（月額・期の暦日数・D1）／日給の人（1 日の額・日給×日数） */
  fixedAmount?: number; fixedPeriodDays?: number; d1?: number; dayPerDay?: number; dayFloor?: number;
};

const int = (n: number): number => (Number.isFinite(n) ? Math.trunc(n) : 0);
/** 営業日が対象の月の 1〜15 日か */
export const inFirstHalf = (period: string, bizDate: string): boolean => bizDate.slice(0, 7) === period && Number(bizDate.slice(8, 10)) >= 1 && Number(bizDate.slice(8, 10)) <= FIRST_HALF_LAST_DAY;

/** 源泉の見込み＝今の式をそのまま呼ぶ（pay.ts の withholdingAuto／withholdingFull と同じ呼び方） */
export function firstHalfWithholdingOf(taxable: number, i: Pick<FirstHalfInput, "taxMode" | "withholdingKind" | "withholdingOverride" | "periodDays" | "payDate">): number {
  const base = Math.max(0, int(taxable));
  const kind = i.withholdingKind ?? null;
  const auto = kind ? autoWithholdingOf(kind, base, i.periodDays, i.payDate) : withholdingOf(base, i.periodDays, i.taxMode);
  return kind ? effectiveWithholdingOf(kind, auto, i.withholdingOverride) : auto;
}

export function firstHalfEstimateOf(input: FirstHalfInput): FirstHalfEstimate {
  const cap = Math.max(0, int(input.draftNet));
  const alreadyPaid = Math.max(0, int(input.alreadyPaid));
  const rule = input.payRule?.rule ?? "actual";
  // ★相談役 12/2 13:33（実績の上限の数え方）: 月給（期の定額）＝floor(月額 × D1 ÷ その期の暦日数)。D1 か月額が無い時は今まで（案 A）どおり額を出さない
  if (rule === "fixed") {
    const fixedAmount = Math.max(0, int(input.payRule?.fixedAmount ?? 0)), pd = Math.max(1, int(input.payRule?.periodDays ?? input.periodDays));
    if (input.d1 == null || fixedAmount <= 0) return { mode: "manual", sumDaily: null, alreadyPaid, estimate: null, cap, suggested: null, capped: false };
    const sumFixed = Math.floor((fixedAmount * Math.max(0, int(input.d1))) / pd);
    const estF = Math.max(0, sumFixed - alreadyPaid); const sugF = Math.min(estF, cap);
    return { mode: "fixed", sumDaily: sumFixed, alreadyPaid, estimate: estF, cap, suggested: sugF, capped: sugF < estF, fixedAmount, fixedPeriodDays: pd, d1: Math.max(0, int(input.d1)) };
  }
  const days = input.days.filter((d) => inFirstHalf(input.period, d.bizDate));
  let sumDaily: number; let extra: { shiftCount?: number; perShiftAmount?: number; dayPerDay?: number; dayFloor?: number } = {};
  if (rule === "per_shift") {
    const shiftCount = (input.attendedDates ?? []).filter((d) => inFirstHalf(input.period, d)).length;
    const perShiftAmount = Math.max(0, int(input.payRule?.perShiftAmount ?? 0));
    sumDaily = perShiftAmount * shiftCount + days.reduce((s, d) => s + int(d.backs) - int(d.fine) - int(d.ded), 0);
    extra = { shiftCount, perShiftAmount };
  } else {
    sumDaily = days.reduce((s, d) => s + int(d.total), 0);
    // ★相談役 12/2 13:33: 日給（日給の保証）の人＝max(1〜15 日の日計の和, 日給 × 1〜15 日の出勤の日数)＝月末の床（guarantee_min の unit 'day'＝日給 × 出勤日数）と同じ数え方を前半分に
    const perDay = Math.max(0, int(input.guaranteeDayPerDay ?? 0));
    if (perDay > 0) {
      const shiftCount = (input.attendedDates ?? []).filter((d) => inFirstHalf(input.period, d)).length;
      const dayFloor = perDay * shiftCount;
      extra = { shiftCount, dayPerDay: perDay, dayFloor };
      if (dayFloor > sumDaily) sumDaily = dayFloor;
    }
  }
  const estimate = Math.max(0, sumDaily - alreadyPaid); // ★裁定571: 額面（源泉の見込みは引かない）
  const suggested = Math.min(estimate, cap);
  return { mode: rule === "per_shift" ? "per_shift" : "daily", sumDaily, alreadyPaid, estimate, cap, suggested, capped: suggested < estimate, ...extra };
}

/** 行に残す「見込みの内訳」の写し（daily_pays.suggested_basis・発行の時点の値＝後で書き換えない）。cap は関数（first_half_pay_issue_bulk）が訳の要る・要らないの判定に読む */
export function firstHalfBasisOf(period: string, e: FirstHalfEstimate, periodDays: number, atIso: string): Record<string, unknown> {
  return {
    v: 2, // ★裁定571: 2＝案 B-1（withholding_est を外し d1 を足した） range: [`${period}-01`, `${period}-${String(FIRST_HALF_LAST_DAY).padStart(2, "0")}`], mode: e.mode,
    sum_daily: e.sumDaily, already_paid: e.alreadyPaid, estimate: e.estimate, cap: e.cap, d1: periodDays, // ★裁定571: d1＝画面が見込みに使った前半分の日数（行の calc_days は関数が計算し直す）
    ...(e.mode === "per_shift" ? { shift_count: e.shiftCount ?? 0, per_shift_amount: e.perShiftAmount ?? 0 } : {}),
    ...(e.mode === "fixed" ? { fixed_amount: e.fixedAmount ?? 0, fixed_period_days: e.fixedPeriodDays ?? 0 } : {}), // ★相談役 12/2 13:33
    ...(e.dayPerDay ? { day_per_day: e.dayPerDay, day_shift_count: e.shiftCount ?? 0, day_floor: e.dayFloor ?? 0 } : {}),
    at: atIso,
  };
}

/** ★裁定571（案 B-1）: 前半分の源泉の見込み W1＝今の源泉の式を、額面 P1・日数 D1・支払日（今日）で呼ぶ（指定額は使わない＝関数と同じ）。
 *  区分 manual（雇用）・none は 0。関数 first_half_pay_issue_bulk の withholding_calc(区分, P1, D1, 営業日) と同じ値になる（税率表が同じ時）。画面の見込みだけに使う */
export function firstHalfW1EstOf(gross: number, d1: number, i: { taxMode: TaxMode; withholdingKind?: WithholdingKind | null; payDate?: string | null }): number {
  return firstHalfWithholdingOf(gross, { taxMode: i.taxMode, withholdingKind: i.withholdingKind ?? null, withholdingOverride: null, periodDays: Math.max(0, d1), payDate: i.payDate ?? null });
}
