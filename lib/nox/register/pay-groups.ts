// ★便 E（相談役 12/21 夜の 7 の 1）: 会計のタブ（会計 A〜F）を増やす・消す字と決めの純関数。DB を知らない。
//   会計のタブ＝ A ∪ 明細の pay_group ∪ 画面だけの空の会計（extraGroups）。空の会計は画面の state だけ＝消すのに DB は書かない。
//   増やす入口は 4 つ（会計のタブの下・明細の会計の切り替え・人数を分ける窓・明細の付け替えの窓）＝字は GROUP_ADD_LABEL で 1 つにそろえる。
//   セットを会計で分ける入口［会計を分ける］（SPLIT_LABEL）は別の物＝字は変えない。

/** 会計のタブを増やすボタンの字（4 つの入口で同じ） */
export const GROUP_ADD_LABEL = "＋ 会計を増やす";
export const GROUP_REMOVE_LABEL = "✕ この会計を消す"; // ★便 E の直し 2（相談役 12/22 昼の 2）: 印だけの広い箱をやめた
/** 会計の数の上限（A〜F＝check_line_set_group の '^[A-F]$' に合う） */
export const GROUP_MAX = 6;
/** 上限の時にボタンの下へ出す字（title だけだとスマホで見えない） */
export const GROUP_MAX_NOTE = "会計は 6 つまでです";

export type PayGroupLine = { pay_group: string | null };
export type PayGroupPayment = { pay_group: string | null; amount?: number };

/** 「✕」で消せる会計＝ A でなく、明細 0 行・入金 0 件の会計（画面だけの空の会計）。 */
export function groupRemovableOf(g: string, lines: readonly PayGroupLine[], payments: readonly PayGroupPayment[]): boolean {
  if (g === "A") return false;
  if (lines.some((l) => (l.pay_group || "A") === g)) return false;
  if (payments.some((p) => (p.pay_group || "A") === g)) return false;
  return true;
}

/** 消した後の空の会計の並びと、選ぶ会計（消した会計を選んでいたら A に戻す）。 */
export function groupRemoveOf(extra: readonly string[], g: string, selected: string): { extra: string[]; selected: string } {
  return { extra: extra.filter((x) => x !== g), selected: (selected || "A") === g ? "A" : selected };
}

/** 伝票（卓）が替わった時：空の会計は持って行かない・前の伝票の空の会計を選んでいたら A に戻す。 */
export function groupOnCheckChangeOf(extra: readonly string[], selected: string): { extra: string[]; selected: string } {
  return { extra: [], selected: extra.includes(selected || "A") ? "A" : selected };
}
