// ★332（裁定408 追補1・Agoora 2026-11-29「VIP 用の延長パターンがある店では重ねない。無い店だけ足す。」）: VIP 料金の「延長 1 回あたり」の表示の部品。DB を知らない純関数。
//   額と単位は伝票の凍結値（checks.vip_ext_snap＝開卓か VIP への席の移動でサーバが決める・null＝足さない）。権威はサーバ（check_extension_add／check_time_charge_apply）＝ここは見積と明細の語だけ。
//   mig（vip_ext_332）を当てる前は列が無い＝undefined＝0 円＝今までどおり。

/** サーバが足す行の名前（手動の店）。自動延長の店は後ろに「 #2」のようにブロックの番号が付く */
export const VIP_EXT_LINE_NAME = "VIP 料金（延長）";

export type VipExtSnap = { amount: number; unit: string; rule_id?: string | null; from?: string | null };

/** VIP 料金の行のうち、延長 1 回あたりの行か（入店の VIP 料金の行は false） */
export const isVipExtLineName = (name: string | null | undefined): boolean => typeof name === "string" && name.startsWith(VIP_EXT_LINE_NAME);

/** 明細の語：入店の行＝「VIP 料金」（便 X13-G W-14 ④ のまま）・延長 1 回あたりの行＝サーバの名前のまま（「VIP 料金（延長）」「VIP 料金（延長） #2」） */
export const vipLineLabelOf = (name: string | null | undefined): string => (isVipExtLineName(name) ? (name as string) : "VIP 料金");

/** 延長 1 回につき足される VIP 料金の行の額（単価 × 人数（人ごと）か × 1（卓ごと））。凍結が無い・形が違う・額が 0 以下＝0 */
export function vipExtPerExtensionOf(snap: unknown, people: number | null | undefined): number {
  if (!snap || typeof snap !== "object") return 0;
  const s = snap as Partial<VipExtSnap>;
  const amount = typeof s.amount === "number" && Number.isInteger(s.amount) ? s.amount : 0;
  if (amount <= 0) return 0;
  const units = s.unit === "person" ? Math.max(1, people ?? 1) : 1;
  return amount * units;
}

/** 見積の表の下の注（足されるときだけ出す） */
export const vipExtEstimateNoteOf = (perExtension: number): string => `延長 1 回ごとに VIP 料金（延長）¥${perExtension.toLocaleString("en-US")} が加わります（加算と合計に入っています）。`;

/** ★字の便 2（伝票の画面・題 H）: 延長ごとの VIP 料金を状態の字で（説明は［？］NX-0453 へ） */
export const vipExtStateOf = (perExtension: number): string => `VIP 料金（延長）¥${perExtension.toLocaleString("en-US")}／回`;
