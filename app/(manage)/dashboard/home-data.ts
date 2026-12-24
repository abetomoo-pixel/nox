// ★ホームの便（相談役 12/24 17:35）: 店長・経営者のホームが読む物（1 店ぶん）。全部 SELECT と読むだけの関数＝書込なし。
//   経営者だけの物（前月同期・人件費率・売掛・先月の支払い）は isOwner の時だけ読む＝店長の端末には数が届かない（Agoora 12/24 の 8）。
import type { SupabaseClient } from "@supabase/supabase-js";
import { bizDateRange } from "@/lib/nox/biz-date";
import { monthLastDayOf } from "@/lib/nox/month";
import { prevMonthOf } from "@/lib/nox/analytics/compare";
import { finalRunOf, laborCostOf, type LaborCost, type LaborRun, type LaborSlip } from "@/lib/nox/payroll/labor-cost";
import { payoutOf, type HomeAr, type HomeDaily, type HomeNeed, type HomePayout, type HomeShift } from "@/lib/nox/home/summary";
import type { BusinessHourRow } from "@/lib/nox/business-hours";

export type HomeStore = { id: string; name: string; cutoff: string };
export type HomeAtt = { cast_id: string; status: string; eta: string | null };
export type HomeOwnerData = { prevDaily: HomeDaily[]; labor: LaborCost; ar: HomeAr[]; payout: HomePayout };
export type HomeStoreData = {
  storeId: string; daily: HomeDaily[]; target: number | null;
  payments: { amount: number }[]; openN: number; closedN: number; dohanCasts: string[];
  atts: HomeAtt[]; shifts: HomeShift[]; needs: HomeNeed[];
  hours: BusinessHourRow[]; special: { kind: "closed" | "open"; open_hm: string | null; close_hm: string | null } | null;
  owner: HomeOwnerData | null; errors: string[];
};
const DAILY = "biz_date, cash, card_gross, uri, other, slips, reopened_at, reclosed_at";

export async function loadHomeStore(sb: SupabaseClient, store: HomeStore, bizToday: string, isOwner: boolean): Promise<HomeStoreData> {
  const month = bizToday.slice(0, 7), errors: string[] = [];
  const { startIso, endIso } = bizDateRange(bizToday, store.cutoff);
  const [dr, tg, ck, at, sh, ns, bh, sd, owner] = await Promise.all([
    sb.from("daily_reports").select(DAILY).eq("store_id", store.id).gte("biz_date", `${month}-01`).lte("biz_date", monthLastDayOf(month)).order("biz_date"),
    sb.from("store_sales_targets").select("sales_target").eq("store_id", store.id).eq("period", month).maybeSingle(),
    sb.from("checks").select("id, status").eq("store_id", store.id).in("status", ["open", "closed"]).gte("started_at", startIso).lt("started_at", endIso),
    sb.from("attendance").select("cast_id, status, eta").eq("store_id", store.id).eq("date", bizToday),
    sb.from("shifts").select("cast_id, start_hm, end_hm, status").eq("store_id", store.id).eq("date", bizToday),
    sb.from("staffing_needs").select("dow, required, from_min, to_min").eq("store_id", store.id),
    sb.from("store_business_hours").select("dow, is_closed, open_hm, close_hm").eq("store_id", store.id),
    sb.from("store_special_days").select("kind, open_hm, close_hm").eq("store_id", store.id).eq("day", bizToday).maybeSingle(),
    isOwner ? loadOwner(sb, store.id, month, errors) : Promise.resolve(null),
  ]);
  for (const r of [dr, tg, ck, at, sh, ns, bh, sd]) if (r.error) errors.push(r.error.message);
  const checks = (ck.data ?? []) as { id: string; status: string }[];
  const closed = checks.filter((c) => c.status === "closed").map((c) => c.id), all = checks.map((c) => c.id);
  const [pays, noms] = await Promise.all([
    closed.length ? sb.from("payments").select("amount").in("check_id", closed) : Promise.resolve({ data: [], error: null }),
    all.length ? sb.from("check_nominations").select("cast_id").in("check_id", all).eq("is_dohan", true) : Promise.resolve({ data: [], error: null }), // ★r3 337 と同じ数え方＝営業中と会計済みの伝票の、同伴のキャストの人数
  ]);
  for (const r of [pays, noms]) if (r.error) errors.push(r.error.message);
  return {
    storeId: store.id, daily: (dr.data ?? []) as HomeDaily[], target: (tg.data?.sales_target as number | undefined) ?? null,
    payments: (pays.data ?? []) as { amount: number }[], openN: all.length - closed.length, closedN: closed.length,
    dohanCasts: [...new Set(((noms.data ?? []) as { cast_id: string }[]).map((n) => n.cast_id))],
    atts: (at.data ?? []) as HomeAtt[], shifts: (sh.data ?? []) as HomeShift[], needs: (ns.data ?? []) as HomeNeed[],
    hours: (bh.data ?? []) as BusinessHourRow[], special: (sd.data ?? null) as HomeStoreData["special"], owner, errors,
  };
}

async function loadOwner(sb: SupabaseClient, storeId: string, month: string, errors: string[]): Promise<HomeOwnerData> {
  const prev = prevMonthOf(month);
  const [pd, runs, ar] = await Promise.all([
    sb.from("daily_reports").select(DAILY).eq("store_id", storeId).gte("biz_date", `${prev}-01`).lte("biz_date", monthLastDayOf(prev)).order("biz_date"),
    sb.from("payroll_runs").select("id, status, period").eq("store_id", storeId).in("period", [month, prev]),
    sb.from("receivables").select("customer_id, amount, deducted_amount, collected_amount").eq("store_id", storeId).eq("status", "open"),
  ]);
  const rs = (runs.data ?? []) as (LaborRun & { period: string })[];
  const cur = rs.filter((r) => r.period === month), old = rs.filter((r) => r.period === prev);
  const cf = finalRunOf(cur), of = finalRunOf(old); // 確定した月だけ読む
  const [cs, os, pm] = await Promise.all([
    cf ? sb.from("payslips").select("cast_id, breakdown_json").eq("run_id", cf.id) : Promise.resolve({ data: [], error: null }),
    of ? sb.from("payslips").select("net").eq("run_id", of.id) : Promise.resolve({ data: [], error: null }),
    of ? sb.from("payment_records").select("paid_amount").eq("run_id", of.id) : Promise.resolve({ data: [], error: null }),
  ]);
  for (const r of [pd, runs, ar, cs, os, pm]) if (r.error) errors.push(r.error.message);
  return {
    prevDaily: (pd.data ?? []) as HomeDaily[], labor: laborCostOf(cur, (cs.data ?? []) as LaborSlip[]),
    ar: (ar.data ?? []) as HomeAr[], payout: payoutOf(old, (os.data ?? []) as { net: number }[], (pm.data ?? []) as { paid_amount: number }[]),
  };
}

/** 報酬見込み＝今ある給与の試算（計算は変えない）。★sync:false を必ず付ける＝付けないと下書きの月に繰り越しと不就労控除の行を書く（門 17・414）。押した時だけ呼ぶ */
export async function fetchPayPreview(storeId: string, period: string): Promise<{ castId: string; castName: string; gross: number }[]> {
  const r = await fetch("/api/payroll/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ storeId, period, sync: false }) });
  if (!r.ok) throw new Error(String(r.status));
  const j = (await r.json()) as { rows?: { castId: string; castName: string; breakdown?: { pay?: { gross?: number } } }[] };
  return (j.rows ?? []).map((x) => ({ castId: x.castId, castName: x.castName, gross: Number(x.breakdown?.pay?.gross ?? 0) }));
}
