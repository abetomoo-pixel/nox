import { redirect } from "next/navigation";
import { deniedHrefOf } from "@/lib/nox/nav/denied"; // ★M-169
import { createClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/nox/auth";
import AnalyticsBoard from "./analytics-board";
import { cutoffHmOf } from "@/lib/nox/jst-today"; // ★門 16（292）
import { arTabShownOf } from "@/lib/nox/report/gates"; // ★便 6 の直し（相談役 12/23 昼の 1）: 上の切り替えの「売掛」を日報の画面と同じ条件で出す
import { managePageGate } from "@/lib/nox/nav/page-gate";
import { salesBasisOf } from "@/lib/nox/payroll/sales-basis"; // ★287: 小計の店だけ「請求額」の注を出す
import { mig0201qOn, mig0203On } from "@/lib/nox/rules-0175/flag"; // ★287: 売上の基準（0201q の鍵）
import { currentStoreIdOf } from "@/lib/nox/store/current-server"; // ★食い違い 289: 店の初めの値＝今見ている店

export const dynamic = "force-dynamic";

// 分析ダッシュボード（F3b-A 塊3・owner/manager のみ）。売上貢献=get_cast_sales（mig0014・
// staff 一律 forbidden=D6a）＋指名分析=get_cast_ranking（mig0011・金額列なし）を1画面統合。
// staff/cast はナビ非表示＋直打ち redirect（payroll 同型・真の防御は RPC ゲート）。
// 店セレクタ=具体店必須（両 RPC とも p_store_id null 非対応＝store 解決失敗で forbidden。
// 全店合算は RPC 改修が要るためスコープ外）。casts は売上貢献側の名前解決用
// （is_active で絞らない＝退店 cast の過去実績も名前を出す。ranking は RPC が cast_name を返す）
// 兼 section3 主要客リストの cast select 候補（B-2・store_id∧is_active でクライアント絞り）。
export default async function AnalyticsPage() {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const { role } = await getSessionRole();
  if (!role) redirect("/login");
  if (role !== "owner" && role !== "manager") redirect(deniedHrefOf("analytics")) /* ★M-169: レジではなくホームへ・理由を 1 行 */;
  const supabase = await createClient();
  const { data: stores } = await supabase.from("stores").select("id, name, settings_json").order("name"); // ★287: settings_json は売上の基準（sales_basis）を見るだけ（画面へは印 1 つだけ渡す）
  const { data: casts } = await supabase.from("casts")// 段P/A2: photo_updated_at＝ランキングのアバターを写真にする（null=写真なし＝頭文字）。
    .select("id, name, store_id, is_active, photo_updated_at");
  const defaultStoreId = mig0203On() ? await currentStoreIdOf(supabase) : null; // ★食い違い 289（staff/page と同じ形）: 旗 false は今のまま（名前の順で先頭の店）
  // ★便 6 の直し（相談役 12/23 昼の 1）: 「売掛」を出す条件は日報の画面と同じ（店長以上 ∧（売掛を使う店 ∨ 未回収が残る店））・見る店も同じ（今見ている店。無ければ名前の順で先頭）
  const arStore = ((stores ?? []) as { id: string; settings_json: Record<string, unknown> | null }[]).find((s) => s.id === defaultStoreId) ?? (stores ?? [])[0];
  const { count: arOpen } = arStore ? await supabase.from("receivables").select("id", { count: "exact", head: true }).eq("store_id", arStore.id).eq("status", "open") : { count: 0 };
  const arTabOn = arTabShownOf(true, ((arStore?.settings_json ?? {}) as Record<string, unknown>).ar_enabled !== true, arOpen ?? 0);
  return (
    <AnalyticsBoard
      arTabOn={arTabOn}
      stores={((stores ?? []) as { id: string; name: string; settings_json: Record<string, unknown> | null }[]).map((s) => ({ id: s.id, name: s.name, cutoffHm: cutoffHmOf(s.settings_json) /* ★門 18a の足し（D）: 客なし指名の窓 */, ...(salesBasisOf(s.settings_json, mig0201qOn()) === "subtotal" ? { salesSubtotal: true } : {}) }))}
      casts={(casts ?? []) as { id: string; name: string; store_id: string; is_active: boolean; photo_updated_at: string | null }[]}
      defaultStoreId={defaultStoreId}
      bizCutoff={cutoffHmOf(((stores ?? []) as { id: string; settings_json: unknown }[]).find((s) => s.id === defaultStoreId)?.settings_json ?? (stores ?? [])[0]?.settings_json)} /* ★門 16（292） */
      isOwner={role === "owner"}  // E8-6 #17: 全店合算トグルの表示ゲート（真の防御は RPC の owner 判定）
    />
  );
}
