// ★門 17（288・当てる形_門17_1214.md 1 節・Agoora 12/14 の決め 問い 4＝分析の画面だけ）: 分析の画面が呼ぶ関数の名と引数（純関数）。
//   旗 MIG_0319_APPLIED が true の後は、締めた日の伝票だけを数える分析用の関数（0319）を呼ぶ。false の間は今の関数（会計済みの全部）。
//   ホーム・キャストの一覧・/mine・顧客の画面は今の関数のまま（ここを通さない）。
export function analyticsRankingRpcOf(on: boolean, storeId: string, period: string): { fn: string; args: Record<string, unknown> } {
  return { fn: on ? "analytics_cast_ranking" : "get_cast_ranking", args: { p_store_id: storeId, p_period: period } };
}
export function analyticsCategoryRpcOf(on: boolean, storeId: string | null, from: string, to: string): { fn: string; args: Record<string, unknown> } {
  return { fn: on ? "analytics_category_aggregate" : "store_category_aggregate", args: { p_store_id: storeId, p_from: from, p_to: to } };
}
export function analyticsHourlyRpcOf(on: boolean, storeId: string | null, from: string, to: string): { fn: string; args: Record<string, unknown> } {
  return on
    ? { fn: "analytics_hourly_aggregate", args: { p_store_id: storeId, p_from: from, p_to: to } }
    : { fn: "store_hourly_aggregate", args: { p_store_id: storeId, p_from: from, p_to: to, p_customer_id: null } };
}
