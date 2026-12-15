// ★門 17（相談役 12/15・案 1・当てる形_484 の 11 節）: 確定した月の出勤日数＝確定の時に止めた数を読む（DB を知らない純関数）。
/** ★門 17（相談役 12/15・案 1）: 凍結の明細に止めた出勤した営業日（breakdown_json.attend_dates）。無い（門 17 の前に確定した）明細は null */
export function frozenAttendDatesOf(bd: unknown): string[] | null {
  const v = (bd as { attend_dates?: unknown } | null)?.attend_dates;
  return Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : null;
}
/** ★門 17（相談役 12/15・案 1）: 確定した月の出勤日数＝止めた日数 → 無ければ凍結の wdays の数（門 17 の前の数え方・確定の時に止まっている）→ どちらも無ければ null（下書きから数える） */
export function frozenDaysOf(frozen: { pay: { wdays?: unknown }; attendDates: string[] | null } | null): number | null {
  if (!frozen) return null;
  if (frozen.attendDates) return frozen.attendDates.length;
  return Array.isArray(frozen.pay.wdays) ? frozen.pay.wdays.length : null;
}
