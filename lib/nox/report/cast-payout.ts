// ★締めの欄の現金支出の読み直し（12/25 11:45 から店長・経営者・スタッフも同じ）。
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
/** ★締める直前の読み直し（12/25 11:00）: 画面の数と読み直した数を比べる。null＝同じ（そのまま進む）。変わっていれば知らせる字。 */
export function castPayoutMovedTextOf(old: CastPayoutSum | null, now: CastPayoutSum): string | null {
  const pay = old?.cash_payout !== now.cash_payout, okuri = old?.okuri_expense !== now.okuri_expense;
  if (!pay && !okuri) return null;
  return `${[pay && "現金支出", okuri && "送迎費（店負担）"].filter(Boolean).join("と")}の合計が変わりました。数を確かめてから、もう一度押してください。`;
}
/** 諸経費の欄＝自動で入った送迎費（店負担）のままの時だけ新しい額にする。手で入れた額は変えない */
export const okuriExpenseAfterOf = (expense: number, oldSum: number, newSum: number): number => (expense === oldSum ? newSum : expense);
/** ★12/25 11:45: 店長・経営者・スタッフの締めの欄で、4 つの読みのどれかが読めない時の字（0 円と見なさない） */
export const PAYOUT_UNREADABLE = "現金支出の合計を読めません。もう一度押すか、画面を開き直してください。";
/** 締める途中の窓で送りを記録した後の、確かめの窓の 1 行 */
export const OKURI_DONE_NOTE = "今記録した送りを入れた数です。確かめてから締めてください。";
