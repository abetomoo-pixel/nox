// ★便 M3 M-29 ③（2026-10-29）: キオスク端末 API の英語の生文を日本語に（W-10 の型）。上限は 0190（kiosk_provision＝店舗×用途 3 台・無効は数えない）の前は 1 台。
// ★0271（Agoora 12/2 18:07 の決め＝全店 最大 5 台）: 店ごと 3 台 → 5 台（kiosk_provision／kiosk_reactivate の `>= 5`・無効は数えないのは同じ）。
// ★0190（2026-10-30）: 上限は kioskDeviceLimit()（フラグ true＝3・false＝1 → ★0271 で true＝5）で読む。KIOSK_DEVICE_LIMIT は 0190 前の値の pin（verify-nox-m3 が 1 を見る）＝新しい呼び手は使わない。
//   相対 import＝scripts/verify-nox-m3.ts が tsx（node）からこのファイルを読むため（"@/…" は解けない）。
import { mig0190On } from "../rules-0175/flag";
import { siteOriginOf } from "../line/liff-endpoint"; // ★束 N1（12/3）: kioskUrlOf
/** @deprecated 0190 前の pin（1 台）。現在の上限は kioskDeviceLimit() */
export const KIOSK_DEVICE_LIMIT = 1;
/** ★0190: 店舗×用途ごとの有効端末の上限（kiosk_provision／kiosk_reactivate の 'device limit' と同じ数）→ ★0192 で店舗ごと → ★0271 で 5 台 */
export function kioskDeviceLimit(): number { return mig0190On() ? 5 : 1; }
/** route／RPC の生文 → 日本語（status と用途名を添える） */
export function kioskErrJa(status: number, raw: string | undefined, purposeLabel: string): string {
  const m = raw ?? "";
  if (/already provisioned/.test(m)) return `この店舗の「${purposeLabel}」端末は上限（${kioskDeviceLimit()} 台）に達しています。不要な端末を無効化するか、認証情報を再発行してください`;
  if (/device limit/.test(m)) return `この店舗の端末は上限（${kioskDeviceLimit()} 台）に達しています。使っていない端末を無効化すると枠が空きます（削除しなくても数えません）。または既存の端末の認証情報を再発行してください`; // ★0190 → ★0271: 数は kioskDeviceLimit()・用途の名前は出さない（0192 で用途は無い）・無効は数えないことを書く
  if (/device bound/.test(m)) return "この端末アカウントは別の端末に固定されています（マスタ › スタッフ・システム › 店の端末 の「固定を解除」で解除）"; // ★0190
  if (/already active/.test(m)) return "この端末はすでに有効です"; // ★0190
  if (/still active/.test(m)) return "有効な端末は削除できません（先に無効化してください）"; // ★0190
  if (/already processed/.test(m)) return "同じ発行がすでに処理されています（画面を再読込してください）";
  if (/bad target/.test(m)) return "この利用者は端末アカウントにできません（人のアカウントは端末にしない）";
  if (/bad purpose/.test(m)) return "用途は「打刻」か「レジ」です";
  if (/device read failed/.test(m)) return KIOSK_READ_FAIL_TEXT; // ★便 B の画面の便（12/21 夕）: 無効化の頭の読みの失敗＝成功にしない
  if (/not found/.test(m)) return "端末が見つかりません（画面を再読込してください）";
  if (/device inactive/.test(m)) return "無効化した端末です（「再発行して有効化」を使ってください）";
  if (/forbidden|unauthenticated/.test(m) || status === 401 || status === 403) return "権限がありません（管理者のみ）";
  if (/billing locked/.test(m)) return "ご契約の状態により、この操作は現在できません" /* ★下書き 12/8（食い違い 172 案 A）: 前「ご契約の状態により書込ができません」＝辞書 lib/nox/errors の字へ */;
  if (/auth create failed|auth update failed/.test(m)) return `認証情報の作成に失敗しました（${m.replace(/^auth (create|update) failed: /, "")}）`;
  return `エラー(${status}): ${m || "不明"}`;
}
/** ★食い違い 124（束 L・12/3）: 無効化・削除は通ったが、端末アカウント（auth）のログインの止め・消去に失敗した時の字（赤）。成功の字の頭（「端末を無効化しました」など）で始めない＝画面は赤で出す */
export const KIOSK_BAN_FAIL_TEXT = "端末は無効化しましたが、端末アカウントのログインを止められませんでした（この端末では打刻もレジもできません）。「ログインの止めをやり直す」を押してください";
export const KIOSK_AUTH_DELETE_FAIL_TEXT = "端末は削除しましたが、端末アカウントを消せませんでした（ログインは止まっています）。消し直しは運営に連絡してください";
/** ★便 B の画面の便（相談役 12/21 夕）: 無効化の頭で端末を読めなかった時（無効化していない・赤） */
export const KIOSK_READ_FAIL_TEXT = "端末を読めなかったので、無効化していません。もう一度「無効化」を押してください";
/** ★同: 「再発行して有効化」でログインの側が失敗した時の足し（有効にしていない＝前は有効のまま止まっていた） */
export const KIOSK_REACTIVATE_KEPT_OFF = "端末は無効のままです（有効にしていません）。もう一度「再発行して有効化」を押してください";
export const KIOSK_BAN_REDO_LABEL = "ログインの止めをやり直す";
/** ★束 N1（12/3）: 認証情報の窓の案内の URL＝site 固定の 1 値（NEXT_PUBLIC_SITE_URL・無ければ今の origin）＋ /kiosk（本番＝https://noxapp.jp/kiosk） */
export const kioskUrlOf = (fallbackOrigin: string): string => `${siteOriginOf(fallbackOrigin)}/kiosk`;
/** ★束 N1 門の前（12/3 決め 8-1）: 認証情報の窓の「コピー」で写す字＝ログイン ID・初期パスワード・開く URL（kioskUrlOf の値）の 3 行 */
export const kioskCopyTextOf = (loginEmail: string, password: string, url: string): string => `${loginEmail}\n${password}\n${url}`;
