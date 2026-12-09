// 課金ゲート由来の文言（単一定義・設計書 v1 §5）。
//   DB は英字トークン 'billing locked' を raise する（対象94本の共通形）。UI/route はこの定数へ寄せる。
//   ★既存7箇所（register 3・kiosk 1・receipts/analytics/shift 3）を本定数へ置換＝新規は定数参照のみ。
// ★下書き 12/8（食い違い 172 案 A）: 前「ご利用プランの制限で更新できません（管理者にご確認ください）」＝辞書 lib/nox/errors の 'billing locked' の字 1 つに揃える
export const BILLING_LOCKED_MSG = "ご契約の状態により、この操作は現在できません";

/** kiosk（店頭端末）向け＝宛先が「管理者」ではなく現場の「責任者」になる（現行文言を維持）。
 *  ★下書き 12/8（食い違い 172 案 A・相談役 12/8）: 前「ご利用プランの制限で更新できません（責任者にご確認ください）」＝辞書の字にそろえ、端末だけ「責任者に」の言い分けを残す。使う所＝端末の画面そのもの（app/kiosk/page.tsx の打刻・休憩・components/nox/kiosk-unlock-pad.tsx のロックの解除・app/kq/kq-client.tsx の QR） */
export const BILLING_LOCKED_MSG_KIOSK = "ご契約の状態により、この操作は現在できません。責任者にお伝えください";

/** route 側 402 のエラーコード（client の分岐に使う・BANZEN 同型）。 */
export const BILLING_LOCKED_CODE = "billing_read_only";

/** RPC の error.message が課金ゲート由来かの判定（単一ソース）。 */
export function isBillingLocked(message: string | null | undefined): boolean {
  return !!message && message.includes("billing locked");
}
