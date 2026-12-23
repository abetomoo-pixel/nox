// ★字の便 1b（Agoora 12/14）: 画面の名前（ヘルプの入口のボタンの字と、/help の頭の「◯◯ の質問」の見出し）。純関数・DB を知らない。
//   menu＝メニューの名前（ボタンの字「◯◯で分からない時はこちら」）。full＝タブまでの名前（/help の頭の見出し「◯◯ の質問」）。
//   名前はメニューと同じ字（(manage)/layout.tsx・app/mine/layout.tsx のナビ・マスタは lib/nox/master/nav.ts の MASTER_NAV）。
//   引けない道（/kiosk など、メニューに無い画面）は null＝ボタンを出さない。★段 2（12/15）: /setup と /login は名前を持つ（入口を置く）。
import { resolveMasterNav } from "@/lib/nox/master/nav";
import { SHIFT_VIEWS, WISH_LIST_TITLE, viewOfTab, tabFromSearch } from "@/lib/nox/shift/tabs";
import { SUPPORT_TAB_KEY } from "@/lib/nox/support/grant-entry";
import { GEAR_LABEL } from "@/lib/nox/ui/nav-tabs"; // ★言葉の便: 画面の名は 1 つの値

/** メニューの名前（道は完全一致）。(manage) のナビ＋キャストのマイページのナビ（同じ字） */
export const HELP_MENU_NAME: Readonly<Record<string, string>> = {
  "/dashboard": "ホーム",
  "/register": "レジ",
  "/report": "日報",
  "/master/stock": "在庫",
  "/shift": "シフト",
  "/casts": "キャスト",
  "/staff": "スタッフ",
  "/payroll": "給与",
  "/staff/me": "勤怠",
  "/customers": "顧客",
  "/analytics": "分析",
  "/receipts": "領収書",
  "/master": GEAR_LABEL,
  "/notices": "お知らせ",
  "/audit": "監査",
  "/billing": "ご契約",
  "/mine": "マイページ", // ★夜便の足し 3 の 5（相談役 12/17 18:22）: /help の頭の名前＝記事 19 問の呼び名（前は「ホーム」・ボタンには名前を出さない＝今のまま）
  "/mine/ranking": "ランキング",
  "/mine/notices": "お知らせ",
  "/setup": "初期設定", // ★ヘルプの窓 段 2（相談役 12/15）: 見出しの無い画面にも入口（段の題の行の右）
  "/login": "ログイン", // ★段 2 の決め 2: ログインの画面にも入口（ログインしていなくても開ける・記録は書かない）
};
/** マスタの下でナビの表（MASTER_NAV）に無い入口（アプリの中の字「マスタ › 運営への問い合わせ」と同じ） */
const MASTER_EXTRA: Readonly<Record<string, string>> = { "/master/inquiry": "運営への問い合わせ", "/master/cast-comp/systems": "報酬制度" }; // ★便 C の o（相談役 12/19 17:39）: 報酬制度の頁は店舗設定 › 給与の alias で引けて「店舗設定」になっていた＝頁の題（systems-board.tsx の h2）の名前に
/** 給与のタブ（payroll/page.tsx の WhoTabs と同じ字） */
function payrollTabOf(sp: URLSearchParams): string | null {
  if (sp.get("tab") === "attendance") return sp.get("who") === "staff" ? "勤怠（スタッフ）" : "勤怠（キャスト）";
  if (sp.get("who") === "staff") return "スタッフ";
  return null; // タブの札が無い＝給与の全体（/help の表の /payroll の行）
}

export type HelpScreenName = { menu: string; full: string };
/** from＝道（＋?tab= など）。名前を引けない時は null。
 *  ★夜便の足し 3 の 1（相談役 12/17 18:22）: hash＝今の #（店の端末の頁 /master/system は #secrets＝権限・情報管理・?tab=support＝サポート許可・#pins とそのほか＝店の端末）。名前はナビ（MASTER_NAV）の字 */
export function helpScreenNameOf(from: string | null | undefined, hash = ""): HelpScreenName | null {
  if (!from || !from.startsWith("/")) return null;
  const [path0, q = ""] = from.split("#")[0].split("?");
  const path = path0.replace(/\/+$/, "") || "/";
  const sp = new URLSearchParams(q);
  const menu = HELP_MENU_NAME[path];
  if (path === "/payroll") { const tab = payrollTabOf(sp); return { menu: "給与", full: tab ? `給与 › ${tab}` : "給与" }; }
  if (path === "/shift") {
    if (!sp.get("tab")) return { menu: "シフト", full: "シフト" };
    const key = tabFromSearch(q);
    const label = key === "submit" ? WISH_LIST_TITLE : SHIFT_VIEWS.find(([k]) => k === viewOfTab(key))?.[1];
    return { menu: "シフト", full: label ? `シフト › ${label}` : "シフト" };
  }
  if (menu) return { menu, full: menu };
  if (path.startsWith("/master/")) {
    if (MASTER_EXTRA[path]) return { menu: MASTER_EXTRA[path], full: `${GEAR_LABEL} › ${MASTER_EXTRA[path]}` };
    if (path === "/master/system" && (sp.get("tab") === SUPPORT_TAB_KEY || hash.replace(/^#/, "") === SUPPORT_TAB_KEY)) return { menu: "サポート許可", full: `${GEAR_LABEL} › 店の端末 › サポート許可` }; // ★足し 3 の 1: 画面のタブの字（system/page.tsx:180「◇ サポート許可」）
    const hit = resolveMasterNav(path, q ? `?${q}` : "", hash.replace(/^#/, ""));
    if (!hit) return null;
    const tab = hit.tab && hit.tab.label !== hit.page.label ? ` › ${hit.tab.label}` : "";
    return { menu: hit.page.label, full: `${GEAR_LABEL} › ${hit.page.label}${tab}` }; // ★便 9 c（Agoora 12/17）: マスタの下はボタンの字と窓の見出しを頁の名前に（例「報酬設定で分からない時はこちら」・タブの名前は使わない・/master は「マスタ」のまま）
  }
  return null;
}

/** ボタンの字（Agoora 12/14・頭に［？］の印・字は「◯◯で分からない時はこちら」）
 *  ★紙 A（相談役 12/17 15:33 の 2・決め 1）: 字は「◯◯の使い方・よくある質問」（頭は本の絵・終わりに ›＝help-screen-btn.tsx が描く）。/login の字は前のまま。 */
export const helpScreenBtnLabelOf = (menu: string, from: string | null = null): string => {
  const p = (from ?? "").split("?")[0].replace(/\/+$/, "");
  if (p === "/login") return HELP_LOGIN_BTN_LABEL; // ★段 2 の決め 2
  if (p === "/mine") return HELP_MINE_BTN_LABEL; // ★段 2 の決め 1（名前のカードの下・1 行の幅）
  return `${menu}の使い方・よくある質問`;
};
/** ★ヘルプの窓 段 2（相談役 12/15 の決め 1・2）: /login と /mine のボタンの字 */
export const HELP_LOGIN_BTN_LABEL = "ログインできない時はこちら";
export const HELP_MINE_BTN_LABEL = "使い方・よくある質問"; // ★紙 A（12/17）: 前は「分からない時はこちら」
/** ログインの前の画面（記録を書かない・問い合わせはログインなしの形） */
export const helpScreenAnonOf = (from: string | null): boolean => ((from ?? "").split("?")[0].replace(/\/+$/, "") === "/login");
/** /help の頭の見出しと「すべて見る」の字 */
// ★夜便の足し 3 の 3（相談役 12/17 18:22）: 前は「◯◯ の質問」「◯◯ の質問をすべて見る（N 問）」＝ボタンの字と揃えた
export const helpScreenQaTitleOf = (full: string): string => `${full}の使い方・よくある質問`;
export const helpScreenQaAllLabelOf = (full: string, n: number): string => `${full}のよくある質問をすべて見る（${n} 問）`;
