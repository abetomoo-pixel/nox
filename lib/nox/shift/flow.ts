// ★M-149（2026-11-10 相談役＝外部レビュー）: シフトの状態を 1 枚の手順図に（DB を知らない純関数）。
// ★裁定589（12/7 夜・R2a）: 「本人へ公開」の段を外した＝確定はいつの分でも本人に見える（公開の段・期間が無い）。手順は 3 段「希望の受付 → 確認 → 確定」。
//   各一覧の状態の名前（希望＝審査中／採用・確認待ち／採用・確定／見送り・シフト＝planned／proposed／confirmed）を 3 段のどれかに対応させる。
import { WISH_STATE_LABEL } from "./wish-state";

export type FlowStage = "wish" | "check" | "fixed";
export const FLOW_STAGES: readonly FlowStage[] = ["wish", "check", "fixed"] as const;
export const FLOW_LABEL: Record<FlowStage, string> = { wish: "希望の受付", check: "確認", fixed: "確定" };
/** 段ごとの説明（1 行）と、その段で一覧に出る状態の名前 */
export const FLOW_NOTE: Record<FlowStage, string> = {
  wish: "キャストがマイページから希望を出す（休みの希望は締切まで・出勤の希望は当日まで）",
  check: "店が希望を採用・時間を調整（キャストの確認が要るときは本人の確認待ち）",
  fixed: "店がシフトを確定（確定した時に本人に知らせが届き、マイページに出る）",
};
export const FLOW_STATE_NAMES: Record<FlowStage, readonly string[]> = {
  wish: [WISH_STATE_LABEL.pending],
  check: [WISH_STATE_LABEL.accepted_wait],
  fixed: [WISH_STATE_LABEL.accepted_fixed],
};

/** シフトの行の status（planned／proposed／confirmed）→ 手順の段 */
export function shiftFlowStageOf(status: string): FlowStage {
  return status === "confirmed" ? "fixed" : "check";
}
