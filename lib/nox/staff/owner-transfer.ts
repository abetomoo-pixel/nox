// ★門 17（相談役 12/14 夜便 3 決め 3・319【重大】）: オーナーの譲渡の窓（純関数と字・DB を知らない）。
//   前は staff-board の「オーナーを譲渡」が !mig0193On() の時だけ出た＝旗 0193 が true の本番では窓を開く道が無かった（owner_transfer は本番にある）。
//   旗 true の時の相手は管理者だけ（役割の変更の確かめの字＝「管理者は管理者と同じ権限＝解約・移譲・契約と請求・管理者任命だけ不可」＝移譲はオーナーだけ・相手は管理者に任命してから）。
//   旗 false の時は前のまま（owner_transfer と同じ条件＝有効な管理者／店長）。
export function transferTargetOkOf(role: string, mig0193: boolean): boolean {
  return mig0193 ? role === "admin" : role === "admin" || role === "manager";
}

/** 窓の字（字とヘルプの決まり＝見出し・相手を選ぶ欄・戻せない事の 1 行・ボタン。請求先は［？］の題＝本文はマニュアル用の CC） */
export const OWNER_TRANSFER_TEXT = {
  title: "オーナーを譲渡",
  pick: "譲渡する相手",
  warn: "譲渡すると、自分では元に戻せません。",
  go: "譲渡する",
  billingQ: "オーナーを譲渡すると、NOX の請求先も替わりますか？",
} as const;
