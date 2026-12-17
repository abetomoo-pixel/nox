import { redirect } from "next/navigation";
import { deniedHrefOf } from "@/lib/nox/nav/denied";
import { managePageGate } from "@/lib/nox/nav/page-gate";
import { markGateOf } from "../mark-gate";
import PrintBoard from "./print-board";

export const dynamic = "force-dynamic";

// ★シフトの組み方の便（Agoora 12/17・相談役 12/17 13:31 の 3）: ○×の紙の印刷（人×日・A4 横・1 週 1 表・決まる前の物も載せる）。帳票の扱い＝字を消さない・［？］を付けない。
//   開けるのは店長以上とシフトを組めるスタッフ（今のシフト作成と同じ）。
export default async function ShiftPrintPage() {
  await managePageGate(); // ★教訓142: 柵はページの先頭で
  const g = await markGateOf();
  if (!g.canEdit) redirect(deniedHrefOf("shift"));
  return <PrintBoard storeId={g.storeId} storeName={g.storeName} cutoff={g.cutoff} casts={g.casts} />;
}
