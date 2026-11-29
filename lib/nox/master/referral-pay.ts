// ★食い違い 233（Agoora の決め 2026-11-29・案 A）: 紹介料の支払（マスタ「紹介者」の未払一覧）の断りの文。DB を知らない。
//   関数 referral_payout_pay は、払い方が「当日現金」（cash_daily）のとき、払う時刻の営業日の日報が締め済みなら 'day closed' を返す
//   （締め解除フローを使う店・解除していないとき＝伝票の書込と同じ関所 assert_day_open）。「月締め」は止まらない。
//   一括（referral_payouts_pay_bulk）は 1 件ずつ同じ関数を呼ぶ＝1 件でも断られたら全部戻る（1 件も支払っていない）。
//   共通の写像（lib/nox/ui/rpc-err.ts の 'day closed'＝「この営業日は締め済みです」）は変えない＝ほかの画面の文は動かさない
//   （lib/nox/register/closed-void.ts の VOID_DAY_CLOSED_TEXT と同じ置き方＝裁定526）。
import { rpcErrJa } from "@/lib/nox/ui/rpc-err";

/** 関数が 'day closed' を返したとき＝決めの文の向き（日報の締めを解除してから） */
export const REFERRAL_PAY_DAY_CLOSED_TEXT = "今日の営業日の日報は締め済みのため、当日現金では支払えません。日報の締めを解除してから支払ってください（支払った後に、日報の再締めが要ります）。";
/** まとめて支払うときに後ろへ足す文（一括は 1 件でも断られたら全部戻る） */
export const REFERRAL_PAY_BULK_NONE_TEXT = "選んだ紹介料は 1 件も支払っていません。";

/** 紹介料の支払の関数（referral_payout_pay／referral_payouts_pay_bulk）が返す語 → 画面の文。bulk＝まとめて支払うとき */
export function referralPayErrJa(msg: string | undefined | null, bulk = false): string {
  if (msg && msg.includes("day closed")) return REFERRAL_PAY_DAY_CLOSED_TEXT + (bulk ? REFERRAL_PAY_BULK_NONE_TEXT : "");
  return rpcErrJa(msg);
}
