// ★便 SH-UI-c C-1／C-2（2026-10-22）: 勤怠一覧（純関数・DB を知らない）。
//   実働 h は給与と**同じ関数**で出す＝loadPunch（collect.ts）と同じ経路 buildMatchInput（punch-io）→ matchPunches（punch-match）→ dayWorkedHours（punch-io）。
//   計算基準 'shift'（確定シフトどおり）の店は pay.ts wageDetail の前段（payOf 613 行）と同じ置換＝実打刻 h>0 の日だけ確定シフトの時間に置き換える。
//   丸め＝roundPt1（小数 1 桁）＝pay.ts の wHours と同じ。日数＝punchCountsUpToOf（final ok／late・営業日の今日まで）＝給与の days。
//   遅刻／当欠＝final（S3 対応表の後）・早退＝raw.out 'early'（罰金非接続・表示だけ）。連絡＝attendance.source 'self' の updated_at。
//   店の修正＝punch_corrections（approved）＝修正者・時刻・元の値（audit_logs は owner 限定の RLS のため読まない）。
//   送り＝transport（当日 biz_date・cancelled 除外・mode は 0177 後＝無ければ actual）。
import { roundPt1 } from "../money";
import { storeModeFinalOf, storeModeHoursOf } from "../shift/punch-mode"; // ★便 E（0197 用）
import { buildMatchInput, dayWorkedHours, type AttendanceRow, type PunchRow, type ShiftRow } from "../punch-io";
import { matchPunches, type DayResolution } from "../punch-match";
import { punchCountsUpToOf } from "./anomaly";
import { hm2min, min2hm } from "../shift-time";
import { OKURI_MODE_LABEL, type OkuriMode } from "../shift/okuri-mode";
import { bizDateOf } from "../biz-date"; // ★便 SH-UI-c2 C2-2: 出／退の punch id（編集＝punch_correction_request の p_punch_id）
import { DAILY_PAY_COLUMNS, dailyPayCellsOf, type DailyPayRow } from "./daily-pay"; // ★便 SH-UI-c2 C2-3: 日別の算定給与の列
import { dayWindowOf, type DayAdj } from "../punch/day-window";
import { attendedDayOf } from "./attend-days"; // ★門 17（484） // ★0213／0214: 日の窓（丸め・休憩＝給与の collect と同じ関数）
import { hmLabelOf } from "@/lib/nox/time/hhmm"; // ★言葉の便: 夜中の時刻は 25:00 の形（1 つの関数）

export type SheetPunch = PunchRow & { id?: string; source?: string | null; okuri?: boolean | null };
export type SheetAttendance = AttendanceRow & { eta?: string | null; reason?: string | null; source?: string | null; updated_at?: string | null };
export type SheetCorrection = { punch_id?: string | null; biz_date: string; kind: "in" | "out"; before_at: string | null; after_at: string | null; reason: string; decided_by_name?: string | null; decided_at?: string | null; decision: string };
export type SheetTransport = { biz_date: string; amount: number; mode?: string | null; status?: string | null };
export type SheetFine = { biz_date?: string | null; reason?: string | null; amount: number };

export type AttendanceDayRow = {
  bizDate: string;
  /** 確定シフト（0-47 域 HH:MM）。無ければ null */
  shift: { start: string; end: string } | null;
  /** ★273-a（束 H-2・12/01）: 同じ日に確定シフトが 2 本以上ある日だけ、全部（開始の早い順）。shift はその先頭。無い日はキーなし＝今と同じ */
  shiftAll?: { start: string; end: string }[];
  /** 実打刻 出／退（0-47 域 HH:MM・翌表記は hm47Ja で） */
  inHm: string | null; outHm: string | null;
  /** ★0213／0214: 丸め・休憩が効いた日だけ（丸めた出／退＝丸めのある日だけ・休憩の分・時間に使った分・閉じていない休憩）。無い日はキーなし＝今と同じ */
  adj?: { inRoundedHm?: string; outRoundedHm?: string; breakMin: number; workMin: number; openBreak: boolean; /** ★0214: その日の休憩（生の時刻・0〜47 時・終了なし＝null）＝店の直しの初期値 */ breaks?: [string, string | null][] };
  /** 店の修正（approved の punch_corrections） */
  corrections: { kind: "in" | "out"; by: string | null; at: string | null; before: string | null; after: string | null; reason: string }[];
  /** 遅刻／当欠／早退（final 遅刻・final 当欠・raw.out 早退） */
  late: boolean; absent: boolean; early: boolean;
  /** 連絡（attendance.source 'self'）＝「連絡あり HH:MM」の時刻（JST）・無ければ null */
  contactAt: string | null;
  /** 実働 h（丸め後・基準適用後）＋基準の印 */
  hours: number; basis: "punch" | "shift";
  /** 送り（当日の transport・cancelled 除外） */
  okuri: { n: number; modes: string[] };
  /** 備考＝連絡の本文・罰金の有無 */
  note: string;
  /** 退勤記録なし（in あり・out なし＝給与の不整合と同じ）。★便 M-14: 営業日がまだ終わっていない日（今日）は含めない＝working */
  missingOut: boolean;
  /** ★便 M-14: 出勤記録なし（out だけある過去日） */
  missingIn?: boolean;
  /** ★便 M-14: 勤務中（今日・in あり・out なし＝赤字ではなく「勤務中」） */
  working?: boolean;
  /** 営業日の今日より後（未来日＝合計に数えない） */
  future: boolean;
  /** 判定（final＝S3 対応表の後）＝日数の定義（ok／late を数える＝給与の days と同じ） */
  final: "ok" | "late" | "absent" | "no_shift" | null;
  /** ★門 17（484）: 出勤した日に数えるか（attendedDayOf＝給与の全部と同じ数え方・予定の無い日の出勤も・当欠と今日より後は数えない） */
  attended?: boolean;
  /** ★便 SH-UI-c2 C2-2: 出（最初の in）／退（最後の out）の punch id＝時刻修正 RPC の対象（無ければ null＝新規 insert） */
  inPunchId: string | null; outPunchId: string | null;
  /** ★便 SH-UI-c2 C2-2 ③: 取消＝shift_remove の対象（確定シフトの id・無ければ null） */
  shiftId: string | null;
  /** ★便 SH-UI-c2 C2-2 ③: 取消済み＝打刻もシフトも無く、店の修正に「削除」がある日（行は残す） */
  cancelled: boolean;
  /** ★便 SH-UI-c2 C2-3: 日別の算定給与（builder が付ける・/mine も同じ） */
  pay?: DailyPayRow;
};
export type AttendanceSummary = { days: number; hours: number; lateN: number; absentN: number; earlyN: number; okuriN: number; missingOutN: number };

/** 0-47 域の HH:MM → 画面と印刷の字「25:30」（★言葉の便・相談役 12/22）。null は — */
export const hm47Ja = (hm: string | null | undefined): string => (hm ? hmLabelOf(hm) : "—");
/** ★言葉の便: 勤怠の CSV だけの字＝「翌01:30」（24:00 以上）。CSV は前と 1 バイトも変えない決まり（相談役 12/22）＝画面の hm47Ja と分ける */
export function hm47CsvJa(hm: string | null | undefined): string {
  if (!hm) return "—";
  const m = hm2min(hm);
  return m >= 1440 ? `翌${min2hm(m % 1440)}` : hm;
}
/** ISO → JST HH:MM（表示用） */
export function jstHm(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Tokyo" });
}
/** ISO → JST M/D HH:MM（修正の時刻） */
export function jstMdHm(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return null;
  const s = d.toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Tokyo" });
  return s.replace(/\s+/, " ");
}

export type AttendanceSheetInput = {
  punches: SheetPunch[]; shifts: (ShiftRow & { id?: string })[]; attendance: SheetAttendance[];
  corrections?: SheetCorrection[]; transports?: SheetTransport[]; fines?: SheetFine[];
  cutoffHm: string; closeHm: string;
  grace?: { lateGrace?: number; earlyGrace?: number; overGrace?: number };
  /** 店の計算基準（'shift'＝確定シフトどおり・既定 'punch'） */
  payTimeBasis?: "punch" | "shift";
  /** ★便 E（0197 用＝裁定455 の 2）: 'store'＝打刻しない店＝打刻が無い日は確定シフトの時間を実働（当欠／休み／未来日は 0）・区分は勤怠（attendance）だけで決める。既定 'punch'＝従来 */
  punchMode?: "punch" | "store";
  /** 営業日の今日（未来日は合計に数えない＝裁定342） */
  todayBiz: string;
  /** 期間（YYYY-MM-DD・両端含む）。渡せば期間の全日を行にする（打刻の無い日も）・無ければ打刻／シフトのある日だけ */
  periodStart?: string; periodEnd?: string;
  /** ★0213／0214: 営業日 → その日の丸めと休憩（当てない店・何も無い日は null＝今のまま）。給与の collect と同じ dayAdjOfSource から */
  dayAdj?: (bizDate: string) => DayAdj | null;
};

const ymdAdd = (ymd: string, n: number): string => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// ★便 M5 M-40 (x)（2026-10-30）: 実打刻の窓と確定シフトの窓の関係（0-47 域 HH:MM＝30 時間表記・翌日跨ぎは hm2min がそのまま比べられる）。
//   "before"＝退勤がシフト開始以前（16:28→16:40 の打刻 vs 20:00 シフト）／"after"＝出勤がシフト終了以降／"overlap"＝重なる／null＝打刻なし。
//   退勤が無い（勤務中）日は開き窓＝出勤がシフト終了より前なら overlap。出勤が無い（退勤だけ）日は退勤の 1 点で見る。
export function punchShiftRelationOf(inHm: string | null | undefined, outHm: string | null | undefined, shiftStart: string, shiftEnd: string): "overlap" | "before" | "after" | null {
  if (!inHm && !outHm) return null;
  const s = hm2min(shiftStart), e = hm2min(shiftEnd);
  const a = inHm ? hm2min(inHm) : hm2min(outHm as string);
  const b = outHm ? hm2min(outHm) : Number.POSITIVE_INFINITY;
  if (b <= s) return "before";
  if (a >= e) return "after";
  return "overlap";
}
/** 実打刻の窓が確定シフトの窓と重なるか（計算基準 'shift' の置換はこのときだけ）。打刻なしは false */
export const punchOverlapsShiftOf = (inHm: string | null | undefined, outHm: string | null | undefined, shiftStart: string, shiftEnd: string): boolean => punchShiftRelationOf(inHm, outHm, shiftStart, shiftEnd) === "overlap";
export const SHIFT_RELATION_NOTE: Record<"before" | "after", string> = { before: "シフト前", after: "シフト後" };

/** 1 人 1 か月の行（日付昇順）。hours は給与と同じ関数（dayWorkedHours＋'shift' 置換）・丸めは行ごと roundPt1 */
export function attendanceDayRowsOf(input: AttendanceSheetInput): AttendanceDayRow[] {
  const built = buildMatchInput({ punches: input.punches, shifts: input.shifts, attendance: input.attendance.map((a) => ({ date: a.date, status: a.status })), cutoffHm: input.cutoffHm });
  const m = matchPunches({ ...built, config: { close: input.closeHm, lateGraceMin: input.grace?.lateGrace, earlyGraceMin: input.grace?.earlyGrace, overGraceMin: input.grace?.overGrace } });
  const byDate = new Map<string, DayResolution>(m.days.map((d) => [d.bizDate, d]));
  const shiftByDate = new Map(input.shifts.map((s) => [s.date, s]));
  // ★便 SH-UI-c2 C2-2: 営業日ごとの punch id（最初の in・最後の out＝表の出／退と同じ選び方）
  const idsByDate = new Map<string, { inId: string | null; inAt: number; outId: string | null; outAt: number }>();
  for (const p of input.punches) {
    if (!p.id) continue;
    const bd = bizDateOf(p.punched_at, input.cutoffHm); const at = new Date(p.punched_at).getTime();
    const cur = idsByDate.get(bd) ?? { inId: null, inAt: Infinity, outId: null, outAt: -Infinity };
    if (p.type === "in" && at < cur.inAt) { cur.inId = p.id; cur.inAt = at; }
    if (p.type === "out" && at > cur.outAt) { cur.outId = p.id; cur.outAt = at; }
    idsByDate.set(bd, cur);
  }
  const attByDate = new Map(input.attendance.map((a) => [a.date, a]));
  const shiftHours: Record<string, number> = {};
  for (const s of input.shifts) shiftHours[s.date] = (shiftHours[s.date] ?? 0) + Math.max(0, (hm2min(s.end_hm) - hm2min(s.start_hm)) / 60);
  const dates = new Set<string>();
  if (input.periodStart && input.periodEnd) { for (let d = input.periodStart; d <= input.periodEnd; d = ymdAdd(d, 1)) dates.add(d); }
  else { for (const d of byDate.keys()) dates.add(d); for (const s of input.shifts) dates.add(s.date); }
  const rows: AttendanceDayRow[] = [];
  for (const bizDate of [...dates].sort()) {
    const d = byDate.get(bizDate);
    const ev = built.punches[bizDate] ?? [];
    const sorted = [...ev].sort((a, b) => hm2min(a.at) - hm2min(b.at));
    const ins = sorted.filter((e) => e.kind === "in"), outs = sorted.filter((e) => e.kind === "out");
    const inHm = ins[0]?.at ?? null, outHm = outs.length > 0 ? outs[outs.length - 1].at : null;
    const adjD = input.dayAdj?.(bizDate) ?? null; // ★0213／0214
    const wAdj = adjD && inHm && outHm ? dayWindowOf(hm2min(inHm), hm2min(outHm), adjD) : null;
    const rawHours = d ? (wAdj && dayWorkedHours(d) > 0 ? wAdj.workMin / 60 : dayWorkedHours(d)) : 0;
    const sh = shiftByDate.get(bizDate) ?? null;
    // ★便 M5 M-40 (x)（2026-10-30）: 'shift' の置換は実打刻の窓が確定シフトの窓と重なる日だけ。シフト前に終わった打刻（16:28→16:40 vs 20:00 シフト）／シフト後に始まった打刻は実打刻のまま＋備考「シフト前」「シフト後」
    //   （複数シフトの日＝どれか 1 本と重なれば overlap）。※ pay.ts 624 の置換はそのまま＝給与側は別便（差分表に載せる）
    const rels = input.payTimeBasis === "shift" && rawHours > 0 ? input.shifts.filter((s) => s.date === bizDate).map((s) => punchShiftRelationOf(inHm, outHm, s.start_hm, s.end_hm)) : [];
    const shiftRel: "overlap" | "before" | "after" | null = rels.length === 0 ? null : rels.includes("overlap") ? "overlap" : rels.every((x) => x === "before") ? "before" : rels.every((x) => x === "after") ? "after" : "overlap";
    const basis: "punch" | "shift" = input.payTimeBasis === "shift" && rawHours > 0 && shiftHours[bizDate] !== undefined && shiftRel !== "before" && shiftRel !== "after" ? "shift" : "punch";
    const hours = roundPt1(basis === "shift" ? shiftHours[bizDate] : rawHours); // pay.ts 613 と同じ置換（★M-40 (x): 重なる日だけ）
    const att = attByDate.get(bizDate);
    const corr = (input.corrections ?? []).filter((c) => c.biz_date === bizDate && c.decision === "approved").map((c) => ({ kind: c.kind, by: c.decided_by_name ?? null, at: jstMdHm(c.decided_at), before: jstHm(c.before_at), after: jstHm(c.after_at), reason: c.reason }));
    const trs = (input.transports ?? []).filter((t) => t.biz_date === bizDate && t.status !== "cancelled");
    const fines = (input.fines ?? []).filter((f) => f.biz_date === bizDate);
    const future = bizDate > input.todayBiz;
    // ★便 E（0197 用）: 打刻しない店の実働と区分（フラグ false／'punch' の店は従来と 1 バイト同値）
    const storeMode = input.punchMode === "store";
    const hoursFinal = storeMode ? roundPt1(storeModeHoursOf({ rawHours, shiftHours: shiftHours[bizDate], attStatus: att?.status, future })) : hours;
    const finalStore = storeMode ? storeModeFinalOf(att?.status, !!sh) : null;
    const noteParts: string[] = [];
    if (att?.reason) noteParts.push(att.reason);
    if (fines.length > 0) noteParts.push(`罰金 ${fines.map((f) => `¥${f.amount.toLocaleString()}`).join("・")}`);
    if (shiftRel === "before" || shiftRel === "after") noteParts.push(SHIFT_RELATION_NOTE[shiftRel]); // ★便 M5 M-40 (x)
    rows.push({
      bizDate, shift: sh ? { start: sh.start_hm, end: sh.end_hm } : null, inHm, outHm, corrections: corr,
      ...(wAdj ? { adj: { ...(adjD?.rounding ? { inRoundedHm: min2hm(wAdj.inMin), outRoundedHm: min2hm(wAdj.outMin) } : {}), breakMin: wAdj.breakMin, workMin: wAdj.workMin, openBreak: wAdj.openBreak, ...(adjD?.breaks.length ? { breaks: adjD.breaks.map((x) => [min2hm(x.startMin), x.endMin === null ? null : min2hm(x.endMin)] as [string, string | null]) } : {}) } } : {}), // ★0213／0214
      late: storeMode ? finalStore === "late" && !future : !!d && d.final.type === "late" && !future, absent: storeMode ? finalStore === "absent" && !future : !!d && d.final.type === "absent" && !future, early: !!d && d.raw.out.type === "early" && !future,
      contactAt: att && att.source === "self" && (att.status === "late" || att.status === "absent") ? jstHm(att.updated_at) : null,
      hours: hoursFinal, basis: storeMode && rawHours === 0 && hoursFinal > 0 ? "shift" : basis, okuri: { n: trs.length, modes: [...new Set(trs.map((t) => OKURI_MODE_LABEL[((t.mode ?? "actual") as OkuriMode)] ?? String(t.mode)))] },
      note: noteParts.join("・"), missingOut: !!d && !future && bizDate !== input.todayBiz && d.raw.in.type !== "no_shift" && d.raw.in.type !== "absent" && d.raw.out.type === "noout" && !!inHm, future,
      missingIn: !future && bizDate !== input.todayBiz && !inHm && !!outHm, // ★便 M-14
      working: bizDate === input.todayBiz && !!inHm && !outHm, // ★便 M-14
      final: storeMode ? (finalStore === "no_shift" ? (d ? d.final.type : null) : finalStore) : (d ? d.final.type : null),
      attended: attendedDayOf({ bizDate, hasShift: !!sh, hasIn: !!inHm, attStatus: att?.status ?? null, finalType: sh && d ? d.final.type : null }, storeMode ? "store" : "punch", input.todayBiz), // ★門 17（484）
      inPunchId: idsByDate.get(bizDate)?.inId ?? null, outPunchId: idsByDate.get(bizDate)?.outId ?? null, shiftId: sh?.id ?? null, // ★C2-2
      cancelled: !inHm && !outHm && !sh && corr.some((c) => c.after === null), // ★C2-2 ③
    });
  }
  return rows;
}

/** 合計表の 1 行（給与の同じ数字と一致する定義＝days は final ok／late の今日まで・hours は行の和を roundPt1） */
export function attendanceSummaryOf(rows: readonly AttendanceDayRow[], todayBiz: string): AttendanceSummary {
  const pc = punchCountsUpToOf(rows.filter((r) => r.final !== null).map((r) => ({ bizDate: r.bizDate, finalType: r.final as string })), todayBiz);
  const { lateN, absentN } = pc;
  // ★門 17（484）: 日数＝出勤した日（attended・給与の全部と同じ数え方）。行に印が無い（前の形の行）時は今の数え方（final ok／late の今日まで）
  const days = rows.some((r) => r.attended !== undefined) ? rows.filter((r) => r.attended && !r.future).length : pc.days;
  return {
    days, lateN, absentN,
    hours: roundPt1(rows.filter((r) => !r.future).reduce((a, r) => a + r.hours, 0)),
    earlyN: rows.filter((r) => r.early).length,
    okuriN: rows.reduce((a, r) => a + r.okuri.n, 0),
    missingOutN: rows.filter((r) => r.missingOut).length,
  };
}

export const BASIS_MARK: Record<"punch" | "shift", string> = { punch: "実打刻", shift: "確定シフト" };
export const flagsTextOf = (r: Pick<AttendanceDayRow, "late" | "absent" | "early" | "contactAt">): string =>
  [r.late ? "遅刻" : null, r.absent ? "当欠" : null, r.early ? "早退" : null].filter(Boolean).join("・") + (r.contactAt ? `（連絡あり ${r.contactAt}）` : "");
export const correctionTextOf = (c: AttendanceDayRow["corrections"][number], withBy = true): string =>
  `${c.kind === "in" ? "出勤" : "退勤"} ${c.before ?? "（なし）"}→${c.after ?? "（削除）"}${withBy && c.by ? `・${c.by}` : ""}${c.at ? `・${c.at}` : ""}・${c.reason}`;

/** ★273-a（束 H-2・12/01）: 日ごとの行の「確定シフト」の字＝同じ日に 2 本以上あれば全部を「・」でつなぐ（開始の早い順）・1 本なら今と同じ・無ければ空 */
export const shiftCellOf = (r: Pick<AttendanceDayRow, "shift" | "shiftAll">, hmOf: (hm: string) => string = hm47Ja): string =>
  (r.shiftAll && r.shiftAll.length >= 2 ? r.shiftAll : r.shift ? [r.shift] : []).map((s) => `${s.start}–${hmOf(s.end)}`).join("・");
/** ②の列（CSV と印刷で同じ順） */
export const SHEET_COLUMNS = ["日付", "確定シフト", "出勤", "退勤", "店の修正", "遅刻・当欠・早退", "実働h", "基準", "送り", "備考"] as const;
/** ★0213／0214（相談役 11/25）: 丸め・休憩を使う店の CSV だけ足す列（丸めない店・休憩の無い店の CSV は今と 1 バイト同じ） */
export const SHEET_ADJ_COLUMNS = ["出勤（丸めた後）", "退勤（丸めた後）", "休憩（分）"] as const;
export const sheetAdjCellsOf = (r: AttendanceDayRow): string[] => [hm47CsvJa(r.adj?.inRoundedHm ?? r.inHm), r.adj?.outRoundedHm ? hm47CsvJa(r.adj.outRoundedHm) : (r.outHm ? hm47CsvJa(r.outHm) : ""), r.adj && r.adj.breakMin > 0 ? String(r.adj.breakMin) : (r.adj?.openBreak ? "0（終了なし）" : "")];
export function sheetRowCellsOf(r: AttendanceDayRow, opts: { withBy?: boolean; withPay?: boolean; withAdj?: boolean } = {}): string[] {
  const payCells = opts.withPay ? dailyPayCellsOf(r.pay) : []; // ★便 SH-UI-c2 C2-3: CSV・印刷用にも同じ列
  return [
    r.bizDate,
    shiftCellOf(r, hm47CsvJa), /* ★言葉の便: CSV の字は前のまま */ /* ★273-a: 同じ日の確定シフトを全部 */
    hm47CsvJa(r.inHm), kintaiOutCellOf(r, hm47CsvJa).text, /* ★便 M-14: 画面と同じ（今日＝勤務中・過去日＝退勤記録なし） */
    r.corrections.map((c) => correctionTextOf(c, opts.withBy ?? true)).join(" / "),
    flagsTextOf(r),
    r.hours > 0 ? String(r.hours) : "",
    r.hours > 0 ? BASIS_MARK[r.basis] : "",
    r.okuri.n > 0 ? `${r.okuri.n}${r.okuri.modes.length ? `（${r.okuri.modes.join("・")}）` : ""}` : "",
    r.cancelled ? `取消済み${r.note ? "・" + r.note : ""}` : r.note,
    ...(opts.withAdj ? sheetAdjCellsOf(r) : []), // ★0213／0214
    ...payCells,
  ];
}
/** CSV（UTF-8 BOM・CRLF・②の列・見出し行＝店名・期間・氏名・出力日時） */
export function attendanceCsvOf(meta: { storeName: string; period: string; castName: string; exportedAt: string }, rows: readonly AttendanceDayRow[], opts: { withPay?: boolean } = {}): string {
  const esc = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const withAdj = rows.some((r) => !!r.adj); // ★0213／0214: 丸め・休憩が効いた日がある表だけ列を足す
  const cols = [...SHEET_COLUMNS, ...(withAdj ? SHEET_ADJ_COLUMNS : []), ...(opts.withPay ? DAILY_PAY_COLUMNS : [])]; // ★便 SH-UI-c2 C2-3
  const lines = [
    `# ${meta.storeName} 勤怠 ${meta.period} ${meta.castName} 出力 ${meta.exportedAt}`,
    cols.join(","),
    ...rows.map((r) => sheetRowCellsOf(r, { withPay: opts.withPay, withAdj }).map(esc).join(",")),
  ];
  return "﻿" + lines.join("\r\n") + "\r\n";
}
export const attendanceCsvFileNameOf = (storeName: string, period: string, castName: string): string => `kintai_${storeName}_${period}_${castName}.csv`.replace(/[\\/:*?"<>|\s]/g, "_");

// ★便 SH-UI-c2 C2-2（2026-10-23）: 編集の純関数＝営業日＋0-47 域 HH:MM → ISO（JST）・編集可否・取消の判定
/** 'YYYY-MM-DD'（営業日）＋ 'HH:MM'（0-47 域・翌表記は 24:00 以上）→ ISO（+09:00）。不正な HH:MM は null */
export function isoOfBizHm(bizDate: string, hm47: string | null | undefined): string | null {
  const m = /^([0-3]?[0-9]|4[0-7]):([0-5][0-9])$/.exec((hm47 ?? "").trim());
  if (!m) return null;
  const min = Number(m[1]) * 60 + Number(m[2]);
  if (min >= 48 * 60) return null;
  const base = new Date(`${bizDate}T00:00:00+09:00`).getTime();
  return new Date(base + min * 60_000).toISOString();
}
/** 「翌01:30」や「25:30」の入力 → 0-47 域の 'HH:MM'（翌＝+24h）。空は null・不正は undefined */
export function hm47OfInput(v: string): string | null | undefined {
  const s = v.trim();
  if (s === "") return null;
  const m = /^(翌)?\s*([0-9]{1,2}):([0-5][0-9])$/.exec(s);
  if (!m) return undefined;
  let h = Number(m[2]); const mm = Number(m[3]);
  if (m[1]) h += 24;
  if (h > 47) return undefined;
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
/** 編集できる行か＝店長・オーナー（呼び出し側）・確定済みの月は不可・未来日は不可・取消済みは不可 */
export const rowEditableOf = (r: Pick<AttendanceDayRow, "future" | "cancelled">, finalized: boolean): boolean => !finalized && !r.future && !r.cancelled;
/** 編集の送信内容＝変わった項目だけ（出／退は punch_correction_request・区分は attendance_set・取消は削除＋シフト除去） */
export type KintaiEditPlan = { corrections: { kind: "in" | "out"; punchId: string | null; afterIso: string | null }[]; attendance: { status: string; reason: string | null } | null };
export function kintaiEditPlanOf(r: Pick<AttendanceDayRow, "bizDate" | "inHm" | "outHm" | "inPunchId" | "outPunchId">, next: { inHm: string | null; outHm: string | null; status: string | null; reason: string | null }, cur: { status: string | null; reason: string | null }): KintaiEditPlan {
  const corrections: KintaiEditPlan["corrections"] = [];
  if ((next.inHm ?? null) !== (r.inHm ?? null) && !(next.inHm === null && !r.inPunchId)) corrections.push({ kind: "in", punchId: r.inPunchId, afterIso: next.inHm ? isoOfBizHm(r.bizDate, next.inHm) : null });
  if ((next.outHm ?? null) !== (r.outHm ?? null) && !(next.outHm === null && !r.outPunchId)) corrections.push({ kind: "out", punchId: r.outPunchId, afterIso: next.outHm ? isoOfBizHm(r.bizDate, next.outHm) : null });
  const attendance = next.status && (next.status !== cur.status || (next.reason ?? "") !== (cur.reason ?? "")) ? { status: next.status, reason: next.reason } : null;
  return { corrections, attendance };
}

/** ★便 M-14 ②: シフト無し出勤を「シフトとして確定」する時間の候補＝打刻の出〜退（0-23 域に丸め）・店の枠（その曜日の営業時間） */
export function noShiftSpanOptionsOf(r: Pick<AttendanceDayRow, "bizDate" | "inHm" | "outHm">, bh: readonly { dow: number; is_closed: boolean; open_hm: string | null; close_hm: string | null }[]): { key: "punch" | "store"; label: string; start: string; end: string }[] {
  const out: { key: "punch" | "store"; label: string; start: string; end: string }[] = [];
  const m = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
  const hm = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
  if (r.inHm) {
    const s = Math.min(m(r.inHm), 23 * 60 + 59);
    const e = r.outHm ? Math.max(m(r.outHm), s + 60) : s + 5 * 60;
    out.push({ key: "punch", label: "打刻の出〜退", start: hm(s), end: hm(Math.min(e, 47 * 60 + 59)) });
  }
  const [y, mo, d] = r.bizDate.split("-").map(Number);
  const dow = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  const row = bh.find((x) => x.dow === dow);
  if (row && !row.is_closed && row.open_hm && row.close_hm) {
    const s = m(row.open_hm.slice(0, 5)); let e = m(row.close_hm.slice(0, 5)); if (e <= s) e += 24 * 60;
    out.push({ key: "store", label: "店の営業時間", start: hm(s), end: hm(Math.min(e, 47 * 60 + 59)) });
  }
  return out;
}
/** ★便 M-14 ①: 退のセル＝勤務中（今日）／退勤記録なし（過去日＝押すと時刻修正）／時刻 */
export function kintaiOutCellOf(r: Pick<AttendanceDayRow, "missingOut" | "working" | "outHm">, hmOf: (hm: string | null | undefined) => string = hm47Ja): { text: string; kind: "working" | "missing" | "plain" } {
  if (r.working) return { text: "勤務中", kind: "working" };
  if (r.missingOut) return { text: "退勤記録なし", kind: "missing" };
  return { text: hmOf(r.outHm), kind: "plain" };
}
