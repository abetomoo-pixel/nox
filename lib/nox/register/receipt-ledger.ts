import { jstToday } from "../jst-today";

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

// ★起票182: 紙に出す発行日＝発行の時刻（issued_at）の JST の暦の日（営業日ではない）。公開ページ（nox_receipt_public の
//   (issued_at at time zone 'Asia/Tokyo')::date）と同じ日。API は時刻を UTC の字（…+00:00）で返すので、頭 10 字を切ると
//   JST 0:00〜8:59 の発行が前の日になる。日付の計算は共通の部品（lib/nox/jst-today.ts）に任せ、画面に直書きしない。
export const receiptIssuedOnOf = (issuedAt: string): string => jstToday(new Date(issuedAt));
