// ★束 T（裁定579 の 3 つ目・330 追補2 の 2 を直す）: 店舗設定 › 店舗情報＝住所・電話の編集の正本（DB の持ち方は変えない）。DB を知らない純関数。
//   住所・電話＝settings_json.receipt_address／receipt_tel（保存＝set_store_receipt_profile・4 つを上書きする関数＝フッタと settings_json.invoice_reg_no は読み込んだ値をそのまま送り返す＝原則 7）。
//   インボイス登録番号は料金・会計 › 会計設定（set_store_tax_config）のまま＝ここでは扱わない（裁定597）。
export type StoreContact = { address: string; tel: string; footer: string; sjRegNo: string };
export const contactOf = (row: Record<string, unknown> | null | undefined): StoreContact => {
  const sj = (row?.settings_json ?? {}) as Record<string, unknown>;
  const s = (v: unknown) => (typeof v === "string" ? v : "");
  return { address: s(sj.receipt_address), tel: s(sj.receipt_tel), footer: s(sj.receipt_footer), sjRegNo: s(sj.invoice_reg_no) };
};
/** 住所・電話の保存の引数（フッタと settings_json の番号は読み込んだ値のまま） */
export const receiptArgsOf = (storeId: string, form: { address: string; tel: string }, cur: StoreContact) => ({ p_store_id: storeId, p_address: form.address, p_tel: form.tel, p_reg_no: cur.sjRegNo, p_footer: cur.footer });
export function contactErrJa(msg: string): string | null {
  if (msg.includes("billing locked")) return "ご利用プランが停止中のため保存できません";
  if (msg.includes("bad reg_no")) return "登録番号は T＋数字13桁で入力してください";
  if (msg.includes("forbidden")) return "権限がありません";
  return null;
}
export const CONTACT_NOTE = "住所・電話はここで編集します（レシートと領収書に印字します）。インボイス登録番号と「登録済み／未登録」は 料金・会計 › 会計設定 で設定します。登録番号は「登録済み」の店だけ印字されます。";
