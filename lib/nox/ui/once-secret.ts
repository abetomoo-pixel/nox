// ★SETUPPW（12/9 起草）: パスワードを 1 回だけ出す画面の字の 1 か所。字は新しく作らない＝今の画面の字を引いた（引いた元の file:line は各定数の注）。
//   この束で読むのは初期設定の完了画面とスタッフの編集の窓の出し直しだけ。ほかの画面（キャスト・スタッフの追加・端末）は今の直書きのまま
//   （端末の字は検査 m3・n1-1203 の pin がある）＝字が離れないかは verify-nox-setuppw の (1) が見張る。直書きをここへ寄せるのは pin の張り替えと一緒の別の便。

/** 閉じる（離れる）前の確かめ。staff-board.tsx:296・:329／casts-board.tsx:801／kiosk-device-panel.tsx:214 の 4 か所が同じ字。 */
export const ONCE_CLOSE_CONFIRM = "閉じると、このパスワードは二度と表示できません。控えましたか？";

/** 出ている間の注意の頭。casts-board.tsx:1792／staff-board.tsx:870／kiosk-device-panel.tsx:410 の 3 か所が同じ頭。 */
export const ONCE_ALERT_HEAD = "このパスワードは再表示できません。";

/** 注意の 1 文＝頭＋「{渡す相手}に安全に渡してください。」（casts-board.tsx:1792「キャストに」・staff-board.tsx:870「スタッフに」の型）。 */
export const onceAlertOf = (to: string): string => `${ONCE_ALERT_HEAD}${to}に安全に渡してください。`;

/** 閉じた後の 1 行の型＝「{物}は、{いつ}の直後の{どこ}にだけ表示されます。閉じた後は、もう表示されません」（staff-board.tsx:411・:323／casts-board.tsx:789 の型）。 */
export const onceAfterLineOf = (thing: string, when: string, where: string): string => `${thing}は、${when}の直後の${where}にだけ表示されます。閉じた後は、もう表示されません`;
