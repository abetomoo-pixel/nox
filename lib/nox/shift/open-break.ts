// ★門 17（当てる形_門17_1214.md 1 節「休憩を見ずに退勤を入れる」・問い 7＝(イ)・問い 9・承認が断られた時に本人に訳が届く形＝案 1・mig なし）:
//   DB（0320）は、終わっていない休憩がある日に退勤を入れる直し・承認を 'open break' で断る。画面の字と、本人の申請の状態の字をここに 1 か所で持つ（純関数）。
export const OPEN_BREAK_JA = "終わっていない休憩があります。休憩の終わりを入れてください";
export const OPEN_BREAK_DECIDE_JA = "終わっていない休憩があります。休憩の終わりを入れてから承認するか、却下してください";
export const CORRECTION_HELD_JA = "休憩の終わりが未入力";
export const isOpenBreakErr = (msg: string | null | undefined): boolean => /open break/.test(msg ?? "");

/** 審査中の退勤の申請のうち、その営業日に終わっていない休憩がある物（承認すると断られる＝本人に「休憩の終わりが未入力」を出す） */
export function correctionHeldOf(row: { decision: string; kind: string; after_at: string | null; biz_date: string }, openBreakDates: ReadonlySet<string>): boolean {
  return row.decision === "pending" && row.kind === "out" && row.after_at !== null && openBreakDates.has(row.biz_date);
}
/** 終わっていない休憩を読む営業日（審査中の退勤の申請の日だけ） */
export function heldCheckDatesOf(rows: readonly { decision: string; kind: string; after_at: string | null; biz_date: string }[]): string[] {
  return [...new Set(rows.filter((r) => r.decision === "pending" && r.kind === "out" && r.after_at !== null).map((r) => r.biz_date))].sort();
}
