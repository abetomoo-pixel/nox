import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { currentStoreIdOf } from "@/lib/nox/store/current-server"; // ★食い違い #5（同じ型）
import { mig0203On } from "@/lib/nox/rules-0175/flag";
import { getSessionRole } from "@/lib/nox/auth";
import BusinessHoursPanel from "../business-hours-panel";
import StaffShiftPanel from "../staff-shift-panel"; // ★C層② 面 a（設計書 v1 §4・flag off＝節ごと不在）
import MasterPageHead from "../master-page-head";
import { managePageGate } from "@/lib/nox/nav/page-gate";
import { mig0292On } from "@/lib/nox/rules-0175/flag"; // ★0292（旧 0221）（起票168）
import ShiftTierPanel from "@/components/nox/shift-tier/shift-tier-panel"; // ★0292（旧 0221）（起票168）: 出勤の時刻の段（旗の後ろ）

export const dynamic = "force-dynamic";

// 営業時間・定休日（DP1 P1・裁定 DP1-②/⑥）。master-board.tsx の view === "hours" を移設した実ページ。
// URL はモック名準拠（nox-business-hours-settings ↔ /master/business-hours）。
//
// ★移設は「器の付け替えのみ」＝BusinessHoursPanel は1文字も変えていない（props も stores のみで同一）。
//   旧経路は page.tsx(server) が JSX を組んで MasterBoard へ ReactNode で渡していた＝
//   共有 state はゼロだったため、ここへ移すだけで完結する。
//
// ★ページレベルでも isManagerUp を要求（master/layout.tsx の入口ガードと二重）。
//   真の防御は従来どおり営業時間 RPC 側と stores の RLS。
//
// 取得は「このページが描くのに要る分だけ」:
//   allStores（B-5＝owner は org 全店で store select・manager は RLS で自店1件）のみ。
//
// ★DP-R 第3弾（教訓26＝構造照合・相談役裁定「器を全構築・実体なきものは準備中」）:
//   モックの4ブロック（KPI帯4枚／週間営業時間／特別営業日・臨時休業／特別日を追加）へ追随した。
//   ★KPI帯と3カードはすべて BusinessHoursPanel が返す（forms の state を持つのが panel のため）。
//   ★特別日は実体が無い（mig0032 は「店×曜日」の1テーブルのみ）＝器を置いて disabled＋準備中。
//     旧コメントの「作らない（#7 後送り）」は本裁定で上書き＝器は出す・操作はさせない。
export default async function MasterBusinessHoursPage() {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const { role } = await getSessionRole();
  const isManagerUp = role === "owner" || role === "manager";
  if (!isManagerUp) redirect("/dashboard");

  const supabase = await createClient();
  const { data: allStores0 } = await supabase.from("stores").select("id, name").order("name");
  // ★食い違い #5（相談役 11/26 22:10 の段イ）: 枠（BusinessHoursPanel・StaffShiftPanel）の初めの店は stores[0]＝店名順の先頭＝左上の店と食い違った（特別営業日・臨時休業の枠も BusinessHoursPanel の中）。
  //   店舗設定（M2-7）と同じく、旗 0203 の後で 2 店以上なら今見ている店の 1 店だけを渡す（店は左上で切り替える）
  const all0 = (allStores0 ?? []) as { id: string; name: string }[];
  const curId = mig0203On() && all0.length > 1 ? await currentStoreIdOf(supabase) : null;
  const allStores = curId && all0.some((s) => s.id === curId) ? all0.filter((s) => s.id === curId) : all0;

  return (
    <div className="nox-mv1">
      <MasterPageHead
        eyebrow="BUSINESS HOURS"
        title="営業時間・定休日"
        desc="店舗情報・シフト運用の設定と、曜日ごとの営業時間と定休日。シフト登録の警告・ブロックに使われます。"
      />
      {/* ★起票86（便 V-7・2026-09-28）: 店舗情報／シフト運用／売掛・記録の保持（StoreProfilePanel）は /master/store-profile へ切り出し＝ここは営業時間・定休日とスタッフシフトのみ */}
      <BusinessHoursPanel stores={(allStores ?? []) as { id: string; name: string }[]} isOwner={role === "owner"} />
      {/* ★C層② 面 a: 勤務パターン枠＋希望締切（店舗運用の一部＝営業時間の隣・flag_enabled('staff_shift') が true の店だけ） */}
      <StaffShiftPanel stores={(allStores ?? []) as { id: string; name: string }[]} />
      {/* ★0292（旧 0221）（起票168・D10）: 出勤の時刻の段＝段の表・今の期の段・作成済みのシフトをそろえる（旗 false＝何も描かない） */}
      {mig0292On() && <div id="shift-tier"><ShiftTierPanel stores={(allStores ?? []) as { id: string; name: string }[]} /></div>}
    </div>
  );
}
