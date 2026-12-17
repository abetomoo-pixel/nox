// ★食い違い 111（2026-12-01）: 在籍の解除・再雇用のあとのログインの止め（/api/auth/retire の ban／unban）の文と、止めを外し直すボタンを出す条件。DB を知らない純関数（verify と共有）。
//   前は unban の失敗でも「（ログインの失効は後で再実行できます）」と出て（言葉が逆）、再雇用の後はボタンが「在籍を解除」に変わるため、やり直す道が無かった。

/** route が失敗したときに、前の文の後ろに足す注記（ban と unban で分ける） */
export const retireAuthFailNoteOf = (mode: "ban" | "unban"): string =>
  mode === "ban"
    ? "（ログインを止めることができませんでした。スタッフを開いて「ログインの止めをやり直す」からやり直せます）" /* ★G-2（12/6・26）: 失敗の文は赤（Toast の種別＝「できません」で error）・unban と同じ形 */
    : "（ログインの止めを外すことができませんでした。スタッフを開いて「ログインの止めを外し直す」からやり直せます）"; // ★12/01 17:22 相談役「失敗の文は赤」: 前の文（「再雇用しました」）の後ろに付く＝Toast の判定（components/ui/toast.tsx の ERROR_WORDS）が赤にする語「できません」を入れる

/** 「ログインの止めを外し直す」を出すか＝在籍中・自分でない・再雇用と同じ幅（オーナーと管理者は全員・店長は自店のスタッフだけ＝一覧は自店だけ） */
export const unbanRedoShownOf = (a: { isActive: boolean; isSelf: boolean; isOwner: boolean; role: string }): boolean =>
  a.isActive && !a.isSelf && (a.isOwner || a.role === "staff");

/** ★食い違い 112（束 L・12/3）: 兼務（キャストとしても在籍中）でログインを止めなかった時に、成功の文の後ろに足す注記（route の banned:false・reason 'other active role'） */
export const RETIRE_OTHER_ROLE_NOTE_STAFF = "（キャストとしても在籍中のため、ログインは止めていません。キャストとしてのログインは続きます）";
/** ★r3 377（12/9）: route（/api/auth/retire）は ban の後のセッションの削除に失敗すると 200 と warn を返す＝前は画面が warn を読まず成功だけを出した（124 と同じ形）。ログインは止まっているが、開いている画面は印の期限まで残る */
export const RETIRE_SESSIONS_WARN_NOTE = "（ログインは止めました。ただ、開いている画面のログインを切れませんでした＝その画面は印の期限まで開いたままのことがあります。「ログインの止めをやり直す」から、もう一度切れます）";
export const retireWarnOf = (j: { warn?: unknown } | null | undefined): boolean => typeof j?.warn === "string" && j.warn.length > 0;
export const RETIRE_OTHER_ROLE_NOTE_CAST = "（スタッフとしても在籍中のため、ログインは止めていません。スタッフとしてのログインは続きます）";
/** ★食い違い 112：在籍を解除する前の確かめの文（前＝「ログイン権限が即時に失効します」＝兼務の人は止まらない・出し済みの印は期限まで残る）
 *  ★114（裁定588）: 店の端末（キオスク）の PIN も消える事（staff_deactivate が staff_pin を消す＝0228:208）を 1 文で足す＝キャストの退店の窓（casts-board.tsx の「キオスク打刻ができなくなります」）とそろえる */
export const STAFF_RETIRE_CONFIRM = (name: string): string =>
  `${name} の在籍を解除しますか？（ログインを止めます。店の端末（タブレット）の PIN も消え、店の端末での打刻ができなくなります。開いている画面は、次に読み込んだ時にログインの画面へ戻ります・LINE の連携も外れます・削除はされません。キャストとしても在籍中の人は、キャストとしてのログインは続きます）`;
/** ★食い違い 26（束 L・12/3）: 在籍していない人の「ログインの止めをやり直す」（route の ban をもう一度・セッションも消す） */
export const banRedoShownOf = (a: { isActive: boolean; isSelf: boolean; isOwner: boolean; role: string }): boolean =>
  !a.isActive && !a.isSelf && (a.isOwner || a.role === "staff");
export const BAN_REDO_CONFIRM = (name: string): string =>
  `${name} のログインの止めをやり直しますか？（退店・在籍の解除のときに止められなかった人のための操作です。何度押しても同じです）`;
export const BAN_REDO_DONE = "ログインの止めをやり直しました（開いている画面は、次に読み込んだ時にログインの画面へ戻ります）";

/** 押す前の確かめの文 */
export const UNBAN_REDO_CONFIRM = (name: string): string =>
  `${name} のログインの止めを外し直しますか？（再雇用のときに外せなかった人のための操作です。在籍中の人なら、何度押しても同じです）`;

/** 通ったときの文 */
export const UNBAN_REDO_DONE = "ログインの止めを外しました（本人は次のログインから入れます）";
