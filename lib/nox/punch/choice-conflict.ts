// ★177（裁定588・2026-12-07）: 店舗設定の「打刻」の 3 択（本人のスマホからも）と、打刻の設定の判定方法（店の端末のみ）の食い違いを、両方の画面に赤の 1 行で知らせる。DB を知らない純関数（verify と共有）。
//   食い違い＝punch_mode が 'store' でない ∧ punch_methods.self が true（＝3 択の「本人のスマホからも」）∧ punch_restrict_mode が 'tablet'。
//   判定（ソフト／ハード）は問わない：0272 ★2（punch_self_impl）は「店の端末のみ」ならソフトでも 'terminal_only' で断る＝本人のスマホからは打刻できない。
//   各画面は自分の窓の今の値（保存の前も）と、もう一方の画面の保存済みの値で見る。

export type PunchChoiceConflictInput = { punchMode: string | null | undefined; selfOn: boolean | null | undefined; restrictMode: string | null | undefined };

/** 食い違っているか（3 択「本人のスマホからも」×判定方法「店の端末のみ」） */
export const punchChoiceConflictOf = (a: PunchChoiceConflictInput): boolean =>
  a.punchMode !== "store" && a.selfOn === true && a.restrictMode === "tablet";

/** 店舗設定（「打刻」の 3 択の下）に出す赤の 1 行 */
export const PUNCH_CONFLICT_TEXT_STORE_PROFILE =
  "打刻の設定の判定方法が「店の端末のみ」のため、本人のスマホからは打刻できません。打刻の設定で判定方法を変えるか、ここを「店の端末（キオスク）だけ」にしてください。";

/** 打刻の設定（判定方法の下）に出す赤の 1 行 */
export const PUNCH_CONFLICT_TEXT_PUNCH_RULES =
  "店舗設定の「打刻」が「本人のスマホからも」ですが、判定方法が「店の端末のみ」のため、本人のスマホからは打刻できません。判定方法を変えるか、店舗設定の「打刻」を「店の端末（キオスク）だけ」にしてください。";
