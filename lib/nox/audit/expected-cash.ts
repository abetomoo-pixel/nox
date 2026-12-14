// ★門 17（485）: 監査 › 会計・現金監査 の「予定現金」＝日報の締め（daily_report_close／daily_report_reclose の v_diff）と同じ並び。
//   予定現金 ＝ 準備金 ＋ 現金売上 ＋ 回収現金（ar_collected） − 諸経費 − 現金支払 − 紹介料の当日現金払い（referral_cash_payout）。
//   実査差（diff）は DB の確定値のまま（画面で数え直さない）。この関数は「予定現金」の列だけ。
export type ExpectedCashInput = { cash_float: number; cash: number; ar_collected?: number | null; expense: number; cash_payout: number; referral_cash_payout?: number | null };
export function auditExpectedCashOf(d: ExpectedCashInput): number {
  return (d.cash_float ?? 0) + (d.cash ?? 0) + (d.ar_collected ?? 0) - (d.expense ?? 0) - (d.cash_payout ?? 0) - (d.referral_cash_payout ?? 0);
}
