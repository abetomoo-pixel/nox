// ★門 17（484・Agoora 12/14 夕の決め＝当てる形_484_出勤の日数_1214.md 9 節）: 「出勤した日」を給与の全部で 1 つの数え方にそろえる純関数（DB を知らない）。
//   数える：打刻で出勤した日（予定のある日・予定の無い日）。退勤を打ち忘れた日・休憩だけで実働 0 の日・遅刻も数える。
//   数えない：当欠。今日（営業日）より後の日。
//   手で付けた記録（attendance）がある日は記録を優先（予定のある日＝今の applyAttendance のまま・予定の無い日＝当欠／休みなら数えない・打刻が無くても出勤／遅刻／同伴なら数える）。
//   打刻しない店（punch_mode＝store）：今のまま（確定シフトの日で、当欠・休みでない日＝storeModeAttendedDatesOf・9-8 の決め＝今のままでよい）。
//   使う所：控除（日ごと）・ノルマの日数・日給の保証（日単位）・稼働ごとの払い・前半分・出勤のインセンティブ・勤怠の表の出勤日数・本人のノルマの進み・キャスト一覧と分析の出勤日数。
//   時給で払う時間（日ごとの時間の行）は変えない（退勤の無い日は日数に入るが時間は 0 のまま）。
import { storeModeAttendedDatesOf } from "../shift/punch-mode";

/** 1 営業日の材料。finalType は予定のある日の punch-match の最終の区分（ok／late／absent／no_shift）。無ければ記録と打刻から同じ決まりで読む */
export type AttendDay = { bizDate: string; hasShift: boolean; hasIn: boolean; attStatus?: string | null; finalType?: string | null };
export type AttendedInput = { days: readonly AttendDay[]; punchMode: "punch" | "store"; todayBiz: string };

const PRESENT = new Set(["shukkin", "late", "dohan"]);
const OFF = new Set(["absent", "off"]);

/** その日を出勤した日に数えるか（9-1 の決まり） */
export function attendedDayOf(d: AttendDay, punchMode: "punch" | "store", todayBiz: string): boolean {
  if (d.bizDate > todayBiz) return false;
  const st = d.attStatus ?? null;
  if (punchMode === "store") return d.hasShift && !(st && OFF.has(st)); // 打刻しない店＝今のまま
  if (d.hasShift) {
    if (d.finalType) return d.finalType === "ok" || d.finalType === "late"; // 給与の matchPunches の区分（記録を優先した後）
    if (st && PRESENT.has(st)) return true;
    if (st && OFF.has(st)) return false;
    return d.hasIn;
  }
  if (st && OFF.has(st)) return false; // 予定の無い日：記録が当欠・休みなら打刻があっても数えない
  return d.hasIn || (!!st && PRESENT.has(st));
}

/** 出勤した営業日（昇順・重なりなし）。日数はその長さ */
export function attendedDatesOf(input: AttendedInput): string[] {
  if (input.punchMode === "store") {
    const att = new Map<string, string>();
    for (const d of input.days) if (d.attStatus) att.set(d.bizDate, d.attStatus);
    return storeModeAttendedDatesOf(input.days.filter((d) => d.hasShift).map((d) => ({ date: d.bizDate })), att, input.todayBiz);
  }
  const out = new Set<string>();
  for (const d of input.days) if (attendedDayOf(d, input.punchMode, input.todayBiz)) out.add(d.bizDate);
  return [...out].sort();
}

/** 材料（確定シフトの日・出勤の打刻の営業日・勤怠の記録）から日の一覧を作る（予定のある日は finalType なし＝記録と打刻で読む） */
export function attendDaysFrom(shiftDates: Iterable<string>, inDates: Iterable<string>, attByDate: ReadonlyMap<string, string>): AttendDay[] {
  const sh = new Set(shiftDates), ins = new Set(inDates);
  const all = new Set<string>([...sh, ...ins, ...attByDate.keys()]);
  return [...all].sort().map((bizDate) => ({ bizDate, hasShift: sh.has(bizDate), hasIn: ins.has(bizDate), attStatus: attByDate.get(bizDate) ?? null }));
}

/** 1〜15 日（前半分）など、日付の範囲で切る（同じ数え方を切っただけ＝7-5） */
export function attendedInRangeOf(dates: readonly string[], from: string, to: string): string[] {
  return dates.filter((d) => d >= from && d <= to);
}
