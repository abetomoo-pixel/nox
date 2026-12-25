// ★設定の入口の便（紙の 6）: 設定の入口の検索（純関数）。英字の大小・全角半角・ひらがなとカタカナの違いは見ない。
import { MASTER_ENTRY_WORDS } from "./entry-words";
import type { MasterEntry } from "./entries";

/** 1 字ずつそろえる（元の字の位置を持つ＝当たった字に印を付けるため） */
function foldOf(s: string): { text: string; at: number[] } {
  let text = ""; const at: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i].normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/g, (k) => String.fromCharCode(k.charCodeAt(0) - 0x60)).replace(/[\s・･]/g, "");
    for (const x of c) { text += x; at.push(i); }
  }
  return { text, at };
}
export const entryFoldOf = (s: string): string => foldOf(s).text;

/** 当たった所の [始まり, 終わり)。当たらない・空は null */
export function entryMarkRangeOf(s: string, q: string): [number, number] | null {
  const n = entryFoldOf(q); if (!n) return null;
  const f = foldOf(s); const i = f.text.indexOf(n);
  return i < 0 ? null : [f.at[i], f.at[i + n.length - 1] + 1];
}
/** 行に当たるか。via＝行の名前・もう 1 か所のほかで当たった時の、当たった言葉（行に小さく出す）。当たらない＝null */
export function entryHitOf(e: MasterEntry, q: string, groupLabel = ""): { via: string | null } | null {
  const n = entryFoldOf(q); if (!n) return { via: null };
  const has = (s: string) => entryFoldOf(s).includes(n);
  if (has(e.label) || (e.more ?? []).some((m) => has(m.label))) return { via: null };
  const w = [...e.words.split(" "), ...(MASTER_ENTRY_WORDS[e.key] ?? "").split("|")].find((x) => x && has(x));
  if (w) return { via: w };
  if (e.shared && has("全店共通")) return { via: null };
  return groupLabel && has(groupLabel) ? { via: null } : null;
}
