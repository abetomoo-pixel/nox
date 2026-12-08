// ★裁定589-d・e／590-Q1〜Q5（0277・R2b・2026-12-07）: 本人の希望の受付の式（期間の柵の代わり）＝純関数（DB を知らない）。
//   SPEC_R1R2_1207 2 節（shift_wish_submit・R1）と同じ形を client で写す。真の柵は DB（断りの語は rpcErrJa の字）。
//   今日＝営業日（bizDateOf・締めの時刻をまたいだ夜中は前の日）。押せる日＝今日〜「今日の月の翌月の末日」（'past date'／'too far ahead'）。
//   休み（kind 'off'）：締切＝(出勤日 − N 日) の HH:MM（日本の時刻）＝スタッフの deadlineMsOf（app/(manage)/shift/staff-shift-board.tsx:30-33）と同じ形。
//     今が締切より後なら押せない（'off deadline passed'）。本人の確定がその日にあれば締切の前でも押せない（'confirmed day'）。
//   出勤（kind 'work'）：締切なし（今日の営業日の間は営業中も出せる）。
import { addDays } from "../biz-date";
import { monthAfterOf, monthLastDayOf } from "../month";
import type { WishOffDeadline } from "../store/mine-settings";

/** 休みの希望の締切（JST の ms）＝(day − N 日) の HH:MM +09:00 */
export function offDeadlineMsOf(day: string, d: WishOffDeadline): number {
  return Date.parse(`${addDays(day, -d.days)}T${d.hm}:00+09:00`);
}

/** 締切を過ぎたか（DB と同じ「今 > 締切」で過ぎた＝締切の時刻ちょうどはまだ出せる） */
export const offDeadlinePassed = (day: string, d: WishOffDeadline, nowMs: number): boolean => nowMs > offDeadlineMsOf(day, d);

/** 希望を出せる最後の日＝今日（営業日）の月の翌月の末日 */
export function wishLastDayOf(today: string): string {
  return monthLastDayOf(monthAfterOf(today.slice(0, 7))); // ★R2V-1: 末日は lib/nox/month に 1 か所（x13h の決まり）
}

/** 日が受付の範囲（今日〜来月の末日）にあるか */
export const inWishRange = (ymd: string, today: string, lastDay: string): boolean => ymd >= today && ymd <= lastDay;

export const OFF_DEADLINE_PASSED_SHORT = "締切を過ぎています（休む時は店に連絡）";
export const OFF_CONFIRMED_DAY_SHORT = "シフトが確定しています（休む時は欠勤の連絡）";
export type OffBlockReason = "deadline" | "confirmed";
export const OFF_BLOCK_TEXT: Record<OffBlockReason, string> = { deadline: OFF_DEADLINE_PASSED_SHORT, confirmed: OFF_CONFIRMED_DAY_SHORT };

/** 休みの希望で押せない日と理由（範囲の中の日だけ見る）。確定が先（締切の前でも断る＝DB の断りの順は confirmed day → off deadline passed） */
export function offBlockedDaysOf(i: { cells: readonly (string | null)[]; today: string; lastDay: string; deadline: WishOffDeadline; nowMs: number; confirmedDates: ReadonlySet<string> }): Map<string, OffBlockReason> {
  const out = new Map<string, OffBlockReason>();
  for (const ymd of i.cells) {
    if (!ymd || !inWishRange(ymd, i.today, i.lastDay)) continue;
    if (i.confirmedDates.has(ymd)) out.set(ymd, "confirmed");
    else if (offDeadlinePassed(ymd, i.deadline, i.nowMs)) out.set(ymd, "deadline");
  }
  return out;
}

/** 表示の月に出せる日が 0 の時の注（移動は可） */
export function outOfRangeNoteOf(activeCount: number, ym: string, today: string, lastDay: string): string | null {
  if (activeCount > 0) return null;
  if (ym < today.slice(0, 7) || ym > lastDay.slice(0, 7)) return "この月は希望を出せません（出せるのは今日から来月の末日まで）";
  return null;
}
