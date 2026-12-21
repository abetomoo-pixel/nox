// ★便 E（相談役 12/21 夜の 7 の 3）: 商品の編集の窓の［新規に戻す］を［この商品を元に新しく作る］にした字。動きは前のまま（今の中身を残し、名前・発注点・分類を空にして新しい商品の形にする）。
//   押した後の題は「商品を追加（元：○○）」・題の下にふつうの色の断り。確かめの窓は出さない。
export const PRODUCT_ADD_TITLE = "商品を追加";
export const PRODUCT_FROM_LABEL = "この商品を元に新しく作る";
export const PRODUCT_FROM_NOTE = "新しい商品として登録されます。やめる時は ✕ で閉じてください";
/** 題：編集中は「商品を編集」・元のある追加は「商品を追加（元：○○）」・ふつうの追加は「商品を追加」 */
export function productModalTitleOf(editing: boolean, from: string | null): string {
  return editing ? "商品を編集" : from != null ? `${PRODUCT_ADD_TITLE}（元：${from}）` : PRODUCT_ADD_TITLE;
}
