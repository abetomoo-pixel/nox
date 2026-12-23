// ★#189（相談役 11/26・R05）: 確定シフトの「時刻変更」の窓の注記を店の設定で出し分ける純関数（DB を知らない）。
//   旧＝どの店にも「打刻は変わりません・給与は動きません」。実際は
//   ・打刻しない店（punch_mode 'store'）＝打刻の無い日は確定シフトの時間がそのまま実働（lib/nox/payroll/collect.ts の 'store' の分岐）。
//   ・確定シフトどおりの店（pay_time_basis 'shift'）＝打刻のある日の時間が確定シフトの長さ（lib/nox/pay.ts の dailyBase）・不就労控除も開始／終了で数える。
//   ・どの店でも＝遅刻の判定（punch-match・遅刻の数）と、シフト保証（pay_rule shift_guarantee＝日ごとに実働と確定シフトの長い方・時間帯の時給の区間も）は確定シフトの時刻で動く。
//   ・確定済みの月＝明細は payslips.breakdown_json に凍結（finalize 時）＝時刻を変えても動かない（確定を解除して出し直すと新しい時刻で計算）。
export type ShiftTimeChangeNoteInput = { confirmed: boolean; statusLabel: string; punchStore: boolean; payTimeShift: boolean };

export const SHIFT_TIME_NOTE_FROZEN = "確定済みの月の給与の明細は変わりません。";
export function shiftTimeChangeNoteOf(i: ShiftTimeChangeNoteInput): string {
  const head = i.confirmed ? `状態（${i.statusLabel}）は変わりません。時間だけを直します。` : "時間を直して確定します。" /* ★相談役 12/24（⑤）: 送り返す道は出していない（SHOW_PROPOSE）ので、送り返しの話を外した */;
  const body = i.punchStore
    ? "この店は打刻しないため、打刻の無い日は確定シフトの時間がそのまま実働になり、給与（時給）も変わります。遅刻の判定も新しい時刻で行います。"
    : i.payTimeShift
      ? "打刻は変わりません。この店は勤務時間を確定シフトどおりに数えるため、給与（時給・不就労控除）も変わります。遅刻の判定も新しい時刻で行います。"
      : "打刻は変わりません・時給は打刻で数えます（シフト保証の人だけ、新しい時間で額が変わります）。遅刻の判定は新しい時刻で行います。";
  return head + body + SHIFT_TIME_NOTE_FROZEN;
}
