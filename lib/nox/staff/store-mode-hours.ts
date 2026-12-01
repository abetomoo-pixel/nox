// ★#273（裁定511-15・相談役 11/26・R05）: 打刻しない店（settings_json.punch_mode 'store'）のスタッフの時間＝スタッフの確定シフトから作る純関数（DB を知らない）。
//   キャストの規則（lib/nox/payroll/collect.ts の punch_mode 'store' の分岐）と同じ形：
//   ・今日（営業日）までの確定シフト（staff_shifts.status 'confirmed'）の日で、打刻（店の「＋ 日を追加・修正」の差し替えを含む）の時間が 0 の日＝確定シフトの長さ。
//   ・打刻の時間がある日＝打刻のまま（店の修正が勝つ）。当欠（staff_attendance_days.status 'absent'）の日＝0。未来の日＝数えない。同じ日に 2 枠あれば足す。
//   ・丸め・休憩（0213／0214）はシフトの時間には当てない（キャストの打刻しない店と同じ）。
//   月の確定（staff_attendance_confirm）は画面が送る minutes を時給×実働で検算するだけ＝DB は変えない。
//   ★v2（相談役 11/29 17:30）: シフトの長さ＝時刻の決まりの正本（lib/nox/shift-time.ts の spanMinutes）で数える。
//   ・日をまたぐ枠は、終了を営業日の 0〜47 時（「26:00」＝翌 2 時）で持つ（表の柵 staff_shifts_hm_order＝end_hm > start_hm・本番の確定の行は全部この形）＝19:00–26:00 は 420 分・20:00–29:00 は 540 分。
//   ・営業日（biz_date）の 1 日に丸ごと入れる（日付の変わり目・月の末日で割らない＝11/30 の 19:00–26:00 は 11 月の 420 分）。
//   ・「終了が開始以下」は表の柵で入らないが、もし来ても 0 分にしない：終了が開始より前（「19:00–02:00」の形）＝翌日の時刻として読む（＋24 時間＝「26:00」の形と同じ 420 分）。
//     終了＝開始（長さの無い枠）＝日として作らない（0 分の出勤日を作らない）。
import { spanMinutes } from "../shift-time";
import type { AttendanceDayRow } from "../payroll/attendance-sheet";
import type { StaffDayHours } from "./pay";

export type StaffShiftRow = { staff_id: string; store_id: string; biz_date: string; start_hm: string; end_hm: string; status: string };
/** シフトから作った日だけ fromShift（表示・突合用。打刻の日はキーなし＝今と同じ形） */
export type StaffStoreModeDay = StaffDayHours & { fromShift?: true };

/** 1 枠の長さ（分）＝spanMinutes（正本）：19:00–26:00＝420・20:00–29:00＝540・終了が開始より前（19:00–02:00 の形）は翌日の時刻として読む＝420（0 分にしない）・終了＝開始だけ 0 */
export const staffShiftSpanMinOf = (s: { start_hm: string; end_hm: string }): number => spanMinutes(s.start_hm, s.end_hm);

/** 1 人の確定シフト → 営業日ごとの分（今日まで・確定だけ・同じ日は足す・長さの無い枠＝終了＝開始 は日として作らない） */
export function staffShiftMinutesByDateOf(shifts: readonly StaffShiftRow[], membershipId: string, todayBiz: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of shifts) {
    if (s.staff_id !== membershipId || s.status !== "confirmed" || s.biz_date > todayBiz) continue;
    const min = staffShiftSpanMinOf(s);
    if (min <= 0) continue;
    out.set(s.biz_date, (out.get(s.biz_date) ?? 0) + min);
  }
  return out;
}

/** ★#109-8（決めの問い 109-8＝はい・2026-11-29）: 打刻しない店で、その月に「確定シフトから数える日」（確定・営業日の今日まで・長さあり・当欠でない＝staffShiftMinutesByDateOf と staffStoreModeDaysOf が数える日）がある所属の id。
 *  在籍を解除した人を表と確定に並べる条件（lib/nox/staff/listed.ts の「その月に打刻がある」）に、打刻しない店ではこの id も足す。isAbsent＝その人のその営業日が当欠か */
export function staffStoreModeShiftMemIdsOf(shifts: readonly StaffShiftRow[], todayBiz: string, isAbsent: (membershipId: string, bizDate: string) => boolean): Set<string> {
  const out = new Set<string>();
  for (const s of shifts) {
    if (s.status !== "confirmed" || s.biz_date > todayBiz || staffShiftSpanMinOf(s) <= 0 || isAbsent(s.staff_id, s.biz_date)) continue;
    out.add(s.staff_id);
  }
  return out;
}

/** 打刻しない店の日ごとの時間（打刻の日＋打刻の無い確定シフトの日・日付順）。absent＝当欠の営業日 */
export function staffStoreModeDaysOf(punchDays: readonly StaffDayHours[], shiftMin: ReadonlyMap<string, number>, absent: ReadonlySet<string>): StaffStoreModeDay[] {
  const out: StaffStoreModeDay[] = [];
  const seen = new Set<string>();
  for (const d of punchDays) {
    seen.add(d.bizDate);
    const sm = shiftMin.get(d.bizDate);
    if (d.minutes > 0 || sm === undefined || absent.has(d.bizDate)) { out.push(d); continue; }
    out.push({ bizDate: d.bizDate, minutes: sm, open: false, fromShift: true });
  }
  for (const [bizDate, sm] of shiftMin) if (!seen.has(bizDate) && !absent.has(bizDate)) out.push({ bizDate, minutes: sm, open: false, fromShift: true });
  return out.sort((a, b) => a.bizDate.localeCompare(b.bizDate));
}

/** 日ごとの勤怠の行（staffDayRowsOf の結果）にシフトから作った日を重ねる＝サマリの実働と日ごとの表の時給分を揃える（行の形はキャストの「確定シフト基準」と同じ basis 'shift'） */
export function staffStoreModeDayRowsOf(rows: readonly AttendanceDayRow[], days: readonly StaffStoreModeDay[], shifts: readonly StaffShiftRow[], membershipId: string, todayBiz: string): AttendanceDayRow[] {
  // ★273-a（束 H-2・12/01・相談役）: 同じ日の確定シフトを全部持つ（開始の早い順・同じなら終了の早い順）。行の shift は最初の 1 本・2 本以上の日だけ shiftAll に全部（実働の hours は前から全部の和）。
  //   前は最初に出会った 1 本（読む問い合わせの並び＝DB の返す順）だけを shift に入れていた＝時刻は 1 本・時間は和で食い違って見えた。
  const allOf = new Map<string, { start: string; end: string }[]>();
  for (const s of shifts) {
    if (s.staff_id !== membershipId || s.status !== "confirmed" || staffShiftSpanMinOf(s) <= 0) continue;
    const a = allOf.get(s.biz_date) ?? []; a.push({ start: s.start_hm, end: s.end_hm }); allOf.set(s.biz_date, a);
  }
  for (const a of allOf.values()) a.sort((x, y) => x.start.localeCompare(y.start) || x.end.localeCompare(y.end));
  const shiftsOf = (bizDate: string): { shift: { start: string; end: string } | null; shiftAll?: { start: string; end: string }[] } => {
    const a = allOf.get(bizDate) ?? [];
    return a.length >= 2 ? { shift: a[0], shiftAll: a } : { shift: a[0] ?? null };
  };
  const byDate = new Map(rows.map((r) => [r.bizDate, r]));
  for (const d of days) {
    if (!d.fromShift) continue;
    const hours = Math.round((d.minutes / 60) * 10) / 10;
    const cur = byDate.get(d.bizDate);
    const sh = shiftsOf(d.bizDate);
    if (cur) { byDate.set(d.bizDate, { ...cur, shift: sh.shift ?? cur.shift, ...(sh.shiftAll ? { shiftAll: sh.shiftAll } : {}), hours, basis: "shift", final: cur.final ?? "ok", missingOut: false, working: false }); continue; }
    byDate.set(d.bizDate, { bizDate: d.bizDate, shift: sh.shift, ...(sh.shiftAll ? { shiftAll: sh.shiftAll } : {}), inHm: null, outHm: null, corrections: [], late: false, absent: false, early: false, contactAt: null,
      hours, basis: "shift", okuri: { n: 0, modes: [] }, note: "", missingOut: false, missingIn: false, working: false, future: d.bizDate > todayBiz, final: "ok",
      inPunchId: null, outPunchId: null, shiftId: null, cancelled: false });
  }
  return [...byDate.values()].sort((a, b) => a.bizDate.localeCompare(b.bizDate));
}

/** 打刻しない店の案内（その月にスタッフの確定シフトが 1 つも無い店だけ）。店が 1 つなら店名なし */
export const STAFF_STORE_MODE_NOTE = "この店はスタッフの打刻がありません。スタッフの確定シフトが無い日は、店が勤怠（＋ 日を追加・修正）で付けます";
export function staffStoreModeNoteOf(storeModeStores: readonly { name: string; confirmedShifts: number }[], storeCount: number): string | null {
  const none = storeModeStores.filter((s) => s.confirmedShifts === 0);
  if (none.length === 0) return null;
  return storeCount <= 1 ? STAFF_STORE_MODE_NOTE : `${none.map((s) => s.name).join("・")}：${STAFF_STORE_MODE_NOTE}`;
}
