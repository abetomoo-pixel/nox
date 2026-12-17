// ★便 11 紙 B（顧客の期間の切り替え・相談役 12/17 15:09 の 3 の B・15:33 の 3）: 顧客の一覧の期間（直近 3 か月・直近 1 年・累計）の純関数。
//   数は DB の関数 customer_list_summary（mig 0354 の p_period・戻りの period_visits・period_spend）が出す＝ここは選び・並び・字だけ。
//   離反（churn_tier）・新規／リピートの絞り込み・上の 4 枚は全期間の列（visits・last_visit）のまま＝ここで使わない。
//   DB と通信を持たない（client の束に入る）。
export type CustPeriod = "3m" | "1y" | "all";
export const CUST_PERIODS: readonly (readonly [CustPeriod, string])[] = [["3m", "直近 3 か月"], ["1y", "直近 1 年"], ["all", "累計"]];
export const CUST_PERIOD_DEFAULT: CustPeriod = "3m";

/** 頁を開いた時は直近 3 か月（決め 5）。同じ頁の中では URL の ?period= で持つ */
export const custPeriodFromSearch = (search: string | null | undefined): CustPeriod => {
  const v = new URLSearchParams(search ?? "").get("period");
  return v === "3m" || v === "1y" || v === "all" ? v : CUST_PERIOD_DEFAULT;
};

/** 行の頭の短い字（「3 か月 ¥12,000」） */
export const custPeriodShortOf = (p: CustPeriod): string => (p === "3m" ? "3 か月" : p === "1y" ? "1 年" : "累計");

/** お客様の窓の 3 つの見出し。累計の時は今の字のまま（利用額は渡された字＝totalSpendLabelOf） */
export const custStatLabelsOf = (p: CustPeriod, allSpendLabel: string): { visits: string; spend: string; avg: string } => {
  if (p === "all") return { visits: "来店", spend: allSpendLabel, avg: "平均会計" };
  const w = p === "3m" ? "直近 3 か月" : "直近 1 年";
  return { visits: `来店（${w}）`, spend: `利用額（${w}・人数で等分）`, avg: `平均会計（${w}）` };
};

type SortRow = { period_spend: number; last_visit: string | null };
/** 並び（決め 1）：期間の金額の多い順・同じ時は最終来店の新しい順（来店なしは後ろ）。累計の時も金額の多い順 */
export const custPeriodSort = <T extends SortRow>(rows: readonly T[]): T[] =>
  [...rows].sort((a, b) => (b.period_spend - a.period_spend) || ((b.last_visit ? Date.parse(b.last_visit) : -Infinity) - (a.last_visit ? Date.parse(a.last_visit) : -Infinity)) || 0);
