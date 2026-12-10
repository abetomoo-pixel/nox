// ★裁定560（Agoora 2026-11-29・月 2 回払い）: 「前半分の支払い（1〜15 日）」の全員分の表の組み立て（サーバ専用・DB 書込なし）。
//   /api/payroll/first-half（読む route）と /api/payroll/first-half/issue（発行の route が、発行の直前にサーバで計算し直す）が同じ関数＝画面が出す額と、行に残す見込みの額が同じ値になる。
//   材料＝勤怠の表の組み立て（buildKintaiSheet＝給与の下書きと同じ値から「日ごとの算定給与」を作る物）を 1 回呼び、その中の下書きと日別の行を覗き口（opts.tap）で受ける＝別計算を書かない・下書きの計算は 1 回。
//   足す読みは 2 つだけ：出勤区分（出勤回数払いの回数＝collect の attendanceDays と同じ数え方を 1〜15 日で）と、その月の前半分の行（発行済みの印）。
//   ★月 1 回の店（settings_json.pay_split が 'twice' でない・鍵なし）は、店の設定を 1 回読むだけで返る（enabled false）＝下書きも日払いの表も読まない。
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildKintaiSheet, type KintaiTap } from "./kintai-sheet";
import { periodDaysBetween } from "./window";
import { firstHalfEstimateOf, type FirstHalfDay } from "./first-half";
import { firstHalfPayDayOf, firstHalfRangeOf, halfDaysOf, paySplitOf, type FirstHalfIssued, type FirstHalfSheet, type FirstHalfSheetRow } from "./pay-split";
import { ATTENDED_STATUSES } from "./issue-bulk";

type Rec = Record<string, unknown>;
const num = (v: unknown): number => (typeof v === "number" ? v : Number(v ?? 0) || 0);

export async function buildFirstHalfSheet(admin: SupabaseClient, managerClient: SupabaseClient, storeId: string, period: string): Promise<FirstHalfSheet> {
  const { data: st, error: eSt } = await admin.from("stores").select("settings_json").eq("id", storeId).maybeSingle();
  if (eSt) throw new Error(`stores: ${eSt.message}`);
  const settings = ((st?.settings_json ?? null) as Record<string, unknown> | null);
  const off: FirstHalfSheet = { enabled: false, period, storeId, payDay: null, todayBiz: null, finalized: false, periodDays: null, rows: [], blockers: [] };
  if (paySplitOf(settings) !== "twice") return off;

  let tap: KintaiTap | null = null;
  const sheet = await buildKintaiSheet(admin, managerClient, storeId, period, { tap: (x) => { tap = x; } });
  const got = tap as KintaiTap | null;
  if (!got) throw new Error("first-half: 下書きを受け取れませんでした");
  const periodDays = periodDaysBetween(sheet.periodStart, sheet.periodEnd);
  const base = { enabled: true, period, storeId, payDay: firstHalfPayDayOf(settings), todayBiz: sheet.todayBiz, periodDays };
  // 確定済み・支払済みの月は出さない（前半分はその月の差引から引く物＝確定した後に足せない＝関数も 'period closed' で断る）
  if (sheet.finalized) return { ...base, finalized: true, rows: [], blockers: [] };

  const range = firstHalfRangeOf(period);
  const [attR, dpR] = await Promise.all([
    admin.from("attendance").select("cast_id, date, status").eq("store_id", storeId).gte("date", range.from).lte("date", range.to).in("status", [...ATTENDED_STATUSES]),
    admin.from("daily_pays").select("id, cast_id, biz_date, gross, withholding, calc_days, method, note, suggested_gross").eq("store_id", storeId).eq("settle_period", period).eq("purpose", "first_half").is("cancelled_at", null),
  ]);
  if (attR.error) throw new Error(`attendance: ${attR.error.message}`);
  if (dpR.error) throw new Error(`daily_pays: ${dpR.error.message}`);
  const attByCast = new Map<string, string[]>();
  for (const a of (attR.data ?? []) as Rec[]) { const k = a.cast_id as string; (attByCast.get(k) ?? attByCast.set(k, []).get(k)!).push(a.date as string); }
  const issuedByCast = new Map<string, FirstHalfIssued>();
  for (const d of (dpR.data ?? []) as Rec[]) issuedByCast.set(d.cast_id as string, { id: d.id as string, gross: num(d.gross), withholding: num(d.withholding), days: d.calc_days == null ? null : num(d.calc_days), bizDate: String(d.biz_date), method: (d.method as string | null) ?? null, note: (d.note as string | null) ?? null, suggestedGross: d.suggested_gross == null ? null : num(d.suggested_gross) });

  const activeBy = new Map(sheet.casts.map((c) => [c.castId, c.active]));
  const rows: FirstHalfSheetRow[] = got.draft.rows.map((r) => {
    const days: FirstHalfDay[] = (got.dailyRowsByCast.get(r.castId) ?? []).map((d) => ({ bizDate: d.bizDate, backs: d.backs.total, fine: d.fine, ded: d.ded, total: d.total }));
    const e = firstHalfEstimateOf({
      period, days,
      payRule: r.pay.payRule ? { rule: r.pay.payRule.rule, perShiftAmount: r.pay.payRule.perShiftAmount, fixedAmount: r.pay.payRule.fixedAmount, periodDays: r.pay.payRule.periodDays } : null,
      d1: halfDaysOf({ start: r.calcPeriodStart ?? "", end: r.calcPeriodEnd ?? "" }, periodDays).d1, // ★相談役 12/2 13:33: 月給の人の上限の D1
      guaranteeDayPerDay: r.pay.guaranteeDay?.perDay ?? null, // ★相談役 12/2 13:33: 日給の保証の人
      attendedDates: attByCast.get(r.castId) ?? [],
      taxMode: r.taxMode, withholdingKind: r.pay.withholdingKind ?? null, withholdingOverride: r.pay.withholdingOverride ?? null,
      periodDays, // ★裁定571: 額面の見込みには使わない（源泉の見込みを引かなくなった）＝型のために渡すだけ
      alreadyPaid: r.dailyPaidGross, draftNet: r.net,
    });
    return {
      castId: r.castId, castName: r.castName, active: activeBy.get(r.castId) === true /* 勤怠の表から外れた人＝無効の人（表が外すのは無効の人だけ） */, mode: e.mode,
      sumDaily: e.sumDaily, alreadyPaid: e.alreadyPaid, estimate: e.estimate, cap: e.cap, suggested: e.suggested, capped: e.capped,
      // ★裁定571（案 B-1）: 前半分の源泉の日数 D1＝計算期間（入店日・退店日で切った物）のうち 1〜15 日の暦日数（関数も同じ切り方）・源泉の見込みの区分
      d1: halfDaysOf({ start: r.calcPeriodStart ?? "", end: r.calcPeriodEnd ?? "" }, periodDays).d1, whKind: r.pay.withholdingKind ?? null, taxMode: r.taxMode,
      whOverride: typeof r.pay.firstHalf?.overrideTotal === "number" ? r.pay.firstHalf.overrideTotal : typeof r.pay.withholdingOverride === "number" ? r.pay.withholdingOverride : null, // ★裁定572-9: 指定額（月の合計）
      ...(e.mode === "per_shift" ? { shiftCount: e.shiftCount ?? 0, perShiftAmount: e.perShiftAmount ?? 0 } : {}),
      ...(e.mode === "fixed" ? { fixedAmount: e.fixedAmount ?? 0, fixedPeriodDays: e.fixedPeriodDays ?? 0 } : {}),
      ...(e.dayPerDay ? { dayPerDay: e.dayPerDay, dayFloor: e.dayFloor ?? 0, shiftCount: e.shiftCount ?? 0 } : {}),
      issued: issuedByCast.get(r.castId) ?? null,
    };
  }).sort((a, b) => a.castName.localeCompare(b.castName, "ja"));
  return { ...base, finalized: false, rows, blockers: got.draft.blockers.map((b) => ({ castName: b.castName, reason: b.reason })) };
}
