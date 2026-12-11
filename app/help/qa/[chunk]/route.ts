// ★門 6 の下書き（相談役 12/11 14:55 の決め 1・15:05）: ヘルプの答えの窓が開いた時に読む答えの塊（分け方ごと＝qa_build案 版 2 の qa/NN.json・記事を 1 問にした物は a）。
//   返すのは画面の側の形（{ 鍵: 答え }＝qa.ts の helpQaChunkOf）。build の時に全部の塊を静的に作る（force-static・無い塊は 404）。DB と外を呼ばない・書かない・ログインは見ない（ヘルプは柵の外）。
import { NextResponse } from "next/server";
import { loadHelpBundle, loadHelpQaAll } from "@/lib/nox/help/load";
import { helpQaChunkOf, helpQaChunksOf } from "@/lib/nox/help/qa";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams(): { chunk: string }[] {
  return helpQaChunksOf(loadHelpQaAll(loadHelpBundle())).map((chunk) => ({ chunk }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ chunk: string }> }) {
  const { chunk } = await params;
  const list = loadHelpQaAll(loadHelpBundle());
  if (!helpQaChunksOf(list).includes(chunk)) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(helpQaChunkOf(list, chunk));
}
