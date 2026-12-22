import { redirect } from "next/navigation";
import { mig0203On, mig0360On } from "@/lib/nox/rules-0175/flag"; // ★0203・★0360
import { keepEditLevelOf } from "@/lib/nox/rules-0175/keeps"; // ★便 5（F-9）
import { currentStoreIdOf } from "@/lib/nox/store/current-server"; // ★0203
import { deniedHrefOf } from "@/lib/nox/nav/denied"; // ★M-169
import { createClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/nox/auth";
import CustomersBoard from "./customers-board";
import { managePageGate } from "@/lib/nox/nav/page-gate";

export const dynamic = "force-dynamic";

// 顧客一覧（F3b-A 塊1）。データ源は customer_list_summary（mig0023・definer 集計）＝
// owner=org 全店（p_store_id 絞り任意）/manager=自店/staff=自店∧can_crm/cast=担当客のみ。
// ここの redirect は利便＝真の防御は RPC 内の可視ガード（staff can_crm なしは 0行）。
// casts は担当名の解決用（is_active で絞らない＝退店 cast が担当のままの客も名前を出す）。
// 休眠込みトグル（B-3・mig0030）は cast に出さない（canDormant）＝cast はそもそも本ページに
// 到達しない（上の redirect）が一次ガードとして明示。真の防御は RPC の v_role<>'cast'（段23-3 実測）。
export default async function CustomersPage() {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const supabase = await createClient();
  const { role } = await getSessionRole();
  const isManagerUp = role === "owner" || role === "manager";
  if (!isManagerUp) {
    const { data: canCrm } = role === "staff" ? await supabase.rpc("auth_staff_can_crm") : { data: false };
    if (canCrm !== true) redirect(deniedHrefOf("customers")) /* ★M-169: レジではなくホームへ・理由を 1 行 */;
  }
  const { data: stores } = await supabase.from("stores").select("id, name").order("name");
  const { data: casts } = await supabase.from("casts").select("id, name, store_id, is_active");
  const { data: myStoreId0 } = await supabase.rpc("auth_store_id");
  const myStoreId = mig0203On() ? await currentStoreIdOf(supabase) : myStoreId0; // ★0203（■2-e）: オーナーは今見ている店（旗 false・owner でない＝auth_store_id のまま）
  const { data: canReg } = role === "staff" && mig0360On() ? await supabase.rpc("auth_staff_can_register") : { data: false }; // ★便 5（F-9）
  return (
    <CustomersBoard
      keepEdit={keepEditLevelOf({ isManagerUp, canRegister: canReg === true, canCrm: !isManagerUp, on: mig0360On() })}
      isOwner={role === "owner"}
      isManagerUp={isManagerUp}
      stores={(stores ?? []) as { id: string; name: string }[]}
      casts={(casts ?? []) as { id: string; name: string; store_id: string; is_active: boolean }[]}
      myStoreId={(myStoreId as string | null) ?? ""}
      canDormant={role !== "cast"}
    />
  );
}
