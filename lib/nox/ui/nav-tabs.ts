// ★夜間便 N4（2026-09-24・裁定275 追補2）: ナビの純関数（DB を知らない・React を知らない）。
//   1 下タブは 5 本「ホーム／レジ／日報／シフト／メニュー」（その他→メニュー・歯車は下タブから外す）。メニューにお知らせを置く。
//   2 歯車はヘッダー右（マスタ・監査・ご契約）。
//   ★ルート／URL／ページ実体／権限ゲートは非改変＝ここは並びと振り分けだけ（項目集合は (manage)/layout が role で組む）。
export type NavItem = { href: string; label: string; /** ★2026-11-18 夜（相談役 ⑥ C-1）: 赤い丸の件数（0・無し＝出さない） */ badge?: number };
export type NavGroup = { label: string | null; items: NavItem[]; gear?: boolean };

/** ≤899 の下タブに出す優先 4 本（裁定275 M13 の並び） */
export const BOTTOM_PRIORITY = ["/dashboard", "/register", "/report", "/shift"] as const;
export const MENU_LABEL = "メニュー";
/** ★言葉の便（相談役 12/22 夜）: 画面 /master の名＝歯車と同じ 1 つの値（左のメニュー・ホーム・画面の題・道順の頭・ヘルプの表がこれを使う） */
export const GEAR_LABEL = "設定";
/** ★言葉の便の直し 2（相談役 12/22 夜の 4）: 歯車の組の名＝PC の左のメニューの組の名と同じ 1 つの値（携帯のメニューの見出しもこれ） */
export const GEAR_GROUP_LABEL = "店舗";
/** メニューに移す gear 群の項目（275 追補2-1: お知らせはメニュー） */
export const MENU_FROM_GEAR = ["/notices"] as const;

/** 一覧型（アイコン＋説明＋「›」）の説明文。無い href は説明なしで出る（項目が増えても壊れない） */
export const NAV_DESC: Record<string, string> = {
  "/dashboard": "今日の売上・出勤・お知らせ",
  "/register": "卓と伝票・会計",
  "/report": "日報の締めと現金・売掛",
  "/master/stock": "在庫の一覧と棚卸",
  "/shift": "希望・配置・出勤記録",
  "/casts": "キャストの登録と報酬プラン",
  "/staff": "スタッフの登録と権限",
  "/payroll": "給与の確定・支払い・明細",
  "/customers": "顧客名簿と来店履歴",
  "/analytics": "売上・人件費の分析",
  "/receipts": "領収書の発行台帳",
  "/notices": "店からのお知らせ",
  "/master": "商品・料金・制度などの設定",
  "/audit": "操作の記録（管理者）",
  "/billing": "ご契約とお支払い",
};

/** 下タブのラベル（role 別）。cast はレジ 1 本（有効 cast のみ (manage) に入れる＝従来）。 */
export function tabsFor(role: string): string[] {
  if (role === "cast") return ["レジ"];
  return ["ホーム", "レジ", "日報", "シフト", MENU_LABEL];
}

/** groups を ≤899 の 3 つに振り分ける: primary（優先順の最大 4 本）・menuGroups（残り＋gear 群から MENU_FROM_GEAR）・gearGroups（gear 群の残り）。
 *  spPriority 未指定＝非 gear の全項目を primary に（/mine の 4 本＝従来どおり・メニューは出ない）。 */
export function splitNav(groups: readonly NavGroup[], spPriority?: readonly string[]): { primary: NavItem[]; menuGroups: NavGroup[]; gearGroups: NavGroup[] } {
  const nonGear = groups.filter((g) => !g.gear);
  const flatNonGear = nonGear.flatMap((g) => g.items);
  const primary = spPriority
    ? spPriority.map((href) => flatNonGear.find((it) => it.href === href)).filter((x): x is NavItem => !!x).slice(0, 4)
    : flatNonGear;
  const isPrimary = (it: NavItem) => primary.some((p) => p.href === it.href);
  const menuGroups: NavGroup[] = nonGear
    .map((g) => ({ label: g.label, items: g.items.filter((it) => !isPrimary(it)) }))
    .filter((g) => g.items.length > 0);
  const gearGroups: NavGroup[] = [];
  for (const g of groups.filter((x) => x.gear)) {
    const toMenu = g.items.filter((it) => (MENU_FROM_GEAR as readonly string[]).includes(it.href));
    const stay = g.items.filter((it) => !(MENU_FROM_GEAR as readonly string[]).includes(it.href));
    if (toMenu.length > 0) menuGroups.push({ label: g.label, items: toMenu });
    if (stay.length > 0) gearGroups.push({ label: g.label, items: stay, gear: true });
  }
  return { primary, menuGroups, gearGroups };
}

/** 最長一致で active を 1 つに絞る（/mine と /mine/wishes の二重点灯を防ぐ＝TabBar／SideNav と同じ規則） */
/** ★■N-6（2026-11-12）: 自分の情報を編集（/staff/me/profile）はどのナビにも属さない＝どれも選ばれた色にしない */
export const NAV_NO_ACTIVE_PREFIXES = ["/staff/me/profile"] as const;
export const isNoActivePath = (path: string): boolean => NAV_NO_ACTIVE_PREFIXES.some((p) => path === p || path.startsWith(p + "/"));
export function activeHrefOf(path: string, items: readonly NavItem[]): string {
  if (isNoActivePath(path)) return "";
  return items.reduce<string>((best, it) => {
    const hit = path === it.href || path.startsWith(it.href + "/");
    if (!hit) return best;
    return it.href.length > best.length ? it.href : best;
  }, "");
}

/** ヘッダー右の「登録名｜役割」の表示文字（登録名が無ければメール・それも無ければ役割のみ） */
export function userChipLabelOf(input: { name: string | null | undefined; email: string | null | undefined; roleJa: string; storeLabel?: string | null }): string {
  const n = (input.name ?? "").trim() || (input.email ?? "").trim();
  const body = n ? `${n}｜${input.roleJa}` : input.roleJa;
  const st = (input.storeLabel ?? "").trim();
  return st ? `${st} ・ ${body}` : body; // ★M-86（2026-11-05）: キャスト画面は店名を前置（複数所属は今の店）
}

/** ★裁定306-11（≥900px）: 押した項目が「今いるページのハッシュ」なら scrollIntoView の対象 id（違えば null） */
export function hashTargetOf(href: string, path: string): string | null {
  const i = href.indexOf("#");
  if (i < 0) return null;
  const base = href.slice(0, i), id = href.slice(i + 1);
  return id && base === path ? id : null;
}
/** ★裁定306-11（≤899px）: ヘッダーの ⚙ は下タブ「メニュー」と同じボトムシートを「設定」節から開く＝window イベント名 */
export const OPEN_MENU_EVENT = "nox:open-menu";
