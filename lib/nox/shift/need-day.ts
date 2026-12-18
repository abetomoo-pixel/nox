// ★シフトの便 1（作る順_シフトv2_1218.md の問い 1・相談役 12/18 16:24 の 3）: その日の必要人数の行＝日ごとの上書き（0351 staffing_need_overrides）か、曜日の基本（staffing_needs）。
//   その日に上書きの行が 1 つでもあれば上書きの行だけ・無ければ今と同じ曜日の行（臨時営業の日は選んだ曜日＝needDowOf）。
//   読む所は 3 つ（plan.ts の planDayCountOf・shift-board の bandStatsOf・mark.ts の dayCountOf）＝この 1 本を通す。DB を知らない純関数。
import { needDowOf, type ShiftSpecialDay } from "@/lib/nox/shift/special-day";

/** 0351 の行（date＝その日・from_min／to_min＝分・翌の分は +1440） */
export type NeedOverrideRow = { date: string; from_min: number; to_min: number; required: number };

/** その日の必要人数の行。上書きの行は曜日の行の形（dow はその日の曜日・id は "ov:" ＋ from_min）にそろえて返す */
export function needRowsForDayOf<N extends { dow: number; required: number }>(
  ymd: string, needs: readonly N[], overrides: readonly NeedOverrideRow[], specials: readonly ShiftSpecialDay[],
): N[] {
  const dow = needDowOf(ymd, specials);
  const ov = overrides.filter((o) => o.date === ymd).sort((a, b) => a.from_min - b.from_min);
  if (ov.length === 0) return needs.filter((n) => n.dow === dow);
  return ov.map((o) => ({ id: `ov:${o.from_min}`, dow, required: o.required, from_min: o.from_min, to_min: o.to_min }) as unknown as N);
}

/** その日の必要人数（帯の一番多い数・行が無ければ null） */
export function needMaxForDayOf(ymd: string, needs: readonly { dow: number; required: number }[], overrides: readonly NeedOverrideRow[], specials: readonly ShiftSpecialDay[]): number | null {
  const rs = needRowsForDayOf(ymd, needs, overrides, specials).map((n) => n.required);
  return rs.length ? Math.max(...rs) : null;
}
