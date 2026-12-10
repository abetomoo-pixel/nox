// ★売掛の束（食い違い 237・238・PLAN_AR_1208 Q4・Q6・Q7・Agoora 12/8「全部推奨で」）: 日報の売掛タブの字と出し分け（DB を知らない）。
//   receivable_collect（0297）は、今の営業日より先の日付を 'bad date'・締めた営業日（解除中でない）を 'day closed' で断る（旗 reopen_flow に関係なく）。
//   共通の写像（lib/nox/ui/rpc-err.ts の 'day closed'＝「この営業日は締め済みです」）は変えない＝ここで売掛の回収の向きの文にする（referral-pay.ts と同じ置き方）。
import { rpcErrJa } from "@/lib/nox/ui/rpc-err";

/** 旗 reopen_flow が ON の店（解除がある）で、締めた日の回収を断られた時 */
export const AR_COLLECT_DAY_CLOSED_REOPEN_TEXT = "この営業日の日報は締め済みのため、売掛の回収を登録できません。日報の締めを解除してから登録してください（登録した後に、日報の再締めが要ります）。";
/** 旗 reopen_flow が OFF の店（解除が無い）で、締めた日の回収を断られた時 */
export const AR_COLLECT_DAY_CLOSED_NEXT_TEXT = "この営業日の日報は締め済みのため、売掛の回収を登録できません。次の営業日になってから登録してください（その日の日報に入ります）。";
/** 先の日付（Q7） */
export const AR_COLLECT_BAD_DATE_TEXT = "回収の日付が今日の営業日より先です。今日の営業日で登録してください。";

/** 回収（receivable_collect）の断り → 画面の文。reopenFlow＝店の旗 reopen_flow */
export function arCollectErrJa(msg: string | undefined | null, reopenFlow: boolean): string {
  if (msg && msg.includes("day closed")) return reopenFlow ? AR_COLLECT_DAY_CLOSED_REOPEN_TEXT : AR_COLLECT_DAY_CLOSED_NEXT_TEXT;
  if (msg && msg.includes("bad date")) return AR_COLLECT_BAD_DATE_TEXT;
  if (msg && msg.includes("bad amount")) return "回収額が残額を超えています";
  return rpcErrJa(msg);
}

/** 238（0298 の後）: 印の付いた売掛の表示＝「◯月の給与で天引き予定」（引く月が空の古い行は「次回給与で天引き予定」） */
export function arDeductLabelOf(deductPeriod: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})$/.exec(deductPeriod ?? "");
  return m ? `${Number(m[1])}年${Number(m[2])}月の給与で天引き予定` : "次回給与で天引き予定";
}

/** 印を外す（receivable_unmark_deduct）の断り → 画面の文 */
export function arUnmarkErrJa(msg: string | undefined | null): string {
  if (msg && msg.includes("not marked")) return "この売掛には給与天引きの印がありません（回収済み・取消済みの売掛を含む）。画面を読み直してください。";
  return rpcErrJa(msg);
}
/** 印を外した時の文 */
export const arUnmarkDoneOf = (name: string | null | undefined): string => `${name ?? "本人"} さんの売掛の給与天引きの印を外しました（すでに引いた分はそのままです・残りは回収で扱えます）。`;
