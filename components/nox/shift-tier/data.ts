// ★0292（旧 0221）（起票168・枝 shift-tier-1126・旗 MIG_0292_APPLIED の後ろでだけ呼ぶ）: 出勤の時刻の段の読取と RPC（RLS＝owner／自店 manager・cast と staff は 0 行）。
//   画面（shift-tier-panel・shift-tier-notice）から使う。表の無い本番では旗が false＝呼ばれない。
import type { SupabaseClient } from "@supabase/supabase-js";
import { shiftTierErrJa, tierCycleOf, tierPeriodKeyOf, tierPrevKeyOf, type RealignPreview, type TierAssignment, type TierCycle, type TierRow, type TierRunLike } from "@/lib/nox/shift/tier";
import { bizToday, cutoffHmOf } from "@/lib/nox/jst-today";

export type TierStoreState = {
  cycle: TierCycle; today: string; curKey: string; prevKey: string;
  tiers: TierRow[]; run: (TierRunLike & { id: string }) | null;
  assignments: TierAssignment[]; prevAssignments: TierAssignment[];
  casts: { id: string; name: string }[]; excluded: Set<string>;
};

const ASG_COLS = "cast_id, period_key, tier_id, prev_tier_id, sales, source, reason";

export async function loadTierStore(supabase: SupabaseClient, storeId: string): Promise<TierStoreState> {
  const { data: st } = await supabase.from("stores").select("settings_json").eq("id", storeId).maybeSingle();
  const settings = (st?.settings_json ?? {}) as Record<string, unknown>;
  const cycle = tierCycleOf(settings);
  const today = bizToday(cutoffHmOf(settings));
  const curKey = tierPeriodKeyOf(today, cycle);
  const prevKey = tierPrevKeyOf(curKey);
  const [tiers, run, asg, prev, casts, ex] = await Promise.all([
    supabase.from("shift_tiers").select("id, name, min_sales, shift_start_min, shift_end_min, sort_order, is_active").eq("store_id", storeId),
    supabase.from("shift_tier_runs").select("id, period_key, ran_at, ran_by, detail").eq("store_id", storeId).eq("period_key", curKey).maybeSingle(),
    supabase.from("shift_tier_assignments").select(ASG_COLS).eq("store_id", storeId).eq("period_key", curKey),
    supabase.from("shift_tier_assignments").select(ASG_COLS).eq("store_id", storeId).eq("period_key", prevKey),
    supabase.from("casts").select("id, name").eq("store_id", storeId).eq("is_active", true).order("name"),
    supabase.from("shift_tier_exclusions").select("cast_id").eq("store_id", storeId),
  ]);
  return {
    cycle, today, curKey, prevKey,
    tiers: (tiers.data ?? []) as TierRow[],
    run: (run.data ?? null) as (TierRunLike & { id: string }) | null,
    assignments: (asg.data ?? []) as TierAssignment[],
    prevAssignments: (prev.data ?? []) as TierAssignment[],
    casts: (casts.data ?? []) as { id: string; name: string }[],
    excluded: new Set(((ex.data ?? []) as { cast_id: string }[]).map((x) => x.cast_id)),
  };
}

const errOf = (e: { message: string } | null) => (e ? shiftTierErrJa(e.message) : null);

export const tierRpc = {
  save: async (s: SupabaseClient, storeId: string, d: { id: string | null; name: string; minSales: number; start: number; end: number; sort: number }) =>
    errOf((await s.rpc("shift_tier_set", { p_id: d.id, p_store_id: d.id ? null : storeId, p_name: d.name, p_min_sales: d.minSales, p_start_min: d.start, p_end_min: d.end, p_sort: d.sort, p_is_active: true /* 原則 7：明示値 */ })).error),
  remove: async (s: SupabaseClient, id: string) => errOf((await s.rpc("shift_tier_remove", { p_id: id })).error),
  assign: async (s: SupabaseClient, castId: string, periodKey: string, tierId: string, reason: string) =>
    errOf((await s.rpc("shift_tier_assign", { p_cast_id: castId, p_period_key: periodKey, p_tier_id: tierId, p_reason: reason.trim() || null })).error),
  exclude: async (s: SupabaseClient, castId: string, excluded: boolean) => errOf((await s.rpc("shift_tier_exclude_set", { p_cast_id: castId, p_excluded: excluded, p_reason: null })).error),
  runNow: async (s: SupabaseClient, storeId: string) => errOf((await s.rpc("shift_tier_run_now", { p_store_id: storeId })).error),
  preview: async (s: SupabaseClient, storeId: string, periodKey: string): Promise<RealignPreview | { err: string }> => {
    const { data, error } = await s.rpc("shift_tier_realign_preview", { p_store_id: storeId, p_period_key: periodKey });
    return error ? { err: shiftTierErrJa(error.message) } : (data as RealignPreview);
  },
  realign: async (s: SupabaseClient, storeId: string, periodKey: string, expected: number): Promise<{ n: number } | { err: string }> => {
    const { data, error } = await s.rpc("shift_tier_realign", { p_store_id: storeId, p_period_key: periodKey, p_expected: expected });
    return error ? { err: shiftTierErrJa(error.message) } : { n: Number(data ?? 0) };
  },
};
