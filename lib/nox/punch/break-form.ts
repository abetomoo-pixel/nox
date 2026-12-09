// ★0214（起票158 の 2 休憩の打刻・相談役 11/25 の D5）: 店舗設定「休憩の打刻を使う」の文と選択肢（DB を知らない）。
export const BREAK_PUNCH_OPTIONS = [["off", "使わない"], ["on", "使う"]] as const;
export const BREAK_PUNCH_NOTE = "使うと、出勤中に「休憩」が押せます（休憩中は「休憩終了」だけ）。休憩の時間は勤務の時間から引きます。休憩中もレジは使えます。休憩中は退勤できません（先に「休憩終了」）。";
// ★食い違い 274（4b・Agoora 12/2 20:52）: 効かない訳を店の形で分ける（丸めの欄と同じ判定）
export const BREAK_PUNCH_NOT_APPLIED_NOTE_STORE = "この店は打刻しない（店が勤怠を付ける）ので、休憩を押しても時間は変わりません。";
export const BREAK_PUNCH_NOT_APPLIED_NOTE_SHIFT = "この店はキャストの勤務時間を確定シフトで決めているので、キャストは休憩を押しても時間は変わりません。スタッフの時間は打刻から数えるので、休憩の時間を引きます。";
export const breakPunchNotAppliedNoteOf = (o: { payTimeBasis?: string | null; punchMode?: string | null }): string | null =>
  o.punchMode === "store" ? BREAK_PUNCH_NOT_APPLIED_NOTE_STORE : o.payTimeBasis === "shift" ? BREAK_PUNCH_NOT_APPLIED_NOTE_SHIFT : null;
export function breakPunchErrJa(m: string): string {
  if (m.includes("forbidden")) return "この設定はオーナーだけが変更できます";
  if (m.includes("billing locked")) return "ご契約の状態により、この操作は現在できません" /* ★下書き 12/8（食い違い 172 案 A）: 前「ご契約の状態により保存できません」＝辞書 lib/nox/errors の字へ */;
  if (m.includes("not found")) return "店が見つかりません";
  return "保存できませんでした";
}
