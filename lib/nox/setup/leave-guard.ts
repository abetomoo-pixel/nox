// ★SETUPPW（12/9 起草・版 1b＝相談役 12/9 の足し A）: 初期設定の完了画面＝発行したログイン ID と初期パスワードを出している間は、離れる前に確かめる。
//   字はほかの「1 回だけ出す」画面とそろえる（lib/nox/ui/once-secret.ts の 1 か所から読む）。新しい字は作らない。
//   離れる道（setup-wizard.tsx）：「ホームへ」（a href）・「設定を見直す」（go(0)）・帯の店の切り替え（StoreSwitcher の beforeLeave）・
//   ブラウザの戻る（popstate＝見張りの履歴を 1 つ積む）・タブを閉じる／再読み込み（beforeunload＝字はブラウザの決まった字＝出る事だけを決まりにする）。
import { ONCE_CLOSE_CONFIRM, onceAfterLineOf, onceAlertOf } from "@/lib/nox/ui/once-secret";

/** 一覧の見出し＝setup-wizard.tsx:819 の今の字の前半（括弧の中は下の 2 行が受け持つ）。 */
export const SETUP_ISSUED_TITLE = "発行したログイン ID と初期パスワード";
/** 出ている間の注意＝ほかの窓の型（casts-board.tsx:1792・staff-board.tsx:870）。渡す相手の「本人に」は setup-wizard.tsx:682「本人に渡してください」から。 */
export const SETUP_ISSUED_ALERT = onceAlertOf("本人");
/** 閉じた後の 1 行の型を、完了画面に出しておく（離れた先のホームには 1 行を出す場所が無い＝離れる前に読める所へ）。 */
export const SETUP_ISSUED_AFTER = onceAfterLineOf("初期パスワード", "完了", "画面");
/** 離れる前の確かめ（ほかの 4 か所と同じ字）。 */
export const SETUP_LEAVE_CONFIRM = ONCE_CLOSE_CONFIRM;

/** 帯の店の切り替えの横の字（完了画面の前）＝setup-wizard.tsx:352 の今の字のまま。 */
export const SETUP_SWITCH_NOTE = "ほかの店の画面へは、ここで店を選ぶと戻れます（この店の入力は自動保存されています）。";
/** 完了画面の後＝下書きを消している（setup-wizard.tsx:278〜279）ので、括弧の中（自動保存）を外す。残りは :352 の字のまま。 */
export const SETUP_SWITCH_NOTE_DONE = "ほかの店の画面へは、ここで店を選ぶと戻れます。";

/** 確かめが要るか＝完了画面で、この画面の中に発行した物が 1 つ以上ある時だけ（発行が 0 なら今のまま離れる）。 */
export const setupLeaveGuardOn = (isDone: boolean, issuedCount: number): boolean => isDone && issuedCount > 0;
