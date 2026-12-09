// ★0201f（裁定483・499-3）: マイナンバーの廃棄の候補の画面の言葉（言葉は「最後に報酬の支払いがあった年」＝Agoora 確定・「支払調書の対象になった年」は使わない）
export const MYNUMBER_LAST_PAY_YEAR_LABEL = "最後に報酬の支払いがあった年";
export const MYNUMBER_IN_SERVICE_LABEL = "在籍中・番号を使う予定が無いか確認してください";
// ★仮番号_mynumber_due_576（裁定576・2026-12-07）: 年数の設定は使わない＝最後に報酬の支払いがあった年の翌年 2 月 1 日（番号を使う事務が終わった目安・仮の線）から候補に出す
export const MYNUMBER_DISCARD_NOTE_0201F =
  "退店した人、または在籍中で報酬の支払いが途絶えた人のうち、最後に報酬の支払いがあった年（無ければ番号を登録した年）の翌年 2 月 1 日（番号を使う事務が終わった目安）を過ぎ、マイナンバーの登録が残っているキャスト。廃棄するかはオーナーが判断します。";
/** ★裁定576: 候補の日の見出し（「期限」の赤は使わない＝法の期限のように読めるため） */
export const MYNUMBER_DUE_LABEL = "消してよい目安";
/** 店の設定の年数（1〜20・既定 7）＝★裁定576 で画面からは外した（DB の set_store_profile は鍵を今も受ける＝rpc-err の訳と検査のために残す） */
export const MYNUMBER_RETENTION_DEFAULT = 7;
export function mynumberRetentionValidOf(v: string): boolean { return /^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 20; }
