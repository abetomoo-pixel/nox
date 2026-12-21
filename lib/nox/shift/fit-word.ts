// ★シフトの便 3（相談役 12/21 夜・Agoora の決め＝BANZEN にそろえる）: 人数の足り具合の言葉（純関数・DB を知らない）。
//   言葉は 4 つ＝未定（だれも入っていない）／不足（必要より少ない＝「不足 あと N」・狭い月カレンダーは「あと N」）／OK（必要と同じ）／多い（必要より多い＝「多い +N」）。
//   「人から」の表の「配置／必要」と、シフト作成の月カレンダーと、今日のタブ・日の窓の時間帯の札で同じ物を使う。
export type FitKind = "none" | "undecided" | "short" | "ok" | "over";
export type FitWord = { kind: FitKind; text: string; narrow: string; left: number };

export const FIT_UNDECIDED = "未定";
export const FIT_SHORT = "不足";
export const FIT_OK = "OK";
export const FIT_OVER = "多い";

/** have＝入れた人数（下書きも入れる）・need＝必要人数（null か 0＝決めていない）。
 *  だれも入っていない日は必要の有無に関わらず「未定」。必要を決めていない日で人がいる日は言葉なし（none）。 */
export function fitWordOf(have: number, need: number | null): FitWord {
  if (have <= 0) return { kind: "undecided", text: FIT_UNDECIDED, narrow: need && need > 0 ? `あと ${need}` : "", left: need && need > 0 ? need : 0 };
  if (need === null || need <= 0) return { kind: "none", text: "", narrow: "", left: 0 };
  if (have < need) return { kind: "short", text: `${FIT_SHORT} あと ${need - have}`, narrow: `あと ${need - have}`, left: need - have };
  if (have === need) return { kind: "ok", text: FIT_OK, narrow: "", left: 0 };
  return { kind: "over", text: `${FIT_OVER} +${have - need}`, narrow: "", left: 0 };
}
