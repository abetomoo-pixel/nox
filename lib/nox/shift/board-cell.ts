// ★便 4（相談役 12/22・見本 v8／v10）: シフト作成の月カレンダーと確定シフトのカレンダーで同じマス（純関数・DB を知らない）。
//   マス＝日付・「配置／必要」・状態の字 1 つ。地の色＝下書きと一部確定は青・確定は緑・不足は赤・未定（0 人）は灰・必要の無い 0 人の日は字なし。
//   シフト作成（plan）＝人数は下書きも入れた数・過ぎた日は灰（足りない字は出さない）。確定シフト（roster）＝確定した人数だけで見る・過ぎた日も同じ色。
import { daysInMonthOf } from "@/lib/nox/month";
export type BoardTone = "draft" | "fixed" | "short" | "undecided" | "free";
export type BoardCell = { tone: BoardTone; past: boolean; count: string; /** 必要の無い日は「人」を付ける */ unit: boolean; word: string | null; /** 390 の字（4 字は入らない） */ narrow: string | null };
export function boardCellOf(i: { have: number; confirmed: number; required: number; past: boolean; mode: "plan" | "roster" }): BoardCell {
  const have = i.mode === "roster" ? i.confirmed : i.have;
  const gray = i.mode === "plan" && i.past;
  const req = Math.max(0, i.required);
  const base = { past: gray, count: req > 0 ? `${have}/${req}` : String(have), unit: req <= 0 };
  if (have <= 0) return req > 0 && !gray ? { ...base, tone: "undecided", word: "未定", narrow: "未定" } : { ...base, tone: "free", word: null, narrow: null };
  if (req > 0 && have < req && !gray) return { ...base, tone: "short", word: `あと${req - have}`, narrow: `あと${req - have}` };
  if (i.confirmed >= have) return { ...base, tone: "fixed", word: "確定", narrow: "確定" };
  return i.confirmed > 0 ? { ...base, tone: "draft", word: "一部確定", narrow: "一部" } : { ...base, tone: "draft", word: "下書き", narrow: "下書き" };
}
export const PLAN_LEGEND: ReadonlyArray<readonly [string, string]> = [["draft", "下書き・一部確定"], ["fixed", "確定"], ["short", "不足"], ["undecided", "未定（0人）"], ["past", "過ぎた日"], ["closed", "定休日"], ["today", "今日"]];
export const ROSTER_LEGEND: ReadonlyArray<readonly [string, string]> = [["fixed", "確定（足りている）"], ["short", "不足"], ["undecided", "未定（0人）"], ["closed", "定休日"], ["today", "今日"]];

/** 必要人数の行の「1 日あたり N 人」＝営業する全部の曜日と時間帯が同じ時だけ（違えば null） */
export function needsUniformOf(needs: readonly { dow: number; required: number }[], closedDows: ReadonlySet<number>): number | null {
  const open = [0, 1, 2, 3, 4, 5, 6].filter((d) => !closedDows.has(d));
  const rows = needs.filter((n) => !closedDows.has(n.dow));
  if (!open.length || !open.every((d) => rows.some((n) => n.dow === d))) return null;
  const n = rows[0].required;
  return n > 0 && rows.every((r) => r.required === n) ? n : null;
}

/** 名前の下の「出勤 14 日（ノルマ達成）」「出勤 14 日（ノルマ：残 2 日）」・ノルマの無い人は「出勤 14 日」 */
export type AttendNorm = { days: string; norm: "none" | "done" | "left"; left: number };
export function attendNormOf(days: number, norm: number | null): AttendNorm {
  if (norm === null || norm <= 0) return { days: `出勤 ${days} 日`, norm: "none", left: 0 };
  return days >= norm ? { days: `出勤 ${days} 日`, norm: "done", left: 0 } : { days: `出勤 ${days} 日`, norm: "left", left: norm - days };
}

const ymd = (month: string, d: number) => `${month}-${String(d).padStart(2, "0")}`;
/** 人ごとの表に出す日＝その月の中だけ。7＝月曜はじまりの 1 週（月の端の週は短い）・3＝1 日から 3 日ずつ */
export function rosterDaysOf(anchor: string, size: 3 | 7): string[] {
  const month = anchor.slice(0, 7); const [y, m, d] = anchor.split("-").map(Number);
  const last = daysInMonthOf(month);
  const start = size === 3 ? d - ((d - 1) % 3) : d - ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7);
  return Array.from({ length: size }, (_, i) => start + i).filter((x) => x >= 1 && x <= last).map((x) => ymd(month, x));
}
/** 前／次の束の頭の日（月をまたぐ） */
export function rosterStepOf(days: readonly string[], n: -1 | 1): string {
  const [y, m, d] = (n < 0 ? days[0] : days[days.length - 1]).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
/** この月の確定＝枠の数と時間（spanMin は shift-time の spanMinutes・時間は四捨五入＝便 E の 1 行と同じ） */
export function rosterSumOf(rows: readonly { start_hm: string; end_hm: string }[], spanMin: (a: string, b: string) => number): { n: number; hours: number } {
  return { n: rows.length, hours: Math.round(rows.reduce((a, r) => a + spanMin(r.start_hm, r.end_hm), 0) / 60) };
}
