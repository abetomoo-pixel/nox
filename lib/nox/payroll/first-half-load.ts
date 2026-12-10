// ★裁定571（案 B-1・2026-12-02）: 給与の計算のための「前半分の支払い」の読み（サーバ専用・DB 書込なし）。
//   その月の前半分の行（daily_pays の purpose 'first_half'・取消でない・控除する月＝その月）を人ごとに合計して返す＝額面 P1・源泉 W1・D1（calc_days）。どれも行の値（発行の時に決まった値・ここでは計算し直さない）。
//   core（computePayrollDraft）が、月 2 回の店（masters.paySplit === 'twice'）のときだけ呼ぶ＝月 1 回の店は日払いの表の新しい列（purpose・calc_days）を読まない。
//   1 人 1 か月 1 行（部分一意の索引 daily_pays_first_half_one）なので、和＝その 1 行。
import type { SupabaseClient } from "@supabase/supabase-js";

export type FirstHalfRowSum = { gross: number; withholding: number; days: number };
export async function loadFirstHalfRows(admin: SupabaseClient, storeId: string, period: string): Promise<Map<string, FirstHalfRowSum>> {
  const out = new Map<string, FirstHalfRowSum>();
  const { data, error } = await admin.from("daily_pays").select("cast_id, gross, withholding, calc_days").eq("store_id", storeId).eq("settle_period", period).eq("purpose", "first_half").is("cancelled_at", null);
  if (error) throw new Error(`daily_pays(前半分): ${error.message}`);
  for (const r of (data ?? []) as { cast_id: string; gross: number; withholding: number; calc_days: number | null }[]) {
    const cur = out.get(r.cast_id) ?? { gross: 0, withholding: 0, days: 0 };
    cur.gross += r.gross; cur.withholding += r.withholding; cur.days = Math.max(cur.days, r.calc_days ?? 0);
    out.set(r.cast_id, cur);
  }
  return out;
}
