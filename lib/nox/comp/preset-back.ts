/**
 * 決まった名前のバック（ドリンク・シャンパン・ボトル）の［プリセットを保存］（F2・相談役 12/25 02:30）。純関数だけ。
 *   同じ名前のバックが在る時は、替えるのは額だけ＝種類（basis）・条件（cond_json）・有効／無効（is_active）は今の値をそのまま送る。
 *   同じ名前が 2 つ以上在る時は null（保存しない＝一覧の「編集」へ案内する）。経営者の読みには同じ会社のほかの店の行も入るので、必ず店で絞る。
 */
export type PresetBackRow = { id: string; store_id: string; name: string; basis: string; value: number; cond_json: { metric: string; min: number } | null; is_active: boolean };

/** その店の、同じ名前の行 */
export const presetRowsOf = <T extends Pick<PresetBackRow, "store_id" | "name">>(backs: readonly T[], storeId: string, name: string): T[] =>
  backs.filter((b) => b.store_id === storeId && b.name === name);

/** set_custom_back_def の 7 引数（null＝同じ名前が 2 つ以上＝保存しない） */
export function presetBackArgsOf(backs: readonly PresetBackRow[], storeId: string, name: string, value: number) {
  const rows = presetRowsOf(backs, storeId, name);
  if (rows.length > 1) return null;
  const cur = rows[0];
  return {
    p_id: cur?.id ?? null, p_store_id: storeId, p_name: name,
    p_basis: cur?.basis ?? "flat", p_value: value, p_cond: cur?.cond_json ?? null, p_is_active: cur?.is_active ?? true,
  };
}

const PER_JA: Readonly<Record<string, string>> = {
  sales: "売上の割合", hon: "本指名 1 本ごと", jonai: "場内指名 1 本ごと", dohan: "同伴 1 本ごと", days: "出勤 1 日ごと",
  pt: "1 ポイントごと", champCnt: "シャンパン 1 本ごと", bottleCnt: "ボトル 1 本ごと",
};
/** 欄の前の字（元の種類に合わせる。新しく作る時と定額は「定額」） */
export const presetFieldLabelOf = (basis: string | undefined): string => PER_JA[basis ?? "flat"] ?? "定額";
/** 同じ名前が 2 つ以上在る時の案内 */
export const presetDupNoteOf = (name: string, n: number): string => `「${name}」が ${n} つあります。下の一覧の「編集」から直してください。`;
