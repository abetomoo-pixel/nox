// ★144（Agoora 2026-11-29 の決め 7・紙の案のとおり）: 料金の画面の「VIP 席のサービス料率」の欄の純関数（DB を知らない）。
//   置き場＝stores.service_rate_by_seat（jsonb・{"VIP": 35} の形・鍵は席種 卓／カウンター／VIP・値は 0〜100 の整数）。
//   保存＝今ある set_store_profile（オーナー限定・白名単に service_rate_by_seat・関数は受けた object で列を丸ごと置き換える）＝新しい関数も mig も無い。
//   読む側（変えない）＝開卓の check_open（席種の率を伝票に凍結・無ければ店の率）と席の移動の check_move_seat（席種が変わるとき・移した時点の店の設定の率）。
//   初期設定（lib/nox/setup/v5.ts）は VIP 席があり率が店の率と違うときだけ { VIP: n } を書く＝同じ置き場・同じ形。

/** 欄の見出しと注（初期設定の欄の字は「サービス料（VIP 席）」・料金の画面は店の率の欄「サービス料率」に合わせて「VIP 席のサービス料率」） */
export const VIP_SERVICE_RATE_LABEL = "VIP 席のサービス料率";
export const VIP_SERVICE_RATE_HINT = "%（空欄＝サービス料率と同じ）";
export const VIP_SERVICE_RATE_NOTE = "VIP 席のサービス料率は、席種「VIP」の席で開いた伝票に使います（空欄のときはサービス料率）。変えた率は、次に開く伝票から反映されます（開いている伝票は開卓のときの率のまま。席種の違う席へ移したときは、移した時点の率になります）。";
export const VIP_SERVICE_RATE_OWNER_ONLY = "VIP 席のサービス料率を変えられるのはオーナーだけです。";
export const VIP_SERVICE_RATE_ERR = "VIP 席のサービス料率は 0〜100 の整数で入れてください（空欄＝サービス料率と同じ）";

/** set_store_profile が受ける席種の鍵（関数の検査と同じ 3 つ） */
const SEAT_KEYS = ["卓", "カウンター", "VIP"] as const;
const rateOf = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= 100 ? n : null;
};

/** 今の値 → 欄の字（"35"・入っていなければ ""）。関数と同じ順＝"VIP" → 小文字の "vip" */
export function vipServiceRateTextOf(bySeat: unknown): string {
  if (!bySeat || typeof bySeat !== "object" || Array.isArray(bySeat)) return "";
  const m = bySeat as Record<string, unknown>;
  const n = rateOf(m.VIP) ?? rateOf(m.vip);
  return n === null ? "" : String(n);
}

/** 欄の字の誤り（無ければ null）。空欄は可（＝店の率と同じ） */
export function vipServiceRateErrOf(text: string): string | null {
  const s = text.trim();
  if (s === "") return null;
  return /^[0-9]{1,3}$/.test(s) && Number(s) <= 100 ? null : VIP_SERVICE_RATE_ERR;
}

/** set_store_profile に送る service_rate_by_seat（列を丸ごと置き換える値）。
 *  今の値のうち関数が受ける鍵（卓・カウンター）はそのまま残し、VIP だけ欄の値にする（空欄＝VIP の鍵を外す）。
 *  関数が受けない鍵（小文字の "vip" など）と数でない値は送らない（送ると bad service_rate_by_seat で全部が断られる）。 */
export function serviceRateBySeatPatchOf(current: unknown, vipText: string): Record<string, number> {
  const out: Record<string, number> = {};
  const m = current && typeof current === "object" && !Array.isArray(current) ? (current as Record<string, unknown>) : {};
  for (const k of SEAT_KEYS) { if (k === "VIP") continue; const n = rateOf(m[k]); if (n !== null) out[k] = n; }
  const s = vipText.trim();
  if (s !== "" && vipServiceRateErrOf(s) === null) out.VIP = Number(s);
  return out;
}
