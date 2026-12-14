// ★字の便 1（Agoora 12/14・7-6 の決め）: /help の頭の「この画面の質問」の表（道 → 問の番号）を build の時に静的に返す。DB と外を呼ばない・書かない。
//   表はマニュアル用 CC が作る docs/manual/build/screen_qa.json（形 { 画面: [{ 画面: "/register", 問: ["NX-0001"] }] }）。無い・壊れている間は空の表＝/help の頭の節は出ない。
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-static";

export function GET() {
  let body: unknown = { 画面: [] };
  try {
    const j = JSON.parse(fs.readFileSync(path.join(process.cwd(), "docs/manual/build/screen_qa.json"), "utf8"));
    if (j && typeof j === "object" && Array.isArray((j as { 画面?: unknown }).画面)) body = j;
  } catch { /* 表がまだ無い */ }
  return NextResponse.json(body);
}
