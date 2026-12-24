// ★0366（12/25）: 締めの許可が在るキャストの締めの欄。ほかの人の行は読めない（RLS）ので、合計だけを関数から受け取る。だれに幾ら・4 つの行ごとの額は出さない。
export type CastPayoutSum = { cash_payout: number; okuri_expense: number };
export const CAST_PAYOUT_ROW = "店の全員分の合計";
export const CAST_PAYOUT_NOTE = "だれに幾らかは、店長の画面で見られます。";
export const CAST_PAYOUT_UNREADABLE = "現金支出の合計を読めません。もう一度開くか、店長に締めてもらってください。";
/** 関数の答え（1 行）を読む。形が違う・空・エラーは null＝読めない（0 円と見なさない） */
export function castPayoutSumOf(data: unknown, error: unknown): CastPayoutSum | null {
  if (error) return null;
  const r = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null | undefined;
  if (!r || r.cash_payout == null || r.okuri_expense == null) return null;
  const c = Number(r.cash_payout), o = Number(r.okuri_expense);
  return Number.isSafeInteger(c) && Number.isSafeInteger(o) && c >= 0 && o >= 0 ? { cash_payout: c, okuri_expense: o } : null;
}
export const castPayoutWithOtherOf = (s: CastPayoutSum, other: number): number => s.cash_payout + Math.max(0, Math.trunc(other || 0));
