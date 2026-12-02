// ★食い違い 111（2026-12-01）: 在籍の解除・再雇用のあとのログインの止め（/api/auth/retire の ban／unban）の文と、止めを外し直すボタンを出す条件。DB を知らない純関数（verify と共有）。
//   前は unban の失敗でも「（ログインの失効は後で再実行できます）」と出て（言葉が逆）、再雇用の後はボタンが「在籍を解除」に変わるため、やり直す道が無かった。

/** route が失敗したときに、前の文の後ろに足す注記（ban と unban で分ける） */
export const retireAuthFailNoteOf = (mode: "ban" | "unban"): string =>
  mode === "ban"
    ? "（ログインの失効は後で再実行できます）"
    : "（ログインの止めを外すことができませんでした。スタッフを開いて「ログインの止めを外し直す」からやり直せます）"; // ★12/01 17:22 相談役「失敗の文は赤」: 前の文（「再雇用しました」）の後ろに付く＝Toast の判定（components/ui/toast.tsx の ERROR_WORDS）が赤にする語「できません」を入れる

/** 「ログインの止めを外し直す」を出すか＝在籍中・自分でない・再雇用と同じ幅（オーナーと管理者は全員・店長は自店のスタッフだけ＝一覧は自店だけ） */
export const unbanRedoShownOf = (a: { isActive: boolean; isSelf: boolean; isOwner: boolean; role: string }): boolean =>
  a.isActive && !a.isSelf && (a.isOwner || a.role === "staff");

/** 押す前の確かめの文 */
export const UNBAN_REDO_CONFIRM = (name: string): string =>
  `${name} のログインの止めを外し直しますか？（再雇用のときに外せなかった人のための操作です。在籍中の人なら、何度押しても同じです）`;

/** 通ったときの文 */
export const UNBAN_REDO_DONE = "ログインの止めを外しました（本人は次のログインから入れます）";
