import { redirect } from "next/navigation";
import { currentStoreRowsOf } from "@/lib/nox/store/current-server"; // ★0203
import { createClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/nox/auth";
import ReferrersBoard, { type Referrer, type MemberOpt } from "./referrers-board";
import { managePageGate } from "@/lib/nox/nav/page-gate";

export const dynamic = "force-dynamic";

// 紹介者マスタ＋紹介料の支払一覧（mig0152・裁定280-2／292-3／298-5／298-6・2026-09-25）。
// ★ページレベルでも isManagerUp を要求（master/layout.tsx の入口ガードと二重）。
//   真の防御は set_referrer／referral_payout_pay／referral_payouts_pay_bulk／referral_payouts_unpaid の RPC 側
//   （owner ∨ manager 自店・課金ゲート）と 3 表の SELECT RLS（cast 0 行）。
// 取得は「このページが描くのに要る分だけ」: referrers（一覧・編集）＋ memberships（staff 紹介者の所属候補・cast を除く）＋ storeId。
export default async function MasterReferrersPage() {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const { role } = await getSessionRole();
  const isManagerUp = role === "owner" || role === "manager";
  if (!isManagerUp) redirect("/dashboard");

  const supabase = await createClient();
  const { data: stores } = await currentStoreRowsOf(supabase, "id") /* ★0203（■2-e）: 今見ている店（旗 false＝今のまま＝店名順の先頭） */;
  const storeId = (stores?.[0]?.id as string | undefined) ?? "";
  const { data: referrers } = await supabase
    .from("referrers")
    .select("id, kind, membership_id, name, contact, withholding_category, is_active")
    .eq("store_id", storeId)
    .order("is_active", { ascending: false })
    .order("name");
  const { data: mems } = await supabase
    .from("memberships")
    .select("id, role, users(name)")
    .eq("store_id", storeId)
    .eq("is_active", true);
  const staffMems = ((mems ?? []) as { id: string; role: string; users: { name: string } | { name: string }[] | null }[]).filter((m) => m.role !== "cast");
  // ★束 N1（12/3・足し 9）: 働き方（staff_contracts）の有無＝同じセッションの RLS（staff_contracts_select＝owner 全店／manager 自店）で読むだけ
  // ★束 N1 門の前（12/3 決め 8-6）: 働き方の区分（contract_kind）も同じ 1 回の読みで＝業務委託の人は「給与側で源泉」を選べない（membership_id は unique＝1 人 1 行）
  const { data: cons, error: consErr } = staffMems.length > 0 ? await supabase.from("staff_contracts").select("membership_id, contract_kind").in("membership_id", staffMems.map((m) => m.id)) : { data: [] };
  const kindOfMem = new Map(((cons ?? []) as { membership_id: string; contract_kind: string | null }[]).map((c) => [c.membership_id, c.contract_kind ?? null]));
  const members: MemberOpt[] = staffMems
    .map((m) => ({ id: m.id, role: m.role, name: Array.isArray(m.users) ? (m.users[0]?.name ?? "") : (m.users?.name ?? ""), hasContract: consErr ? true : kindOfMem.has(m.id) /* 読めない時は今の字（契約ありの案内）のまま */, contractKind: consErr ? null : (kindOfMem.get(m.id) ?? null) /* 読めない時は null＝今の動き（選べる） */ }))
    .sort((a, b) => a.name.localeCompare(b.name, "ja"));

  return (
    <ReferrersBoard
      storeId={storeId}
      isManagerUp={isManagerUp}
      initial={(referrers ?? []) as Referrer[]}
      members={members}
    />
  );
}
