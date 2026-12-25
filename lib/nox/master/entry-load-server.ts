// ★設定の入口の便（紙の 2・3）: 入口の 2 行目に使う物をサーバーで読む（読むだけ・今の役の RLS のまま・同時に読む）。
//   1 つが読めなくても入口は止めない＝その行の字を出さないだけ。LINE の鍵・位置の値などは画面へ渡さない（渡すのは entryValuesOf の字だけ）。
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BusinessHourRow } from "@/lib/nox/business-hours";
import { bizDateOf } from "@/lib/nox/biz-date";
import type { EntryRaw } from "./entry-values";

const STORE_COLS = "name, settings_json, set_min, set_fee, ext_min, ext_fee, time_mode, hon_fee, jonai_fee, dohan_fee, service_rate, card_tax_rate, round_unit, round_mode, price_display, business_tax_status, invoice_status, payment_methods, receivable_policy, punch_methods, punch_restrict_mode, punch_lat, punch_lng, punch_round_unit, punch_round_mode, pay_day, use_vip, use_counter";
/** 猶予の行が無い店の値＝打刻の照合が使う初めの値と同じ（10・30・90） */
const GRACE_DEFAULT = { late_grace_min: 10, early_grace_min: 30, over_grace_min: 90 };

type Res = { data: unknown; error: unknown; count?: number | null };
const run = async <T,>(q: PromiseLike<unknown>, pick: (r: Res) => T): Promise<T | undefined> => {
  try { const r = (await q) as Res; return r.error ? undefined : pick(r); } catch { return undefined; }
};

export async function loadEntryRaw(sb: SupabaseClient, storeId: string, a: { owner: boolean; supportOn: boolean }): Promise<EntryRaw> {
  const countOf = (table: string) => sb.from(table).select("id", { count: "exact", head: true }).eq("store_id", storeId);
  const n = (r: Res) => r.count ?? undefined;
  const store = await run(sb.from("stores").select(STORE_COLS).eq("id", storeId).maybeSingle(), (r) => (r.data ?? undefined) as Record<string, unknown> | undefined);
  const cut = (store?.settings_json as Record<string, unknown> | null | undefined)?.biz_cutoff_hm;
  const today = bizDateOf(new Date().toISOString(), typeof cut === "string" && cut ? cut : "06:00");
  const deadline = async () => {
    const on = await run(sb.rpc("flag_enabled", { p_key: "staff_shift", p_store_id: storeId }), (r) => r.data === true);
    if (on === undefined) return undefined;
    if (!on) return null;
    return run(sb.from("staff_shift_deadlines").select("days_before, deadline_hm").eq("store_id", storeId).lte("effective_from", today).order("effective_from", { ascending: false }).limit(1).maybeSingle(),
      (r) => (r.data ?? null) as EntryRaw["staffDeadline"]);
  };
  const [lineOn, hours, seats, printerOn, products, categories, rules, staffDeadline, penalty, plans, referrers, customBacks, deductions, supportUntil] = await Promise.all([
    run(sb.from("stores").select("line_config").eq("id", storeId).maybeSingle(), (r) => Object.values(((r.data as { line_config?: Record<string, unknown> | null } | null)?.line_config ?? {})).some((v) => typeof v === "string" && v !== "")),
    run(sb.from("store_business_hours").select("dow, is_closed, open_hm, close_hm").eq("store_id", storeId), (r) => (r.data ?? []) as BusinessHourRow[]),
    run(sb.from("seats").select("kind").eq("store_id", storeId).eq("is_active", true), (r) => (r.data ?? []) as { kind: string | null }[]),
    run(sb.rpc("get_printer_config", { p_store_id: storeId }), (r) => (r.data as { printer_enabled?: boolean } | null)?.printer_enabled === true),
    run(countOf("products").eq("is_active", true), n),
    run(countOf("product_categories").eq("is_active", true), n),
    run(sb.from("pricing_rules").select("is_active").eq("store_id", storeId).neq("fee_kind", "ext_shimei"), (r) => (r.data ?? []) as { is_active: boolean }[]), // 延長指名の 1 行は数えない
    deadline(),
    run(sb.from("penalty_config").select("late_grace_min, early_grace_min, over_grace_min").eq("store_id", storeId).maybeSingle(), (r) => (r.data ?? GRACE_DEFAULT) as EntryRaw["penalty"]),
    run(countOf("comp_plans").eq("is_active", true), n),
    run(countOf("referrers").eq("is_active", true), n),
    run(countOf("custom_back_defs").eq("is_active", true), n),
    run(sb.from("deductions").select("is_active").eq("store_id", storeId), (r) => (r.data ?? []) as { is_active: boolean }[]),
    a.owner && a.supportOn
      ? run(sb.from("ops_support_grants").select("expires_at").is("revoked_at", null).gt("expires_at", new Date().toISOString()).order("expires_at", { ascending: false }).limit(1).maybeSingle(), (r) => ((r.data as { expires_at?: string } | null)?.expires_at ?? null))
      : Promise.resolve(undefined),
  ]);
  return { store: store ? { ...store, line_on: lineOn } : undefined, hours, seats, printerOn, products, categories, rules, staffDeadline, penalty, plans, referrers, customBacks, deductions, supportUntil };
}
