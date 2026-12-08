// ★束 N1（12/3・312 案 A）: 価格表示（内税⇄外税）を切り替えても、登録してある料金・商品の額は換算しない（set_store_tax_config は区分だけを替える・お金の式は変えない）。
//   切り替える時に確かめの窓を 1 回出し、選んだ所の下にも灰色の 1 行を出す。DB を知らない（verify から読む＝相対 import のみ）。
export type PriceDisplay = "tax_included" | "tax_excluded" | string;
const JA = (pd: PriceDisplay) => (pd === "tax_excluded" ? "外税（税抜）" : "内税（税込）");
/** 例の 1 行（税率 10% の例）。内税→外税＝お客様の払う額が上がる／外税→内税＝下がる */
function exampleOf(from: PriceDisplay, to: PriceDisplay): string {
  if (from !== "tax_excluded" && to === "tax_excluded") return "例：内税で ¥1,000 の商品は、切り替えた後は税抜 ¥1,000 になり、お客様のお支払いは ¥1,100 になります。";
  if (from === "tax_excluded" && to !== "tax_excluded") return "例：外税で ¥1,000（お支払い ¥1,100）の商品は、切り替えた後は税込 ¥1,000 になり、お客様のお支払いは ¥1,000 になります。";
  return "";
}
/** 選んだ所の下の灰色の 1 行（切り替える時だけ・同じなら null） */
export function priceDisplaySwitchNoteOf(from: PriceDisplay, to: PriceDisplay): string | null {
  if (from === to) return null;
  return `${JA(from)}→${JA(to)}：料金・商品の額は換算しません（入っている数字のまま${JA(to)}として読みます）。${exampleOf(from, to)}`;
}
/** 保存の時の確かめの窓（confirm）の字 */
export function priceDisplaySwitchConfirmOf(from: PriceDisplay, to: PriceDisplay): string {
  return `価格表示を ${JA(from)} から ${JA(to)} に切り替えます。\n\n料金・商品の額は換算しません。${exampleOf(from, to)}\n必要なら、先に料金と商品の額を直してから切り替えてください（開卓済みの伝票は今の設定のままです）。\n\n切り替えますか？`;
}
/** ★束 N1 門の前（12/3 決め 8-4）: 「税・サービス料を保存」の後の字＝今の動きどおり。税区分・価格表示・税額の端数・サービス料率は開卓の時に伝票へ固める（0113・check_group_due は checks の値を読む）／
 *  最終金額の丸め（端数・精算の丸め単位・丸め方）は固めない＝開いている伝票にも次の会計から効く（0175 ★29・rules0175On の間だけ）。丸めを入金の後に固める直しは延長指名の後の束（0279）で字を替える */
export function taxSavedTextOf(roundLive: boolean, frozenAfterPay = false): string {
  if (roundLive && frozenAfterPay) return "税設定を保存しました（税区分・価格表示・税額の端数・サービス料率は、新しく開く伝票から効きます。開いている伝票は開卓の時の設定のままです。最終金額の丸め（端数・精算）は、入金のまだ無い伝票には次の会計から効きます。入金のあった伝票は最初の入金の時の丸めのままです）"; // ★0282（32／145／149 案 A）
  return roundLive
    ? "税設定を保存しました（税区分・価格表示・税額の端数・サービス料率は、新しく開く伝票から効きます。開いている伝票は開卓の時の設定のままです。最終金額の丸め（端数・精算）は、開いている伝票にも次の会計から効きます）"
    : "税設定を保存しました（開卓済みの伝票には影響しません）";
}
