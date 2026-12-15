// ★門 17（484・9-2／9-3）: 出勤した日（attendedDatesOf）を店×月で読む（読むだけ・書かない）。キャスト一覧・分析・本人のノルマの進みが使う。
//   材料＝確定シフト（shifts の confirmed）・勤怠の記録（attendance）・出勤の打刻（punches の in）＝給与の collect と同じ 3 つ。RLS は呼ぶ人のまま（新しい読みの道は作らない）。
//   打刻の店の予定のある日は、記録と打刻から読む（collect は matchPunches の区分＝同じ決まり：記録が出勤・遅刻・同伴なら数える／当欠・休みなら数えない／無ければ出勤の打刻）。
import type { SupabaseClient } from "@supabase/supabase-js";
import { bizDateOf } from "../biz-date";
import { monthLastDayOf } from "../month"; // ★便 2（x13h(1-2)）
import { punchModeOf } from "../shift/punch-mode";
import { attendDaysFrom, attendedDatesOf } from "./attend-days";

/** 'YYYY-MM' の暦の月（1 日〜末日）で、キャストごとの出勤した日。castId を渡すとその人だけ読む */
export async function loadAttendedDatesByCast(supabase: SupabaseClient, p: { storeId: string; month: string; /** 店の settings_json（undefined＝ここで stores を 1 行読む） */ settings?: Record<string, unknown> | null; castId?: string | null; todayBiz?: string; from?: string; to?: string }): Promise<Map<string, string[]>> {
  const settings = p.settings !== undefined ? p.settings : (((await supabase.from("stores").select("settings_json").eq("id", p.storeId).maybeSingle()).data?.settings_json ?? null) as Record<string, unknown> | null);
  const cutoff = typeof settings?.biz_cutoff_hm === "string" && settings.biz_cutoff_hm ? (settings.biz_cutoff_hm as string) : "06:00";
  const from = p.from ?? `${p.month}-01`;
  const to = p.to ?? monthLastDayOf(p.month); // ★便 2（x13h(1-2)）: 末日は lib/nox/month に寄せる
  const next = new Date(Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)) + 1)).toISOString().slice(0, 10);
  const todayBiz = p.todayBiz ?? bizDateOf(new Date().toISOString(), cutoff);
  let qs = supabase.from("shifts").select("cast_id, date").eq("store_id", p.storeId).eq("status", "confirmed").gte("date", from).lte("date", to);
  let qa = supabase.from("attendance").select("cast_id, date, status").eq("store_id", p.storeId).gte("date", from).lte("date", to);
  let qp = supabase.from("punches").select("cast_id, punched_at").eq("store_id", p.storeId).eq("type", "in").gte("punched_at", `${from}T${cutoff}:00+09:00`).lt("punched_at", `${next}T${cutoff}:00+09:00`);
  if (p.castId) { qs = qs.eq("cast_id", p.castId); qa = qa.eq("cast_id", p.castId); qp = qp.eq("cast_id", p.castId); }
  const [sr, ar, pr] = await Promise.all([qs, qa, qp]);
  const err = sr.error ?? ar.error ?? pr.error;
  if (err) throw new Error(`出勤した日の読み: ${err.message}`);
  const shifts = new Map<string, Set<string>>(), ins = new Map<string, Set<string>>(), atts = new Map<string, Map<string, string>>();
  const put = <V>(mm: Map<string, V>, k: string, mk: () => V): V => mm.get(k) ?? mm.set(k, mk()).get(k)!;
  for (const r of (sr.data ?? []) as { cast_id: string; date: string }[]) put(shifts, r.cast_id, () => new Set<string>()).add(r.date);
  for (const r of (ar.data ?? []) as { cast_id: string; date: string; status: string }[]) put(atts, r.cast_id, () => new Map<string, string>()).set(r.date, r.status);
  for (const r of (pr.data ?? []) as { cast_id: string; punched_at: string }[]) { const d = bizDateOf(r.punched_at, cutoff); if (d >= from && d <= to) put(ins, r.cast_id, () => new Set<string>()).add(d); }
  const mode = punchModeOf(settings ?? null);
  const out = new Map<string, string[]>();
  for (const cid of new Set([...shifts.keys(), ...ins.keys(), ...atts.keys()])) {
    out.set(cid, attendedDatesOf({ days: attendDaysFrom(shifts.get(cid) ?? [], ins.get(cid) ?? [], atts.get(cid) ?? new Map()), punchMode: mode, todayBiz }));
  }
  return out;
}

/** 店×月の出勤実績（人日＝出勤した日の和・人数＝1 日以上のキャスト）＝前の presentDaysOf と同じ形の返り */
export function attendedStatOf(by: ReadonlyMap<string, readonly string[]>): { days: number; casts: number } {
  let days = 0, casts = 0;
  for (const ds of by.values()) { days += ds.length; if (ds.length > 0) casts += 1; }
  return { days, casts };
}

/** ★門 17（夜便 3 決め 4）: その営業日に出勤した人（484 の出勤した日・給与と同じ数え方）＝一括の日払いの候補など */
export function attendedOnOf(by: ReadonlyMap<string, readonly string[]>, bizDate: string): string[] {
  const ids: string[] = [];
  for (const [castId, dates] of by) if (dates.includes(bizDate)) ids.push(castId);
  return ids;
}
