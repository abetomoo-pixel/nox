// ★スマホだけの便（0367・紙の 3-1）: スタッフと店長のスマホの「打刻」の札の状態（DB を知らない純関数）。読むのは staff-card-server.ts。
//   関数 staff_punch_self_impl の順序と同じ＝その営業日の最後の打刻だけを見る（退勤の後の出直しはできる）。
import { hmJstOf } from "@/lib/nox/shift/today-row";
import type { PunchState } from "@/lib/nox/shift/punch-state";

export type StaffPunchCardData = { state: PunchState; at: string | null; breakOn: boolean; onBreak: boolean; breakAt: string | null };
export function staffPunchCardOf(a: { punches: readonly { kind: string; punched_at: string }[]; openBreakAt: string | null; breakOn: boolean }): StaffPunchCardData {
  let last: { kind: string; punched_at: string } | null = null;
  for (const p of a.punches) if (!last || Date.parse(p.punched_at) >= Date.parse(last.punched_at)) last = p;
  const state: PunchState = !last ? "none" : last.kind === "in" ? "open" : "closed";
  const onBreak = state === "open" && !!a.openBreakAt;
  return { state, at: last?.punched_at ?? null, breakOn: a.breakOn, onBreak, breakAt: onBreak ? a.openBreakAt : null };
}
export const staffPunchHeadOf = (d: StaffPunchCardData): string =>
  d.onBreak && d.breakAt ? `休憩中 ${hmJstOf(d.breakAt)} から` : d.state === "open" && d.at ? `出勤中 ${hmJstOf(d.at)} から` : d.state === "closed" && d.at ? `退勤 ${hmJstOf(d.at)}` : "未出勤";
/** 出すボタン＝出勤中は退勤だけ・それ以外（退勤の後も）は出勤だけ（端末のスタッフと同じ） */
export const staffPunchButtonsOf = (state: PunchState): { in: boolean; out: boolean } => (state === "open" ? { in: false, out: true } : { in: true, out: false });
