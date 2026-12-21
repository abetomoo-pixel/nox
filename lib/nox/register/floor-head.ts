// ★便 E（相談役 12/21 夜の 13 の 2）: レジの頭の「使用中」の行。DB を知らない。
//   1 行目＝店ぜんぶの数（「全体 使用中 3 / 6 卓」）。2 行目からは区分の名のまま（卓 使用中 2 / 4・VIP 使用中 1 / 2）。
//   区分の見出しが 1 つだけの店は 1 行目と同じ数になる＝区分の見出しは出さない（1 行目だけ）。
export const FLOOR_ALL_LABEL = "全体";
/** 区分の見出しを出すか：見出しのある群が 2 つ以上の時だけ。 */
export function floorGroupHeadShownOf(groups: readonly { head?: unknown | null }[]): boolean {
  return groups.filter((g) => !!g.head).length >= 2;
}
