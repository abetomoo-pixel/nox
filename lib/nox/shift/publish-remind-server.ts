// ★裁定577 Q1（束 H 版 2・Agoora 12/7 夜「推奨の側」）: ホームの赤い帯と左のナビの「シフト」の赤い点＝店の、一度も公開していない期間の帯と警告（server 専用・layout と dashboard から呼ぶ）。
//   読むのは RLS の SELECT だけ（shift_periods と shifts＝店長以上は店の行が見える）。期間ごとに、その期間の確定と確認待ちの数を読む（画面の月の読み込みに依らない）。
//   読めない時は空（帯も点も出さない＝今のまま）。判定は publish-remind.ts の publishRemindsOf と同じ式。
import type { SupabaseClient } from "@supabase/supabase-js";
import { bizDateOf } from "../biz-date";
import { publishRemindsOf, type PublishRemind } from "./publish-remind";
import type { PeriodLike } from "./period-stage";

export async function publishRemindsServerOf(supabase: SupabaseClient, storeId: string | null | undefined, cutoffHm: string): Promise<PublishRemind[]> {
  if (!storeId) return [];
  try {
    const today = bizDateOf(new Date().toISOString(), cutoffHm);
    const { data: ps } = await supabase.from("shift_periods").select("id, start_date, end_date, wish_deadline, status, first_published_at")
      .eq("store_id", storeId).is("first_published_at", null).neq("status", "published").gte("end_date", today).order("start_date").limit(20);
    const periods = (ps ?? []) as PeriodLike[];
    if (periods.length === 0) return [];
    const from = periods[0].start_date, to = periods.reduce((m, p) => (p.end_date > m ? p.end_date : m), periods[0].end_date);
    const { data: ss } = await supabase.from("shifts").select("date, status").eq("store_id", storeId).in("status", ["confirmed", "proposed"]).gte("date", from).lte("date", to).limit(5000);
    return publishRemindsOf(periods, (ss ?? []) as { date: string; status: string }[], today);
  } catch {
    return [];
  }
}
