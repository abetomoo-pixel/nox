// ★字の便 1（Agoora 12/14・7-6 の決め）: /help の頭の「この画面の質問」の表（道 → 問の番号）を build の時に静的に返す。DB と外を呼ばない・書かない。
//   ★相談役 12/14 夕：表はマニュアル用 CC が作る docs/manual/build/screen_map.json の各行の「問」（"NX-0123" の並び・37 行）。screen_qa.json というファイルは無い。
//   返す形は前と同じ { 画面: [{ 画面: "/register", 問: ["NX-0001"] }] }（「問」を持つ行だけ・記事と役は返さない＝/help/screens が配る）。
//   無い・壊れている間は空の表＝/help の頭の節は出ない。
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { helpScreenQaMapOf } from "@/lib/nox/help/entry";

export const dynamic = "force-static";

export function GET() {
  let src: unknown = null;
  try {
    src = JSON.parse(fs.readFileSync(path.join(process.cwd(), "docs/manual/build/screen_map.json"), "utf8"));
  } catch { /* 表がまだ無い */ }
  return NextResponse.json(helpScreenQaMapOf(src));
}
