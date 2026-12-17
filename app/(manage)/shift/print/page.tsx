import { redirect } from "next/navigation";
import { deniedHrefOf } from "@/lib/nox/nav/denied";
import { managePageGate } from "@/lib/nox/nav/page-gate";
import { markGateOf } from "../mark-gate";
import PrintBoard from "./print-board";
import type { Metadata } from "next";
import { cache } from "react";
import { bizDateOf } from "@/lib/nox/biz-date";
import { markPrintDocTitleOf, markRangeFromSearch } from "@/lib/nox/shift/mark";

export const dynamic = "force-dynamic";

// ★シフトの組み方の便（Agoora 12/17・相談役 12/17 13:31 の 3）: ○×の紙の印刷（人×日・A4 横・1 週 1 表・決まる前の物も載せる）。帳票の扱い＝字を消さない・［？］を付けない。
//   開けるのは店長以上とシフトを組めるスタッフ（今のシフト作成と同じ）。
// ★便 11（相談役 12/17 17:47 の 1）: 題名＝保存のファイル名（店の名前_シフト_期間）。頁の題名なので、離れると元の題名（NOX）に戻る。門は 1 回の読み込みで 1 度だけ
const gateOnce = cache(markGateOf);
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  await managePageGate(); // ★教訓142: 題名を作る前にも同じ柵
  const g = await gateOnce();
  const sp = await searchParams;
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string") q.set(k, v);
  const biz = bizDateOf(new Date().toISOString(), g.cutoff);
  const r = markRangeFromSearch(q, biz.slice(0, 7), biz);
  return { title: markPrintDocTitleOf(g.storeName, r.from, r.to) };
}

export default async function ShiftPrintPage() {
  await managePageGate(); // ★教訓142: 柵はページの先頭で
  const g = await gateOnce();
  if (!g.canEdit) redirect(deniedHrefOf("shift"));
  return <PrintBoard storeId={g.storeId} storeName={g.storeName} cutoff={g.cutoff} casts={g.casts} />;
}
