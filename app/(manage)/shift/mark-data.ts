"use client";
// ★シフトの組み方の便（Agoora 12/17・相談役 12/17 13:31 の 3）: 印刷の頁と○×の反映の段が読む物（読むだけ・RLS＝店長以上とシフト ON のスタッフ＝shifts／shift_wishes の SELECT は cast 以外が店の行を読める）。
//   新しい RPC は無い。期間は 62 日まで（lib/nox/shift/mark.ts の markRangeFromSearch）。
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { MarkShiftRow, MarkWishRow } from "@/lib/nox/shift/mark";
import type { ShiftSpecialDay } from "@/lib/nox/shift/special-day";

export type MarkData = {
  shifts: MarkShiftRow[];
  wishes: MarkWishRow[];
  needs: { dow: number; required: number }[];
  closedDows: Set<number>;
  specials: ShiftSpecialDay[];
};

export function useMarkData(storeId: string, from: string, to: string): { data: MarkData | null; err: string | null; reload: () => Promise<void> } {
  const [data, setData] = useState<MarkData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!storeId || !from || !to) return;
    const supabase = createClient();
    const [ss, ws, ns, bh, sd] = await Promise.all([
      supabase.from("shifts").select("id, cast_id, date, start_hm, end_hm, status, wish_id").eq("store_id", storeId).gte("date", from).lte("date", to).in("status", ["planned", "proposed", "confirmed"]).order("date").limit(3000),
      supabase.from("shift_wishes").select("id, cast_id, date, start_hm, end_hm, status, kind").eq("store_id", storeId).gte("date", from).lte("date", to).eq("status", "pending").order("date").limit(3000),
      supabase.from("staffing_needs").select("dow, required").eq("store_id", storeId),
      supabase.from("store_business_hours").select("dow, is_closed").eq("store_id", storeId),
      supabase.from("store_special_days").select("day, kind, price_dow").eq("store_id", storeId).gte("day", from).lte("day", to),
    ]);
    const e = ss.error ?? ws.error ?? ns.error ?? bh.error;
    if (e) { setErr(e.message); return; }
    setErr(null);
    setData({
      shifts: (ss.data ?? []) as MarkShiftRow[],
      wishes: (ws.data ?? []) as MarkWishRow[],
      needs: (ns.data ?? []) as { dow: number; required: number }[],
      closedDows: new Set(((bh.data ?? []) as { dow: number; is_closed: boolean }[]).filter((r) => r.is_closed).map((r) => r.dow)),
      specials: (sd.error ? [] : (sd.data ?? [])) as ShiftSpecialDay[],
    });
  }, [storeId, from, to]);
  useEffect(() => { void reload(); }, [reload]);
  return { data, err, reload };
}
