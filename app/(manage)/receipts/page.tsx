import { redirect } from "next/navigation";
import { deniedHrefOf } from "@/lib/nox/nav/denied"; // ★M-169
import { createClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/nox/auth";
import ReceiptsBoard from "./receipts-board";
import { managePageGate } from "@/lib/nox/nav/page-gate";
import { receiptCutoffOf } from "@/lib/nox/rules-0175/invoice-receipt"; // ★119（決めの問い 119-1）

export const dynamic = "force-dynamic";

// 領収書 発行台帳（R2-c mig0099・owner/manager のみ）。
//   一覧は receipt_issues 直読（RLS select = owner/manager 自店＝二重防御）・void は receipt_issue_void 結線。
export default async function ReceiptsPage() {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const { role } = await getSessionRole();
  if (!role) redirect("/login");
  if (role !== "owner" && role !== "manager") redirect(deniedHrefOf("receipts")) /* ★M-169: レジではなくホームへ・理由を 1 行 */;
  const supabase = await createClient();
  const { data: stores } = await supabase.from("stores").select("id, name, invoice_status, invoice_reg_no, invoice_registered_on, settings_json").order("name"); // ★便 GV-C C-13: 印刷の登録番号 ★裁定536（118）: 料金・会計の列と「登録済み」から（settings_json の番号は読まない） ★119: 登録日と切替時刻（settings_json は切替時刻だけを取り出して渡す）
  // ★食い違い 39: 再発行（元の行の取消・取引日の訂正）は店長以上だけ。上の柵でこの画面に入れるのは店長以上＝今は常に true（入れる役を後で広げても、再発行は広がらない）
  const rows = ((stores ?? []) as { id: string; name: string; invoice_status: string | null; invoice_reg_no: string | null; invoice_registered_on: string | null; settings_json: unknown }[])
    .map(({ settings_json, ...s }) => ({ ...s, cutoff_hm: receiptCutoffOf(settings_json) })); // ★119: 会計の営業日の切替時刻（receipt_issue と同じ読み）・settings_json そのものは画面へ渡さない
  return <ReceiptsBoard stores={rows} isManagerUp={role === "owner" || role === "manager"} />;
}
