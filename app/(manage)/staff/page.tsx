import { redirect } from "next/navigation";
import { mig0203On } from "@/lib/nox/rules-0175/flag"; // ★0203
import { currentStoreIdOf } from "@/lib/nox/store/current-server"; // ★0203
import { deniedHrefOf } from "@/lib/nox/nav/denied"; // ★M-169
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/nox/auth";
import { mig0201eOn, rules0175On } from "@/lib/nox/rules-0175/flag"; // ★追補 3 R-8 ★0201e: 締めの許可
import CastClosePanel from "./cast-close-panel"; // ★0201e（裁定481）: キャストの締めの許可（キャストごと）
import { castRegisterLevelOf } from "@/lib/nox/rules-0175/cast-register"; // ★便 4 の 5-4: 店の段階（使わない／注文まで／会計まで）
import StaffBoard from "./staff-board";
import { STAFF_WORK_HREF, staffTabOf } from "@/lib/nox/staff/tabs";
import { managePageGate } from "@/lib/nox/nav/page-gate";

export const dynamic = "force-dynamic";

// スタッフ管理（F3a 束3 UI・owner/manager のみ）。staff は nav 非表示＋直打ちはリダイレクト
// （真の防御は RPC ゲート＝set_staff_perms/staff_* 6本が staff/cast を forbidden・memberships RLS）。
// 一覧は memberships＋users の直接 SELECT（束3-1 の裁定＝read RPC 不採用・既存 memberships_select で
// owner=org 全店/manager=自店が読める）。stores も RLS 同スコープ＝owner は全店 select が配属先候補になる。
// ★0172（裁定356・便 P172）: ?tab=work＝勤怠・報酬タブ（読取のみ・staff-work-panel）。既定＝一覧（従来どおり StaffBoard）。タブの解決＝lib/nox/staff/tabs.ts（page から export しない）。
// ★M-64（2026-11-04 Agoora 決定）: 勤怠・報酬のタブは外した。正本＝給与 › 勤怠（スタッフ）（STAFF_WORK_HREF）。古い ?tab=work はそこへ redirect・一覧の上に案内のリンク 1 行。
export default async function StaffPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const supabase = await createClient();
  const { role, roleRaw } = await getSessionRole();
  if (role !== "owner" && role !== "manager") redirect(deniedHrefOf("staff")) /* ★M-169: レジではなくホームへ・理由を 1 行 */;
  if (staffTabOf((await searchParams).tab) === "work") redirect(STAFF_WORK_HREF); // ★M-64
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: stores } = await supabase.from("stores").select("id, name, settings_json").order("name");
  const { data: myStoreId0 } = await supabase.rpc("auth_store_id");
  const myStoreId = mig0203On() ? await currentStoreIdOf(supabase) : myStoreId0; // ★0203（■2-e）: オーナーは今見ている店（旗 false・owner でない＝auth_store_id のまま）
  // ★M-64: タブの代わりに案内 1 行（勤怠の正本は 給与 › 勤怠（スタッフ））・★便 A M-80 追記: 働き方は行を押して編集
  const tabs = (
    <p data-staff-work-link="1" style={{ fontSize: 12.5, color: "var(--sub)", margin: "0 0 12px" }}>勤怠は <Link href={STAFF_WORK_HREF} className="nox-link">給与 › 勤怠（スタッフ）</Link> で見ます。働き方（雇用形態・給与）は行を押して編集します。</p>
  );
  return (
    <>
    <StaffBoard
      isOwner={role === "owner"}
      roleRaw={rules0175On() ? (roleRaw ?? role ?? "") : (role ?? "")} // ★追補 3 R-8（裁定425 候補）: 本来の役割（admin）＝任命・解除の出し分け
      stores={(stores ?? []).map((s) => ({ id: s.id as string, name: s.name as string }))}
      myStoreId={(myStoreId as string | null) ?? ""}
      myAuthUserId={user?.id ?? ""}
      tabs={tabs}
    />
    {mig0201eOn() && <div className="nox-mv1 nox-mv1-m"><CastClosePanel stores={(stores ?? []).map((s) => ({ id: s.id as string, name: s.name as string, level: castRegisterLevelOf(s.settings_json as Record<string, unknown> | null) }))} /></div>}{/* ★0201e（裁定481）: キャストの締めは店が許可した人だけ（既定 OFF） */}
    </>
  );
}
