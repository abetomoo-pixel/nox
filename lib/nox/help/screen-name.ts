// ★字の便 1b（Agoora 12/14）: 画面の名前（ヘルプの入口のボタンの字と、/help の頭の「◯◯ の質問」の見出し）。純関数・DB を知らない。
//   menu＝メニューの名前（ボタンの字「◯◯で分からない時はこちら」）。full＝タブまでの名前（/help の頭の見出し「◯◯ の質問」）。
//   名前はメニューと同じ字（(manage)/layout.tsx・app/mine/layout.tsx のナビ・マスタは lib/nox/master/nav.ts の MASTER_NAV）。
//   引けない道（/login・/kiosk・/setup など、メニューに無い画面）は null＝ボタンを出さない・/help の頭の節も出さない。
import { resolveMasterNav } from "@/lib/nox/master/nav";
import { SHIFT_VIEWS, viewOfTab, tabFromSearch } from "@/lib/nox/shift/tabs";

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
  "/master": "マスタ",
  "/notices": "お知らせ",
  "/audit": "監査",
  "/billing": "ご契約",
  "/mine": "ホーム",
  "/mine/ranking": "ランキング",
  "/mine/notices": "お知らせ",
};
/** マスタの下でナビの表（MASTER_NAV）に無い入口（アプリの中の字「マスタ › 運営への問い合わせ」と同じ） */
const MASTER_EXTRA: Readonly<Record<string, string>> = { "/master/inquiry": "運営への問い合わせ" };
/** 給与のタブ（payroll/page.tsx の WhoTabs と同じ字） */
function payrollTabOf(sp: URLSearchParams): string | null {
  if (sp.get("tab") === "attendance") return sp.get("who") === "staff" ? "勤怠（スタッフ）" : "勤怠（キャスト）";
  if (sp.get("who") === "staff") return "スタッフ";
  return null; // タブの札が無い＝給与の全体（/help の表の /payroll の行）
}

export type HelpScreenName = { menu: string; full: string };
/** from＝道（＋?tab= など）。名前を引けない時は null */
export function helpScreenNameOf(from: string | null | undefined): HelpScreenName | null {
  if (!from || !from.startsWith("/")) return null;
  const [path0, q = ""] = from.split("#")[0].split("?");
  const path = path0.replace(/\/+$/, "") || "/";
  const sp = new URLSearchParams(q);
  const menu = HELP_MENU_NAME[path];
  if (path === "/payroll") { const tab = payrollTabOf(sp); return { menu: "給与", full: tab ? `給与 › ${tab}` : "給与" }; }
  if (path === "/shift") {
    if (!sp.get("tab")) return { menu: "シフト", full: "シフト" };
    const view = viewOfTab(tabFromSearch(q));
    const label = SHIFT_VIEWS.find(([k]) => k === view)?.[1];
    return { menu: "シフト", full: label ? `シフト › ${label}` : "シフト" };
  }
  if (menu) return { menu, full: menu };
  if (path.startsWith("/master/")) {
    if (MASTER_EXTRA[path]) return { menu: "マスタ", full: `マスタ › ${MASTER_EXTRA[path]}` };
    const hit = resolveMasterNav(path, q ? `?${q}` : "");
    if (!hit) return null;
    const tab = hit.tab && hit.tab.label !== hit.page.label ? ` › ${hit.tab.label}` : "";
    return { menu: "マスタ", full: `マスタ › ${hit.page.label}${tab}` };
  }
  return null;
}

/** ボタンの字（Agoora 12/14・頭に［？］の印・字は「◯◯で分からない時はこちら」） */
export const helpScreenBtnLabelOf = (menu: string): string => `${menu}で分からない時はこちら`;
/** /help の頭の見出しと「すべて見る」の字 */
export const helpScreenQaTitleOf = (full: string): string => `${full} の質問`;
export const helpScreenQaAllLabelOf = (full: string, n: number): string => `${full} の質問をすべて見る（${n} 問）`;
