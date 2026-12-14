// ★門 17（249【重大】・当てる形_門17_1214.md 1 節）: 納付を記録した後に、同じ月・区分の源泉が増えた時の差（純関数・DB を知らない）。
//   今の額（withholding_monthly_summary の withholding_total）が、記録の時の額（withholding_recorded_amounts の recorded_withholding）より大きい時だけ差を返す。
//   記録の時の額が null（0272 より前の記録）・同じ・減った時は null（出さない）。字は状態だけ（「記録の後 +N 円」・訳は［？］）。
export type RecordedAmountRow = { target_month: string; tax_category: string; recorded_withholding: number | string | null };
export const recordedKeyOf = (month: string, cat: string): string => `${month}|${cat}`;
export function recordedMapOf(rows: readonly RecordedAmountRow[]): Map<string, number | null> {
  return new Map(rows.map((r) => [recordedKeyOf(r.target_month, r.tax_category), r.recorded_withholding === null ? null : Number(r.recorded_withholding)]));
}
/** 記録の後に増えた額（無ければ null） */
export function recordedIncreaseOf(current: number | string, recorded: number | null | undefined): number | null {
  if (recorded === null || recorded === undefined) return null;
  const d = Number(current) - Number(recorded);
  return Number.isFinite(d) && d > 0 ? d : null;
}
export const recordedIncreaseTextOf = (n: number): string => `記録の後 +${n.toLocaleString("en-US")} 円`;
