"use client";
// ★まとめて入れて外す（相談役 12/17 18:11 の 3）: シフト配置の表（1 週）が読む物（読むだけ・RLS＝店長以上とシフト ON のスタッフ）。
//   shift-board.tsx の load（基本の働き方・ランクの既定・営業時間・特別日）と同じ読み方を 1 週に絞った写し。
//   印は 0355 の shift_plan_marks（店の側だけが読む）・出勤不可は cast_unavailable_list（人ごとの RPC＝day-add-panel と同じ）。
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { mig0201dOn, mig0208On, mig0293On } from "@/lib/nox/rules-0175/flag";
import { shiftWindowRowsOf, type BusinessHourRow } from "@/lib/nox/business-hours";
import { bhRowsForDayOf, type ShiftSpecialDay } from "@/lib/nox/shift/special-day";
import type { AvailTime } from "@/lib/nox/shift/half-hour";
import type { PlanAvail, PlanMarkRow, PlanShiftRow, PlanWishRow } from "@/lib/nox/shift/plan";
import { normAxesOf, normTargetsOf, resolveNormTargetsOf } from "@/lib/nox/store/norm-axes";
import { monthLastOf, planIdForMonthOf, type PlanPeriodRow } from "@/lib/nox/shift/plan-v6";
import type { NeedOverrideRow } from "@/lib/nox/shift/need-day";

export type PlanData = {
  /** ★12/25: 読んだ範囲（月をめくった直後は、前の範囲のまま＝読み終わるまで押せない） */
  range: { from: string; to: string };
  shifts: PlanShiftRow[];
  wishes: PlanWishRow[];
  marks: PlanMarkRow[];
  needs: { dow: number; required: number }[];
  closedDows: Set<number>;
  specials: ShiftSpecialDay[];
  bhRows: BusinessHourRow[];
  availByCast: Record<string, Partial<Record<number, PlanAvail>>>;
  availTimeByCast: Record<string, Partial<Record<number, AvailTime>>>;
  rankTimeByCast: Record<string, AvailTime>;
  unavailByCast: Record<string, Set<string>>;
  /** ★シフトの便 2（v6）: 募集の期間（shift_periods・読むだけ）と、その中の取り下げでない希望の日（未提出の赤） */
  periods: PlanPeriodRow[];
  wishDates: { cast_id: string; date: string }[];
  /** ★シフトの便 2（v6 の G）: 人ごとのその月の出勤ノルマ（日）。読めない時（店長未満）は null＝右端の列を出さない */
  normDays: Record<string, number | null> | null;
  /** ★シフトの便 3（5 の日ごとの必要人数）: 0351 の日ごとの上書き（読めない時は空＝曜日の行だけ＝今と同じ） */
  overrides: NeedOverrideRow[];
};

/** その日の営業時間（[開店, 閉店]＝閉店が開店以下なら 24 時を超える形）。day-add-panel の hoursOf と同じ式＋特別日 */
export function planHoursOf(date: string, bhRows: readonly BusinessHourRow[], specials: readonly ShiftSpecialDay[]): [string, string] | null {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return null;
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const row = bhRowsForDayOf(date, bhRows as BusinessHourRow[], specials).find((r) => r.dow === dow);
  if (!row || row.is_closed || !row.open_hm || !row.close_hm) return null;
  const o = row.open_hm.slice(0, 5), c = row.close_hm.slice(0, 5);
  const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
  const cm = toMin(c) <= toMin(o) ? toMin(c) + 1440 : toMin(c);
  return [o, `${String(Math.floor(cm / 60)).padStart(2, "0")}:${String(cm % 60).padStart(2, "0")}`];
}

/** 出勤ノルマ（日）を人ごとに（読むだけ・オーナーと店長だけが読める表）。読めない時は null */
export async function loadNormDays(storeId: string, castIds: readonly string[], normMonth: string, bizToday: string): Promise<PlanData["normDays"]> {
  const supabase = createClient();
  let normDays: PlanData["normDays"] = null;
  const [st, cp, pl, cn] = await Promise.all([
    supabase.from("stores").select("settings_json").eq("id", storeId).maybeSingle(),
    supabase.from("cast_plan").select("cast_id, plan_id, valid_from, valid_to").eq("store_id", storeId).limit(3000),
    supabase.from("comp_plans").select("id, norm_days_target").eq("store_id", storeId).limit(500),
    supabase.from("cast_norms").select("cast_id, days_target").eq("store_id", storeId).eq("period", normMonth).limit(3000),
  ]);
  if (!st.error && !cp.error && !pl.error && !cn.error) {
    const axes = normAxesOf((st.data as { settings_json?: unknown } | null)?.settings_json);
    const at = bizToday && bizToday.startsWith(normMonth) ? bizToday : monthLastOf(`${normMonth}-01`);
    const planRows = (cp.data ?? []) as { cast_id: string; plan_id: string; valid_from: string | null; valid_to: string | null }[];
    const planById = new Map(((pl.data ?? []) as { id: string; norm_days_target: number | null }[]).map((p) => [p.id, p]));
    const normByCast = new Map(((cn.data ?? []) as { cast_id: string; days_target: number | null }[]).map((n) => [n.cast_id, n.days_target]));
    normDays = {};
    for (const id of castIds) {
      if (!axes.days) { normDays[id] = null; continue; }
      const pid = planIdForMonthOf(planRows, id, at);
      const v = resolveNormTargetsOf(normTargetsOf(pid ? planById.get(pid) ?? null : null), { days: normByCast.get(id) ?? 0 }, axes).value.days;
      normDays[id] = typeof v === "number" && v > 0 ? v : null;
    }
  }
  return normDays;
}

export function usePlanData(storeId: string, castIds: readonly string[], from: string, to: string, normMonth: string | null = null /* ★シフトの便 2: 右端のノルマの月（owner／manager の時だけ渡す） */, bizToday = ""): { data: PlanData | null; err: string | null; reload: () => Promise<void>; loading: boolean } {
  const [data, setData] = useState<PlanData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false); // ★シフトの便 3（5）: 読み込み中は送りを押せない（plan-board が見る）
  const seq = useRef(0); // ★シフトの便 3（5）: 読み直しの番号＝後から来た古い答えを使わない
  const castKey = castIds.join(",");
  const reload = useCallback(async () => {
    if (!storeId || !from || !to) return;
    const my = ++seq.current;
    const stale = () => my !== seq.current;
    setLoading(true);
    try {
    const supabase = createClient();
    const [ss, ws, mk, ns, bh, sd, av, cu, mu] = await Promise.all([
      supabase.from("shifts").select("id, cast_id, date, start_hm, end_hm, status, wish_id").eq("store_id", storeId).gte("date", from).lte("date", to).in("status", ["planned", "proposed", "confirmed"]).order("date").limit(3000),
      supabase.from("shift_wishes").select("id, cast_id, date, start_hm, end_hm, status, kind").eq("store_id", storeId).gte("date", from).lte("date", to).in("status", ["pending", "accepted", "rejected"]).order("date").limit(3000) /* ★便 C の w（12/21）: 見送った出勤の希望も読む＝「希」の印だけに使う（マスの希望・入口・確定の見送りは今までどおり pending／accepted で絞る） */,
      supabase.from("shift_plan_marks").select("cast_id, date, mark, origin, start_hm, end_hm").eq("store_id", storeId).gte("date", from).lte("date", to).limit(3000),
      supabase.from("staffing_needs").select("dow, required").eq("store_id", storeId),
      supabase.from("store_business_hours").select(mig0293On() ? "dow, is_closed, open_hm, close_hm, shift_start_hm, shift_end_hm" : "dow, is_closed, open_hm, close_hm").eq("store_id", storeId),
      supabase.from("store_special_days").select(mig0201dOn() ? "day, kind, price_dow, open_hm, close_hm" : "day, kind, open_hm, close_hm").eq("store_id", storeId).gte("day", from).lte("day", to),
      supabase.from("availability").select("membership_id, cast_id, dow, avail, from_min, to_min").eq("store_id", storeId),
      supabase.from("casts").select("id, user_id, rank_id").eq("store_id", storeId),
      supabase.from("memberships").select("id, user_id").eq("store_id", storeId),
    ]);
    const e = ss.error ?? ws.error ?? mk.error ?? ns.error ?? bh.error;
    if (stale()) return;
    if (e) { setErr(e.message); return; }
    // 基本の働き方（shift-board.tsx の load と同じ写し方＝membership_id → casts.user_id → cast_id）
    const castRows = (cu.data ?? []) as { id: string; user_id: string | null; rank_id: string | null }[];
    const castByUser = new Map(castRows.filter((c) => !!c.user_id).map((c) => [c.user_id as string, c.id]));
    const castByMem = new Map(((mu.data ?? []) as { id: string; user_id: string }[]).map((m) => [m.id, castByUser.get(m.user_id) ?? null]));
    const availByCast: PlanData["availByCast"] = {};
    const availTimeByCast: PlanData["availTimeByCast"] = {};
    for (const r of (av.data ?? []) as { membership_id: string | null; cast_id: string | null; dow: number; avail: PlanAvail; from_min: number | null; to_min: number | null }[]) {
      const cid = r.cast_id ?? (r.membership_id ? castByMem.get(r.membership_id) ?? null : null);
      if (!cid) continue;
      (availByCast[cid] ??= {})[r.dow] = r.avail;
      if (r.avail !== "ng" && r.from_min !== null && r.to_min !== null) (availTimeByCast[cid] ??= {})[r.dow] = { from: r.from_min, to: r.to_min };
    }
    const rankTimeByCast: PlanData["rankTimeByCast"] = {};
    if (mig0208On()) {
      const { data: rk } = await supabase.from("cast_ranks").select("id, shift_start_min, shift_end_min").eq("store_id", storeId);
      const timeOf = new Map(((rk ?? []) as { id: string; shift_start_min: number | null; shift_end_min: number | null }[]).filter((r) => r.shift_start_min !== null && r.shift_end_min !== null).map((r) => [r.id, { from: r.shift_start_min as number, to: r.shift_end_min as number }]));
      for (const c of castRows) { const t0 = c.rank_id ? timeOf.get(c.rank_id) : undefined; if (t0) rankTimeByCast[c.id] = t0; }
    }
    const unavailByCast: PlanData["unavailByCast"] = {};
    const ids = castKey ? castKey.split(",") : [];
    const us = await Promise.all(ids.map((id) => supabase.rpc("cast_unavailable_list", { p_cast_id: id, p_from: from, p_to: to })));
    us.forEach((r, i) => { const rows = (r.error ? [] : (r.data ?? [])) as { date: string }[]; if (rows.length) unavailByCast[ids[i]] = new Set(rows.map((x) => String(x.date).slice(0, 10))); });
    // ★シフトの便 2（v6）: 募集の期間（表示の範囲に重なる物）と、その中の希望の日（取り下げを除く）
    const { data: pr } = await supabase.from("shift_periods").select("start_date, end_date, status").eq("store_id", storeId).lte("start_date", to).gte("end_date", from).order("start_date").limit(50);
    const periods = ((pr ?? []) as PlanPeriodRow[]);
    let wishDates: PlanData["wishDates"] = [];
    if (periods.length) {
      const pa = periods.reduce((m, p) => (p.start_date < m ? p.start_date : m), periods[0].start_date), pb = periods.reduce((m, p) => (p.end_date > m ? p.end_date : m), periods[0].end_date);
      const { data: wd } = await supabase.from("shift_wishes").select("cast_id, date").eq("store_id", storeId).gte("date", pa).lte("date", pb).neq("status", "withdrawn").limit(5000);
      wishDates = ((wd ?? []) as { cast_id: string; date: string }[]).map((w) => ({ cast_id: w.cast_id, date: String(w.date).slice(0, 10) }));
    }
    // ★シフトの便 2（v6 の G）: 出勤ノルマ（日）＝/api/mine/norm-progress と同じ解決（cast_norms の当月の非 0 ＞ プランの既定）・店が出勤日数の軸を採っていなければ全員 null。owner／manager の RLS で読む（route も mig も使わない）
    const normDays: PlanData["normDays"] = normMonth ? await loadNormDays(storeId, castKey ? castKey.split(",") : [], normMonth, bizToday) : null; // ★便 4 の 2: 確定シフトの「人ごと」と同じ読み（下の関数へ出した・中身は同じ）
    const bhRaw = (bh.data ?? []) as unknown as BusinessHourRow[];
    // ★シフトの便 3（5）: 日ごとの必要人数（0351・本番に当たっている）。読めない時は空＝曜日の行だけ
    const { data: ovs, error: ovErr } = await supabase.from("staffing_need_overrides").select("date, from_min, to_min, required").eq("store_id", storeId).gte("date", from).lte("date", to).limit(3000);
    if (stale()) return;
    setErr(null);
    setData({
      range: { from, to },
      shifts: (ss.data ?? []) as PlanShiftRow[],
      wishes: (ws.data ?? []) as PlanWishRow[],
      marks: (mk.data ?? []) as PlanMarkRow[],
      needs: (ns.data ?? []) as { dow: number; required: number }[],
      closedDows: new Set(bhRaw.filter((r) => r.is_closed).map((r) => r.dow)),
      specials: (sd.error ? [] : (sd.data ?? [])) as unknown as ShiftSpecialDay[],
      bhRows: mig0293On() ? shiftWindowRowsOf(bhRaw) : bhRaw,
      availByCast, availTimeByCast, rankTimeByCast, unavailByCast, periods, wishDates, normDays,
      overrides: ovErr ? [] : ((ovs ?? []) as NeedOverrideRow[]).map((o) => ({ ...o, date: String(o.date).slice(0, 10) })),
    });
    } finally { if (!stale()) setLoading(false); }
  }, [storeId, from, to, castKey, normMonth, bizToday]);
  useEffect(() => { void reload(); }, [reload]);
  return { data, err, reload, loading };
}
