// ★便 GV-C C-13（GV-59）: 台帳からの再発行（receipt_issue）のエラー文言。レジの発行と同じ語（残額は台帳では出さない）。
export function receiptReissueErrJa(m: string): string {
  if (m.includes("bad amount")) return "発行できる残額を超えています（この伝票は発行済みの合計が会計額に達しています。取消してから再発行してください）";
  if (m.includes("not closed")) return "会計済みの伝票のみ発行できます";
  if (m.includes("bad recipient")) return "宛名は100文字以内で入力してください";
  if (m.includes("bad proviso")) return "但し書きは100文字以内で入力してください";
  if (m.includes("bad biz_date")) return "取引日に今日より後の日付は選べません"; // ★食い違い 39: 関数は今日（JST の暦の日）より後だけ断る
  if (m.includes("bad reissue_of")) return "元の領収書がこの伝票の物と合いません。画面を読み込み直してから、もう一度お試しください"; // ★食い違い 39
  if (m.includes("forbidden")) return "権限がありません";
  return m;
}
