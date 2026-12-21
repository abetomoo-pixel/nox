// ★便 E（相談役 12/21 夜の 13 の 1・夜の 14＝Agoora の決め ア）: 伝票の取消の理由。DB を知らない。
//   入金の無い伝票：理由は任意（空でも［取消する］が押せる）。字は「取消理由（任意）」。
//   入金済みの伝票（入金の行が 1 件以上＝0359 の check_void と同じ見分け）：理由の札を 1 つ選ぶのが要る。選ぶまで［取消する］は押せない。書き足しは任意。
//   理由の札はどちらの窓にも出す。押すと選んだ形になり、送る理由は「札：書き足し」（書き足しが無ければ札だけ）。
//   0359 を当てる前（旗 off）は今のまま＝理由は必須（空なら押せない）。札は出す（押すと欄の頭に入る）。
export const VOID_REASON_CHIPS = ["誤って開卓した", "二重に開いた", "お客様の都合", "その他"] as const;
export type VoidReasonChip = (typeof VOID_REASON_CHIPS)[number];
export const VOID_PAID_NOTE = "入金済みの伝票は、理由を選んでください";

/** 欄の見出し */
export function voidReasonLabelOf(paid: boolean, on: boolean): string {
  if (!on) return "取消理由（必須）";
  return paid ? "取消理由（必須）" : "取消理由（任意）";
}
/** 送る理由＝札と書き足しを「：」でつなぐ（どちらも空なら空） */
export function voidReasonTextOf(chip: VoidReasonChip | null, extra: string): string {
  const e = extra.trim();
  return chip ? (e ? `${chip}：${e}` : chip) : e;
}
/** ［取消する］が押せるか */
export function voidCanSubmitOf(chip: VoidReasonChip | null, extra: string, paid: boolean, on: boolean): boolean {
  if (!on) return voidReasonTextOf(chip, extra).length > 0;
  return paid ? chip != null : true;
}
