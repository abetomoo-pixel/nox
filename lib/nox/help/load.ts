// ★ヘルプのページ（下書き 12/9）: 束を build の時に読む（server だけ・app/privacy と同じ道＝docs のファイルを fs で読む）。読めない時は空の束。
//   絵は置き場（public/help/<名前>.png）にある物だけを束に残す（無い絵は出さない＝書き方の決まり 3 節）。
import fs from "node:fs";
import path from "node:path";
import { HELP_BUNDLE_PATH, helpBundleOf, helpImageSrcOf, type HelpBundle } from "@/lib/nox/help/bundle";
import { HELP_QA_LIST_PATH, helpQaChunkPathOf, helpQaFromArticles, helpQaListOf, helpQaLiteOf, helpQaMergeOf, helpScreenRolesOf, type HelpQa, type HelpQaLite } from "@/lib/nox/help/qa";
import { helpLiteOf, helpSummaryOf } from "@/lib/nox/help/lite";

export function loadHelpBundle(): HelpBundle {
  let raw: string | null = null;
  try { raw = fs.readFileSync(path.join(process.cwd(), ...HELP_BUNDLE_PATH.split("/")), "utf8"); } catch { raw = null; }
  const hasImage = (name: string): boolean => { const src = helpImageSrcOf(name); if (!src) return false; try { return fs.statSync(path.join(process.cwd(), "public", ...src.slice(1).split("/"))).isFile(); } catch { return false; } };
  return helpBundleOf(raw, hasImage);
}

/** ★門 6 の下書き（相談役 12/11 14:20・14:35・14:55）: 「1 問 1 答」の層（docs/manual/build/qa_list.json と qa/NN.json・マニュアル用 CC の qa/ から build が書く＝qa_build案 版 2）と、画面ごとの役（screen_map.json の「役」・無い間は空）を build の時に読む（server だけ）。
 *  qa の元の記事に無い記事は 1 本 1 問にして後ろに足す（決め 3）。ページには軽い一覧（loadHelpQaLite）だけを配り、答えは app/help/qa/[chunk]/route.ts が分け方の塊ごとに返す（決め 1・15:05）。 */
const readOrNull = (rel: string): string | null => { try { return fs.readFileSync(path.join(process.cwd(), ...rel.split("/")), "utf8"); } catch { return null; } };
let memo: { b: HelpBundle; list: HelpQa[] } | null = null;
export function loadHelpQaAll(b: HelpBundle): HelpQa[] {
  if (memo && memo.b === b) return memo.list;
  const qa = helpQaListOf(readOrNull(HELP_QA_LIST_PATH), (nn) => readOrNull(helpQaChunkPathOf(nn)), new Map(b.記事.map((a) => [a.id, a.問い])), helpScreenRolesOf(readOrNull("docs/manual/build/screen_map.json")));
  const list = helpQaMergeOf(qa, helpQaFromArticles(b.記事.map((a) => ({ ...helpLiteOf(a), 説明: helpSummaryOf(a) }))));
  memo = { b, list };
  return list;
}
export const loadHelpQaLite = (b: HelpBundle): HelpQaLite[] => loadHelpQaAll(b).map(helpQaLiteOf);
