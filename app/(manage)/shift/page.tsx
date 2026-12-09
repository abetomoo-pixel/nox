import { mig0183On } from "@/lib/nox/rules-0175/flag"; // ★便 M-9（0183）
import { mig0203On } from "@/lib/nox/rules-0175/flag"; // ★0203
import { currentStoreRowsOf } from "@/lib/nox/store/current-server"; // ★0203
import { redirect } from "next/navigation";
import { deniedHrefOf } from "@/lib/nox/nav/denied"; // ★食い違い 42
import { createClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/nox/auth";
import ShiftBoard from "./shift-board";
import { managePageGate } from "@/lib/nox/nav/page-gate";
import { isSystemOn } from "@/lib/nox/store-systems"; // ★GV-3: sys_penalties

export const dynamic = "force-dynamic";

// シフト管理（staff=閲覧＋出勤板のみ・manager 以上=採否/確定/必要人数）。
// F1 は先頭店固定（owner のマルチ店舗切替は F4）。
export default async function ShiftPage() {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const supabase = await createClient();
  const { role } = await getSessionRole();
  // ★裁定381（GV-B W-10）: staff はシフト権限（memberships.can_shift）が無ければ /shift を開かない（/customers の can_crm と同型・真の防御は RLS／RPC）
  let staffCanShift = false; // ★便 M-9（裁定429・Agoora 確定 ⑦）: シフト ON のスタッフ＝店長と同じ操作（RPC は 0183・フラグ true から）
  if (role === "staff") {
    const { data: canShift } = await supabase.rpc("auth_staff_can_shift");
    if (canShift !== true) redirect(deniedHrefOf("shift")); // ★食い違い 42: ホームに理由の 1 行（判定は今のまま）
    staffCanShift = true;
  }
  const { data: stores } = await currentStoreRowsOf(supabase, "id, name, settings_json") /* ★0203（■2-e）: 今見ている店（旗 false＝今のまま＝店名順の先頭） */;
  // 段P: photo_updated_at を追加（日詳細のアバターを写真にするため。null=写真なし＝頭文字にフォールバック）。
  const { data: casts } = await supabase
    .from("casts")
    .select("id, name, photo_updated_at, employment, shift_request_mode") // ★0154 D1: 用語（労働時間／稼働実績）の出し分け・★裁定337（0167）: 個別の方式＝配置ビューの印
    .eq("is_active", true)
    .order("name");
  // ★0203（■2-e）: 今見ている店のキャストの ID（旗 false＝null＝今のまま）
  const curCastIds = mig0203On() && stores?.[0]?.id ? new Set((((await supabase.from("casts").select("id").eq("store_id", stores[0].id as string)).data ?? []) as { id: string }[]).map((r) => r.id)) : null;
  return (
    <ShiftBoard
      storeId={stores?.[0]?.id ?? ""}
      casts={curCastIds ? (casts ?? []).filter((c) => curCastIds.has(c.id as string)) : (casts ?? [])} /* ★0203（■2-e）: 今見ている店のキャストだけ＝他店のシフトを作れない */
      isManagerUp={role === "owner" || role === "manager" || (mig0183On() && staffCanShift)}
      isOwner={role === "owner"}
      role={role ?? ""}
      cutoff={(() => {
        // ★mig0106（起票#14）: 営業日切替時刻は店設定（既定 06:00）＝dashboard/page.tsx と同型。
        const sj = (stores?.[0]?.settings_json ?? {}) as Record<string, unknown>;
        return typeof sj.biz_cutoff_hm === "string" && sj.biz_cutoff_hm ? (sj.biz_cutoff_hm as string) : "06:00";
      })()}
      // ★裁定245-1: キャスト確認の任意化＝settings_json.shift_cast_confirm（boolean・キー無し＝false）。setter は店舗設定 setter mig（別）
      castConfirm={((stores?.[0]?.settings_json ?? {}) as Record<string, unknown>).shift_cast_confirm === true}
      // ★GV-3（便 N1013b B-8）: 店の制度「精算調整・控除」（sys_penalties）が OFF の店は今日タブの「減額」を出さない（欠損＝ON）
      penaltiesOn={isSystemOn((stores?.[0]?.settings_json ?? null) as Record<string, unknown> | null, "sys_penalties")}
      bonusOn={isSystemOn((stores?.[0]?.settings_json ?? null) as Record<string, unknown> | null, "sys_bonus")} /* ★便 GV-C C-5（R-5 の漏れ 6）: 出勤ボーナスは sys_bonus OFF の店では出さない */
    />
  );
}
