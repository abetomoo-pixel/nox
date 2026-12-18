import { redirect } from "next/navigation";
import HelpQ from "@/components/nox/help/help-q"; // ★W の二重（相談役 12/18 18:00 の 4）: 前からある同じ内容の灰色の文を「ⓘ 説明」の中へ
import { currentStoreRowsOf } from "@/lib/nox/store/current-server"; // ★0203
import { createClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/nox/auth";
import NormaBoard from "./norma-board";
import * as t from "@/lib/nox/ui/theme";
import { managePageGate } from "@/lib/nox/nav/page-gate";
import { LegalPayCutNotice } from "@/components/nox/legal-notice"; // ★W（相談役 12/18 16:07）: 注意書きの 1 行（いつも出す）

export const dynamic = "force-dynamic";

// ★GV-63（便 P173・2026-10-19）: 上段タブ「ノルマ設定（店）」の実ページ＝店のノルマ設定のみ（採用軸・キャスト別目標・未達の減額）。
//   旧＝U-2（裁定101 §4）で /master/cast-comp/plan#norma へリダイレクト→上段タブが選択されず、中身は待遇プランの基本・保証のまま（GV-63）。
//   プランごとの目標と達成ボーナスは待遇プランの下段タブ「ノルマ目標・ボーナス（プラン）」。読みは plan/page.tsx と同じ（settings_json の採用軸フラグ）。
export default async function CastCompNormaPage() {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const { role } = await getSessionRole();
  const isManagerUp = role === "owner" || role === "manager";
  if (!isManagerUp) redirect("/dashboard");
  const supabase = await createClient();
  const { data: stores } = await currentStoreRowsOf(supabase, "id, settings_json") /* ★0203（■2-e）: 今見ている店（旗 false＝今のまま＝店名順の先頭） */;
  const store = stores?.[0];
  const storeId = (store?.id as string | undefined) ?? "";
  if (!storeId) redirect("/master");
  const sj = store?.settings_json as Record<string, unknown> | null;
  const shimeiScope: "hon" | "hon_jonai" =
    (typeof sj?.shimei_norm_scope === "string" ? (sj.shimei_norm_scope as string).trim() : "") === "hon_jonai" ? "hon_jonai" : "hon";
  return (
    <div data-page="norma-store">
      {/* 店共通の注記（旧＝待遇プランの「ノルマ・ボーナス」タブ下段の「店共通（全プラン）」カード） */}
      <div className="nox-cardtop" style={{ ...t.card, marginBottom: 10 }}>
        <LegalPayCutNotice />
        <div data-dup-moved="bc">{/* ★W の二重（相談役 12/18 18:00 の 4）: 前からある 2 つの文を「ⓘ 説明」の中へ（字はそのまま） */}<HelpQ word="説明"><span style={{ display: "block" }}>雇用キャスト: 懲戒減給は労基法 91 条の上限（1 回は平均賃金の 1 日分の半額まで・当期の合計は賃金総額の 1/10 まで）を超えて登録できません。ノルマ未達の減額を「適用」にした人が確定のときに上限を超えると、確定を止めて名前と額を出します（罰金の自動計算はありません）。</span><span style={{ display: "block" }}>委託キャスト: 未達処理には契約上の根拠が必要です（法定上限の自動適用はありません）。プランごとの目標と達成ボーナスは待遇プランの「ノルマ目標・ボーナス（プラン）」で設定します。</span></HelpQ></div>{/* ★裁定512-12（#240）: 「自動制約」の文を実際の動きに（比べ方は変えない） */}
      </div>
      <NormaBoard storeId={storeId} isManagerUp={isManagerUp} isOwner={role === "owner"} settings={sj}
        flags={{ salesEnabled: sj?.sales_norm_enabled === true, shimeiEnabled: sj?.shimei_norm_enabled === true, shimeiScope }} />
    </div>
  );
}
