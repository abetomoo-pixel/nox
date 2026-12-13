// ★門 11（相談役 12/13 02:50 の 3・10:15）: 検査のログインの失敗を字で出して、その場で止める（投げる＝呼ぶ側の finally の後始末は走る）。
//   ログインの回数の上限（Supabase の「Request rate limit reached」）のときは「環境の訳」の 1 行を足す＝permission denied の赤に化けない。
//   本番の DB（検証用の会社 NOX-VERIFY-*）に繋ぐ検査で使う。
import type { SupabaseClient } from "@supabase/supabase-js";

export const LOGIN_LIMIT_JA = "環境の訳：ログインの回数の上限（本番の DB・検証用の会社 NOX-VERIFY-*）";

/** ログインの失敗の字（上限なら環境の訳を足す）。純関数 */
export function loginFailTextOf(label: string, message: string): string {
  return `ログインに失敗（${label}）: ${message}${/rate limit/i.test(message) ? `／${LOGIN_LIMIT_JA}` : ""}`;
}

/** signInWithPassword の error を見て、失敗なら字を出して投げる */
export async function signInOrThrow(c: SupabaseClient, creds: { email: string; password: string }, label: string): Promise<void> {
  const { error } = await c.auth.signInWithPassword(creds);
  if (error) { const t = loginFailTextOf(label, error.message); console.error(t); throw new Error(t); }
}
