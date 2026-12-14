// ★ヘルプのページの作り直し（相談役 12/10 17:45・下書き）: 見本（docs/tmp/draft_1208/help_1210/NOX_help_mock_v2.html）の骨組みの道と字＝表示だけの純関数（DB を知らない・束を書かない）。
//   記事の中身は今の束（docs/manual/build/index.json）だけ。見本の仮の記事・字は使わない（分け方の下の小さな字＝見本の「初期設定・導入」などは束に無い＝出さない・本数を出す）。
import type { HelpArticle, HelpGroup } from "./bundle";

/** 分け方で絞った一覧の道（/help?c=<分け方>#articles）。分け方が無い時は一覧の頭 */
export const helpCatHrefOf = (name: string | null): string => (name ? `/help?c=${encodeURIComponent(name)}#articles` : "/help#articles");
/** URL の ?c= の字 → 分け方（束にある名前だけを通す・ほかは null＝すべて） */
export const helpCatOf = (raw: string | null | undefined, groups: readonly Pick<HelpGroup, "名前">[]): string | null =>
  typeof raw === "string" && groups.some((g) => g.名前 === raw) ? raw : null;

/** よく検索される操作（相談役 12/10 17:45 の決め＝固定の 5 語・押すと探す欄に入って検索する）。
 *  ★版 2（12/10 18:20 の決め 2）: 札の字（label）と探す語（q）を分ける＝「源泉徴収」の札は「源泉」で探す（束で 1 本→3 本） */
export const HELP_POPULAR_WORDS: readonly { label: string; q: string }[] = [
  { label: "初期設定", q: "初期設定" }, { label: "延長", q: "延長" }, { label: "シフト", q: "シフト" }, { label: "領収書", q: "領収書" }, { label: "源泉徴収", q: "源泉" },
];

/** 3 つの入口（決め：はじめての方へ＝はじめに・カテゴリから探す＝カテゴリの節・困ったとき＝困ったとき）。下の小さな字は見本の字（道の説明＝記事の中身ではない） */
export const HELP_QUICK: readonly { key: string; title: string; sub: string; href: string }[] = [
  { key: "start", title: "はじめての方へ", sub: "初期設定から営業開始まで", href: helpCatHrefOf("はじめに") },
  { key: "cats", title: "カテゴリから探す", sub: "操作内容ごとに整理", href: "/help#categories" },
  { key: "trouble", title: "困ったとき", sub: "よくあるトラブルを確認", href: helpCatHrefOf("困ったとき") },
  // ★字の便 1（Agoora 12/14・8 節）: 4 つ目＝問い合わせの窓（/help?contact=1 で探す欄の窓を開く・BANZEN と同じ入口）
  { key: "contact", title: "問い合わせる", sub: "平日 10:00〜18:00", href: "/help?contact=1" },
];

/** 左のメニュー（サポート・よく使うガイド）。よく使うガイドは分け方への絞り込み（記事 1 本に決め打ちしない＝決め） */
export type HelpRailItem = { key: string; label: string; icon: string; href: string; cat: string | null };
export const HELP_RAIL_SUPPORT: readonly HelpRailItem[] = [
  { key: "top", label: "ヘルプトップ", icon: "⌂", href: "/help", cat: null },
  { key: "categories", label: "カテゴリから探す", icon: "▦", href: "/help#categories", cat: null },
  { key: "articles", label: "記事一覧", icon: "☷", href: "/help#articles", cat: null },
  { key: "start", label: "はじめての使い方", icon: "◈", href: helpCatHrefOf("はじめに"), cat: "はじめに" },
];
export const HELP_RAIL_GUIDES: readonly HelpRailItem[] = [
  { key: "register", label: "レジ・会計", icon: "▤", href: helpCatHrefOf("毎日の営業"), cat: "毎日の営業" },
  { key: "shift", label: "シフトと打刻", icon: "◷", href: helpCatHrefOf("シフトと打刻"), cat: "シフトと打刻" },
  { key: "pay", label: "報酬・給与", icon: "◇", href: helpCatHrefOf("報酬と給与"), cat: "報酬と給与" },
];
/** スマホの下の 4 つ（見本のとおり：トップ・カテゴリ・記事一覧・検索） */
export const HELP_MOBILE_BAR: readonly { key: string; label: string; href: string }[] = [
  { key: "top", label: "トップ", href: "/help" },
  { key: "categories", label: "カテゴリ", href: "/help#categories" },
  { key: "articles", label: "記事一覧", href: "/help#articles" },
  { key: "search", label: "検索", href: "/help#search" },
];

/** 分け方のアイコン（飾り・aria-hidden）。名前が束に増えた時は既定の印 */
const ICONS: Record<string, string> = {
  はじめに: "M4 11.5 12 5l8 6.5V20H4zM9.5 20v-5h5v5",
  毎日の営業: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  シフトと打刻: "M5 5h14v15H5zM5 9h14M9 3v4M15 3v4",
  キャストとスタッフ: "M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM6 20c.8-3.5 3.2-5 6-5s5.2 1.5 6 5",
  報酬と給与: "M3 7h18v11H3zM3 11h18M7 15h4",
  料金と商品: "M9 4 7 20M17 4l-2 16M4 9h16M3 15h16",
  お知らせ: "M6 4h12v16H6zM9 8h6M9 12h6M9 16h4",
  店の設定: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1",
  困ったとき: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4M12 17h.01",
};
export const helpCatIconOf = (name: string): string => ICONS[name] ?? "M5 5h14v14H5z";

/** 一覧を何本ずつ出すか（さらに表示する） */
export const HELP_PAGE_SIZE = 10;
/** 一覧の 2 行目の字（分け方・画面）＝束の欄だけ */
export const helpListSubOf = (a: Pick<HelpArticle, "分け方" | "画面">): string => (a.画面 ? `${a.分け方} · ${a.画面}` : a.分け方);
/** 番号（01・02…） */
export const helpNoOf = (i: number): string => String(i + 1).padStart(2, "0");
/** 記事の分け方 → 左のメニューで光らせる項目（はじめに・よく使うガイドの 3 つ。ほかの分け方は光らせない） */
export const helpRailKeyOf = (cat: string): string | null => [...HELP_RAIL_SUPPORT, ...HELP_RAIL_GUIDES].find((it) => it.cat === cat)?.key ?? null;
/** 赤い枠（注意・確認事項）に入れる「ほかの節」の見出し（相談役 12/10 17:45 の決め＝警告は赤）。束に注意の欄は無い＝見出しで拾う */
export const HELP_ALERT_SECTIONS: readonly string[] = ["できないこと"];
