// ★門 6 の下書き（相談役 12/11 14:55 の決め 1・15:05）: 記事のページの探す欄が初めて触れた時に読む、探す字だけの軽い一覧（qa と記事を 1 問にした物・答えは持たない）。
//   記事のページ（79 本）の HTML に 416 問の一覧を入れない（トップの /help だけはページに入れて先に配る）。build の時に静的に作る。DB と外を呼ばない・書かない。
import { NextResponse } from "next/server";
import { loadHelpBundle, loadHelpQaLite } from "@/lib/nox/help/load";

export const dynamic = "force-static";

export function GET() {
  return NextResponse.json(loadHelpQaLite(loadHelpBundle()));
}
