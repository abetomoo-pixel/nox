// ★追補 2 同乗 R-7（裁定423 候補・0175 v2 ★27）: キオスク端末の拡張の純関数＝ホームのタイル（店設定 kiosk_features）・無操作の自動ロック（kiosk_idle_sec）・PIN だけの解除の結果。
//   RULES_0175_APPLIED=false の間は従来（/kiosk＝打刻だけ・/kiosk-register＝操作担当を選んで PIN・15 分）。
// ★0190 フラグ true 便（裁定435・2026-10-30）: キオスク＝日常業務の端末＝出退勤／レジ／シフト／在庫／日報の 5 タイル（給与・マスタ・顧客・分析・監査は出さない）。
//   在庫・日報は mig0190On() のときだけタイルに出る（店設定 kiosk_features の無いキーは true）。
import { mig0190On, mig0201rOn } from "./flag"; // ★0194: 在庫タイル（kiosk_stock_levels）／★0201r: ロックの残り
export type KioskFeature = "punch" | "register" | "shift" | "inventory" | "report";
export const KIOSK_FEATURES_ALL: readonly KioskFeature[] = ["punch", "register", "shift", "inventory", "report"];
export const KIOSK_FEATURE_LABEL: Record<KioskFeature, string> = { punch: "出退勤", register: "レジ", shift: "シフト", inventory: "在庫", report: "日報" };
/** ★裁定469（M-128・2026-11-09＝裁定460 改）: レジ／シフト／在庫／日報のタイル＝PIN → 本人セッション（kiosk_person_claim）で**本店の同じページ**を開く（簡易画面 /kiosk-register・/kiosk-shift・/kiosk-inventory・/kiosk-report は廃止＝/kiosk へ戻す）。出退勤は名前選択＋PIN のまま */
export const KIOSK_FEATURE_HREF: Record<KioskFeature, string> = { punch: "/kiosk", register: "/register", shift: "/shift", inventory: "/master/stock", report: "/report" };
/** ホームのタイル＝店設定で ON のものだけ（無いキーは true・出退勤は常に先頭）。with0190=false（0190 前）は従来の 3 つ */
export function kioskTilesOf(settings: Record<string, unknown> | null | undefined, with0190: boolean = mig0190On()): KioskFeature[] {
  const f = (settings?.kiosk_features ?? {}) as Record<string, unknown>;
  const all = with0190 ? KIOSK_FEATURES_ALL : (["punch", "register", "shift"] as KioskFeature[]);
  return all.filter((k) => f[k] !== false);
}
/** ★裁定468（M-127・2026-11-09）: ホームのタイルは店の設定に従う＝出退勤＝打刻方法「店の端末で押す」（punch_methods.kiosk）ON かつ打刻しない店（punch_mode='store'）でない・
 *  レジ＝店の端末でのレジ使用（kiosk_features.register≠false）・シフト／在庫／日報＝公開（kiosk_features の鍵≠false・無い鍵は ON）。0 個＝PIN の案内とボタンだけ（page 側）。
 *  判定の鍵は本店と同じ（opsProfileOf の punch_methods・punchModeOf・kiosk_features）。 */
export function kioskHomeTilesOf(settings: Record<string, unknown> | null | undefined, punchMethods: { kiosk: boolean } | null | undefined, storeDecides: boolean, with0190: boolean = mig0190On()): KioskFeature[] {
  const base = kioskTilesOf(settings, with0190);
  const punchOn = !!punchMethods?.kiosk && !storeDecides;
  return base.filter((k) => k !== "punch" || punchOn);
}
/** タイルを描くか＝1 つ以上（出退勤だけのときは描かない＝その画面自体が出退勤） */
export const kioskTilesShownOf = (tiles: readonly KioskFeature[]): boolean => tiles.length >= 1 && !(tiles.length === 1 && tiles[0] === "punch");
/** ★下書き 12/8（食い違い 34 案 A）: 設定の画面（スタッフ・システム › キオスク端末「この端末で使う機能」）の今の値＝無い鍵は ON（kioskTilesOf と同じ読み）。 */
export function kioskFeaturesStateOf(settings: Record<string, unknown> | null | undefined): Record<KioskFeature, boolean> {
  const f = (settings?.kiosk_features ?? {}) as Record<string, unknown>;
  return Object.fromEntries(KIOSK_FEATURES_ALL.map((k) => [k, f[k] !== false])) as Record<KioskFeature, boolean>;
}
/** ★下書き 12/8（食い違い 34）: set_store_profile の patch＝5 つの鍵を常に明示（関数は kiosk_features を鍵ごと置き換える＝0233:847） */
export const kioskFeaturesPatchOf = (st: Record<KioskFeature, boolean>): { kiosk_features: Record<KioskFeature, boolean> } => ({ kiosk_features: Object.fromEntries(KIOSK_FEATURES_ALL.map((k) => [k, st[k] === true])) as Record<KioskFeature, boolean> });
export const KIOSK_FEATURES_SAVED_MSG = "この端末で使う機能を保存しました（店の端末のホームは次に開いたときから変わります）";
export const KIOSK_NO_TILES_NOTE = "この端末で使える機能は店の設定で OFF です（スタッフは PIN で本人の画面を開けます）";
export const KIOSK_PUNCH_OFF_NOTE = "この端末では出退勤の打刻を使いません（店の設定＝打刻方法）";
/** タイルの行き先がこの便で開くか（シフト・在庫・日報の本体は K client 第 2 便＝今は案内画面） */
export const KIOSK_FEATURE_READY: Record<KioskFeature, boolean> = { punch: true, register: true, shift: true, inventory: true /* ★裁定469: 本店の /master/stock を開く＝0194 に依らず */, report: true }; // ★0194（裁定445 ③）: 在庫＝読取の本体（kiosk_stock_levels） // ★K client 第 2 便（2026-11-02）: シフト・日報は本体（読取）＝ready・在庫は DDL 待ち
/** 無操作で自動ロックする秒数＝店設定 kiosk_idle_sec（60〜900・既定 180） */
export function kioskIdleSecOf(settings: Record<string, unknown> | null | undefined, fallback = 180): number {
  const v = settings?.kiosk_idle_sec;
  return typeof v === "number" && v >= 60 && v <= 900 ? Math.trunc(v) : fallback;
}
/** ★0201m（2026-11-16）: 「名前を選んで入る」一覧の役割の表示（オーナー・管理者・店長・スタッフ・キャスト） */
export const UNLOCK_ROLE_LABEL: Record<string, string> = { owner: "オーナー", admin: "管理者", manager: "店長", staff: "スタッフ", cast: "キャスト" };
export const unlockRoleLabelOf = (role: string): string => UNLOCK_ROLE_LABEL[role] ?? "スタッフ";
/** ★0201m: 名前で入れる人がいないとき（一覧＝PIN を設定した、レジに入れる人） */
/** ★下書き 12/8（食い違い 179 ①案 A）: PIN の後、本人セッションでは開けないタイルだったとき（黙ってホームへ戻さず、この字を出す）。判定は今のまま（kioskPersonNavOf・person-session の役）＝字だけ */
export const KIOSK_TILE_ROLE_NOTE = "このタイルは店長以上（シフトは許可のある人）が使えます";
/** ★下書き 12/8（食い違い 179 ②案 A）: 「名前を選んで入る」一覧の注記＝オーナーは本人セッションに入れない（person-session は manager／staff／cast だけ） */
export const UNLOCK_OWNER_NOTE = "オーナーは店の端末のタイルからは入れません（出退勤の打刻だけ）";
/** ★下書き 12/8（食い違い 179 ①）: タイルの行き先が本人のナビ（kioskPersonNavOf）に入っているか＝入っていなければ「入れない」（ホームは除く） */
export function kioskPersonTileOkOf(href: string, nav: { items: { href: string }[] }[]): boolean {
  return nav.some((g) => g.items.some((it) => href === it.href || href.startsWith(`${it.href}/`)));
}
export const UNLOCK_PEOPLE_EMPTY = "名前で入れる人がいません（PIN を設定した、この端末のレジに入れる人だけが出ます）";
/** 上部バーの文言「操作中: 林（スタッフ）・残り 2:40」 */
export function operatorBarTextOf(name: string, role: string, remainSec: number): string {
  const r = role === "owner" ? "管理者" : role === "manager" ? "店長" : role === "cast" ? "キャスト" : "スタッフ";
  const m = Math.floor(Math.max(0, remainSec) / 60), s = Math.max(0, remainSec) % 60;
  return `操作中: ${name}（${r}）・残り ${m}:${String(s).padStart(2, "0")}`;
}
export type UnlockResult = { ok: true; membership_id: string; name: string; role: string; idle_sec?: number } | { ok: false; reason: "bad_pin" | "wrong_pin" | "locked" | "ambiguous" | string; candidates?: { membership_id: string; name: string; role: string }[]; locked_until?: string | null };
/** ★0201r（相談役 ②・2026-11-18 夜）: ロックの残り＝「あと N 分で解除」（切り上げ・過ぎていれば null）。locked_until は kiosk_unlock／kiosk_login の返り */
export function lockRemainOf(lockedUntil: string | null | undefined, now: number = Date.now()): string | null {
  if (!lockedUntil) return null;
  const ms = Date.parse(lockedUntil) - now;
  return Number.isFinite(ms) && ms > 0 ? `あと ${Math.ceil(ms / 60000)} 分で解除` : null;
}
/** ロックの既定の分（店の pin_lock_minutes が無いとき）＝0201r の後 5 分・前 10 分（kiosk_login の既定＝0190） */
export const pinLockDefaultMinutesOf = (on: boolean = mig0201rOn()): number => (on ? 5 : 10);
/** ★食い違い 469（門 7・相談役 12/11 18:45）: レジの解除で PIN が合わない時の字。レジに入れない人（ログイン・所属・レジか締めの許可が無い）が正しい PIN を打っても DB は wrong_pin を返す＝どちらかを言わない（人を特定しない・PIN の当て推量の手がかりにしない） */
export const KIOSK_UNLOCK_WRONG_PIN = "PIN が違うか、この端末のレジを使えない人です";
/** 解除の結果→画面の分岐（候補が 2 人以上なら名前を選ぶ） */
export function unlockNextOf(r: UnlockResult, now: number = Date.now()): { phase: "unlocked" | "choose" | "pin"; message: string | null; candidates?: { membership_id: string; name: string; role: string }[] } {
  if (r.ok) return { phase: "unlocked", message: null };
  if (r.reason === "ambiguous") return { phase: "choose", message: "同じ PIN の人が複数います。名前を選んでください", candidates: r.candidates ?? [] };
  const remain = mig0201rOn() ? lockRemainOf((r as { locked_until?: string }).locked_until, now) : null; // ★0201r（相談役 ②）: ロックの残り
  if (r.reason === "locked") return { phase: "pin", message: remain ? `失敗が続いたためロック中です（${remain}）` : "失敗が続いたためロック中です（しばらくしてから）" };
  if (r.reason === "bad_pin") return { phase: "pin", message: "PIN は 4〜6 桁の数字です" };
  if (r.reason === "device_locked") return { phase: "pin", message: remain ? `この端末はしばらく使えません（PIN の失敗が続きました・${remain}）` : "この端末はしばらく使えません（PIN の失敗が続きました）" }; // ★0201g（M-156）: 端末ごとのロック（貼る前の DB は返さない）
  return { phase: "pin", message: KIOSK_UNLOCK_WRONG_PIN }; // ★469
}
/** キオスクで出さない機能（裁定423 候補 (f)）＝ログアウト・店設定・給与（店設定で解禁可・既定 OFF）・顧客の個人情報 */
export const KIOSK_HIDDEN = ["logout", "settings", "payroll", "customer_pii"] as const;
/** ★起票175・342（裁定511-3・2026-11-26 段ア）: 店の端末の画面に端末ごとのログアウトを出さない（KIOSK_HIDDEN の logout を読む）。端末を止めるのは マスタ › キオスク端末 の「無効化」だけ */
export const KIOSK_DEVICE_LOGOUT_ON_SCREEN: boolean = !(KIOSK_HIDDEN as readonly string[]).includes("logout");
export const kioskPayrollAllowedOf = (settings: Record<string, unknown> | null | undefined): boolean => settings?.kiosk_payroll === true;

/** ★裁定469（M-128）: 本人セッションの無操作＝3 分で端末へ戻る（店設定 kiosk_person_idle_minutes＝M-49 は DB 側のセッション有効期限に残す・帯の時計は 3 分固定） */
// ★2026-11-13（相談役■2 c）: 3 分の固定（KIOSK_PERSON_IDLE_MINUTES）はやめた＝店の設定に従う（lib/nox/kiosk/person-login.ts の kioskPersonIdleMinutesOf・3〜10 分・既定 10）
/** ★食い違い #43（相談役 11/26 22:10 の段イ）: 店の端末の本人セッションのキャストが入れる画面＝/register は常に・/report は締めの許可の判定（auth_cast_close_ok＝自店 ∧ cast_can_close ∧ レジの許可 ∧ 出勤中）が true のときだけ。
 *  前は /register だけ（裁定466）＝「店端末のみ」の店ではキャストが日報を締める入口が無かった（関数 daily_report_close は前から本人セッションを通す）。純関数（DB を知らない）。 */
export function kioskCastPathOkOf(pathname: string, closeOk: boolean): boolean {
  const on = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  return on("/register") || (closeOk && on("/report"));
}
/** ★裁定469（M-128）: 本人セッションの帯のナビ＝ホーム／レジ／シフト／在庫／日報だけ（権限は本店と同じ述語・cast は裁定466＝レジだけ） */
export function kioskPersonNavOf(role: string, perms: { crm?: boolean; shift: boolean; register: boolean; castClose?: boolean }): { label: string | null; items: { href: string; label: string }[] }[] {
  if (role === "cast") return [{ label: null, items: [{ href: "/register", label: "レジ" }, ...(perms.castClose ? [{ href: "/report", label: "日報" }] : [])] }]; // ★食い違い #43: 締めの許可（auth_cast_close_ok）がある本人のキャストは「日報」も
  const mgr = role === "manager";
  const items = [
    { href: "/dashboard", label: "ホーム" },
    ...(mgr || perms.register ? [{ href: "/register", label: "レジ" }] : []),
    ...(mgr || perms.shift ? [{ href: "/shift", label: "シフト" }] : []),
    ...(mgr ? [{ href: "/master/stock", label: "在庫" }] : []),
    { href: "/report", label: "日報" },
  ];
  return [{ label: null, items }];
}
/** ★下書き 12/8（食い違い 179 ①案 A）: タイルの行き先が、PIN で分かった役では**許可があっても**開けないか（＝在庫は店長だけ・キャストはレジと日報だけ）。
 *  kioskPersonNavOf を「許可は全部あり」と見て読むだけ＝役の判定は変えない。本人セッションに入れない役（owner 等）は false（route の断り KIOSK_PERSON_DENY に任せる）・役が分からない時も false（今までどおり進む） */
export function kioskTileDeniedOf(dest: string, role: string | null | undefined): boolean {
  if (role !== "manager" && role !== "staff" && role !== "cast") return false;
  return !kioskPersonTileOkOf(dest, kioskPersonNavOf(role, { crm: true, shift: true, register: true, castClose: true }));
}
