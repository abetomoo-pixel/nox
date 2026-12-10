// ★束 F2（相談役 12/10 17:50 の決め 1）: 前払の源泉の見込み＝関数 daily_pay_issue（0291:1311-1331）と同じ窓・日数・前の累計の拾い方。
//   画面（components/nox/daily-pay-form.tsx）はこの関数だけを呼ぶ。式（累計に月の式）は advanceWithholdingStepOf（withholding-kind.ts:143）のまま。
//   (a) 前の前払は控除する期（settle_period・無ければ営業日の月）で拾う（0291:1326）
//   (b) 繰り下げた前払（控除する期 ≠ 営業日の月）は日数 1・半月で区切らない（0291:1317）
//   (c) 退店日があれば、渡す日と退店日の早い方までの日数（0291:1322）
//   控除する期は payroll_carry_period_of（0239:42-64）と同じ＝営業日の月が確定済み・支払済みなら、確定していない最初の月へ。
//   DB を知らない純関数（verify:nox-advance-estimate が見張る）。
import { advanceWithholdingStepOf, type WithholdingKind } from "@/lib/nox/payroll/withholding-kind";

export type AdvanceEstimateRow = { biz_date: string; gross: number; withholding: number; kind: string; purpose?: string | null; settle_period?: string | null; cancelled_at?: string | null };
export type PayrollRunStatusRow = { period: string; status: string | null };

const dayNum = (ymd: string): number => Math.round(Date.parse(`${ymd}T00:00:00Z`) / 86_400_000);
const ymdOf = (n: number): string => new Date(n * 86_400_000).toISOString().slice(0, 10);
const nextPeriodOf = (p: string): string => { const y = Number(p.slice(0, 4)), m = Number(p.slice(5, 7)); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`; };
const lastDayOf = (p: string): string => ymdOf(dayNum(`${nextPeriodOf(p)}-01`) - 1);

/** 控除する期（payroll_carry_period_of と同じ）＝営業日の月の給与が finalized／paid なら次の月へ進み、そうでない最初の月（繰り下げが無ければ営業日の月） */
export function advanceSettlePeriodOf(bizMonth: string, runs: readonly PayrollRunStatusRow[]): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bizMonth)) return bizMonth;
  const closed = new Set(runs.filter((r) => r.status === "finalized" || r.status === "paid").map((r) => r.period));
  let p = bizMonth;
  for (let i = 0; closed.has(p); i++) { if (i >= 120) return bizMonth; p = nextPeriodOf(p); }
  return p;
}

/** 関数が advance_withholding_step に渡す引数（窓・日数・前の累計）を組み立てる */
export function advanceEstimateArgsOf(a: { date: string; settle: string; paySplit: "once" | "twice"; joinedOn?: string | null; leftOn?: string | null; rows: readonly AdvanceEstimateRow[] }) {
  const ps = `${a.settle}-01`, psN = dayNum(ps), dN = dayNum(a.date);
  let half: 0 | 1 | 2, ws: string, days: number | null = null;
  if (a.settle !== a.date.slice(0, 7)) { half = 0; ws = ps; days = 1; }            // (b) 繰り下げ＝日数 1
  else if (a.paySplit === "twice" && dN <= psN + 14) { half = 1; ws = ps; }
  else if (a.paySplit === "twice") { half = 2; ws = ymdOf(psN + 15); }
  else { half = 0; ws = ps; }
  const wsN = dayNum(ws);
  const joinN = a.joinedOn ? dayNum(a.joinedOn) : null;
  if (days == null) days = Math.max(1, Math.min(dN, a.leftOn ? dayNum(a.leftOn) : dN) - Math.max(wsN, joinN ?? wsN) + 1);   // (c) 退店日
  const end = lastDayOf(a.settle), h1End = ymdOf(psN + 14);
  const prev = a.rows.filter((d) => d.kind === "advance" && !d.cancelled_at && (d.settle_period ?? d.biz_date.slice(0, 7)) === a.settle   // (a) 控除する期で拾う
    && (half === 1 ? (d.purpose === "first_half" || (!d.purpose && d.biz_date >= ps && d.biz_date <= h1End))
      : half === 2 ? (!d.purpose && d.biz_date >= ws && d.biz_date <= end)
      : !d.purpose));
  const prevGross = prev.reduce((s, d) => s + d.gross, 0), prevWithheld = prev.reduce((s, d) => s + d.withholding, 0);
  const pdN = prev.length ? Math.max(...prev.map((d) => dayNum(d.biz_date))) : null;
  const daysSincePrev = Math.max(1, dN - Math.max(pdN ?? wsN - 1, (joinN ?? wsN) - 1));
  return { half, ws, days, prevGross, prevWithheld, daysSincePrev };
}

/** 前払の源泉の見込み（整数円）＝関数 daily_pay_issue の前払の返り（withholding）と同じ */
export function advanceEstimateOf(a: { kind: WithholdingKind; gross: number; date: string; settle: string; paySplit: "once" | "twice"; joinedOn?: string | null; leftOn?: string | null; rows: readonly AdvanceEstimateRow[] }): number {
  const x = advanceEstimateArgsOf(a);
  return advanceWithholdingStepOf({ kind: a.kind, gross: a.gross, prevGross: x.prevGross, prevWithheld: x.prevWithheld, daysToDate: x.days, daysSincePrev: x.daysSincePrev, payDate: a.date });
}
