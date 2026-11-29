import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { currentStoreRowsOf } from "@/lib/nox/store/current-server"; // ★食い違い #5（相談役 11/26 22:10 の段イ）
import { getSessionRole } from "@/lib/nox/auth";
import PricingBoard from "./pricing-board";
import { managePageGate } from "@/lib/nox/nav/page-gate";

export const dynamic = "force-dynamic";

// 料金設定（料金UIレーン C1・モック nox-rate-settings-redesign.html 準拠＋修正4点）。
//
// ★マスタ概要の view "pricing"（料金・会計設定／時間料金の2カード＝遷移先重複・改善(6)）を
//   実ページ化して統合したもの。既存2パネル（PricingPanel/TimePricingPanel）は「基本料金」
//   タブへ移設＝コンポーネント・RPC・引数は非改変（置き場所だけ変えた）。
//
// 取得は「このページが描くのに要る分だけ」（裁定B・重複許容）:
//   stores（基本料金の現在値＋フォールバック表示＋biz_cutoff）＋ pricing_rules（RLS 直読み・
//   owner∨manager 自店のみ返る）＋ cast_ranks（指名料金ランク別テーブルの行）。
// 書込はすべて RPC 専任（set_pricing_rule / delete_pricing_rule / pricing_rule_reorder /
//   set_cast_rank / cast_rank_reorder / set_store_pricing / set_store_time_pricing）。
export default async function MasterPricingPage() {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const { role } = await getSessionRole();
  const isManagerUp = role === "owner" || role === "manager";
  if (!isManagerUp) redirect("/dashboard");

  const supabase = await createClient();
  // ★食い違い #5（相談役 11/26 22:10 の段イ）: 店名の順の先頭の 1 店に固定していた＝2 店以上のオーナーは左上で選んだ店と違う店の料金を直すおそれ。ほかのマスタと同じ currentStoreRowsOf（■2-e・旗 false＝今のまま＝店名順の先頭）
  const { data: stores } = await currentStoreRowsOf(supabase, "id, name, settings_json, hon_fee, jonai_fee, dohan_fee, service_rate, card_tax_rate, round_unit, round_mode, set_min, set_fee, ext_min, ext_fee, time_mode, time_per, business_tax_status, price_display, invoice_status, invoice_reg_no, tax_rounding, card_surcharge_rate, ext_shimei_enabled, dohan_auto_hon");
  const store = stores?.[0];
  const storeId = (store?.id as string | undefined) ?? "";
  if (!storeId) redirect("/master");

  const [{ data: rules }, { data: ranks }] = await Promise.all([
    supabase.from("pricing_rules").select("*").eq("store_id", storeId)
      .order("priority").order("created_at").order("id"),
    supabase.from("cast_ranks").select("id, name, sort_order, is_active").eq("store_id", storeId)
      .order("sort_order").order("name"),
  ]);

  const sj = store?.settings_json as Record<string, unknown> | null;
  const bizCutoffHm = typeof sj?.biz_cutoff_hm === "string" && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(sj.biz_cutoff_hm as string)
    ? (sj.biz_cutoff_hm as string) : "06:00";

  return (
    <PricingBoard
      storeId={storeId}
      bizCutoffHm={bizCutoffHm}
      isOwner={role === "owner"}
      flags={{ ext_shimei_enabled: store?.ext_shimei_enabled === true, dohan_auto_hon: store?.dohan_auto_hon === true }}
      initial={{
        store: {
          hon_fee: Number(store?.hon_fee ?? 0), jonai_fee: Number(store?.jonai_fee ?? 0),
          dohan_fee: Number(store?.dohan_fee ?? 0), service_rate: Number(store?.service_rate ?? 10),
          card_tax_rate: Number(store?.card_tax_rate ?? 5), round_unit: Number(store?.round_unit ?? 100),
          round_mode: typeof store?.round_mode === "string" ? store.round_mode : "down",
          set_min: Number(store?.set_min ?? 60), set_fee: Number(store?.set_fee ?? 0),
          ext_min: Number(store?.ext_min ?? 30), ext_fee: Number(store?.ext_fee ?? 0),
          time_mode: typeof store?.time_mode === "string" ? store.time_mode : "manual",
          time_per: typeof store?.time_per === "string" ? store.time_per : "table",
          // ★mig0111/0113（C4）: 税設定6列（既定は mig0111 の default と同値）
          business_tax_status: typeof store?.business_tax_status === "string" ? store.business_tax_status : "taxable",
          price_display: typeof store?.price_display === "string" ? store.price_display : "tax_included",
          invoice_status: typeof store?.invoice_status === "string" ? store.invoice_status : "unregistered",
          invoice_reg_no: typeof store?.invoice_reg_no === "string" ? store.invoice_reg_no : null,
          tax_rounding: typeof store?.tax_rounding === "string" ? store.tax_rounding : "floor",
          card_surcharge_rate: store?.card_surcharge_rate == null ? null : Number(store.card_surcharge_rate),
          settings_json: store?.settings_json ?? null, // ★便 X13-G live: お客様への加算（pay_fee_rates）と契約確認の記録（contract_ack）を読む＝渡していなかったため常に既定（無効・未記録）に見えた
        },
        rules: (rules ?? []) as never[],
        ranks: (ranks ?? []) as never[],
      }}
    />
  );
}
