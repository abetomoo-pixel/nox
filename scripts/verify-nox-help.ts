/*
 * verify:nox-help — ヘルプのページ（/help・/help/[id]）の純関数と配線（下書きの CC 12/9 夜・DB 不触・env 不要）。
 *   h(1) 束の読みは壊れない（null・壊れた JSON・形の違いは空の束）
 *   h(2) 公開可の束（docs/manual/build/index.json）の記事は全部出る・内向きの言葉に当たる記事は出さない
 *   h(3) 本文の「（問い N）」＝束にある N はリンク・下書きの N は括弧ごと出さない・文の中の「問い N」は字のまま
 *   h(4) 絵の名前の決まり（../・/・http を通さない）・置いてよい節（手順だけ）・置き場に無い絵は出さない（public/help/ が空でも落ちない）
 *   h(5) 絵の「下」の 5 つの形（数字・数字の中・英字・丸数字・小見出しの名前）
 *   h(6) 柵の外・静的・noindex・DB と外の通信を持たない・/lp と規約に触れない
 *   h(7) 差し込み口（askSlot・headerRight）は空の時に今のまま
 *   ★作り直し（相談役 12/10 17:45・下書き）:
 *   h(8) よく検索される操作＝固定の 5 語・3 つの入口の行き先・左の「よく使うガイド」は分け方の絞り込み（記事 1 本ではない）・?c= は束の名前だけ通す
 *   h(9) 右上＝ログインしていない時「ログイン」・ログイン中「画面に戻る」・見本の「デモ画面へ」「NOX デモを開く」「役に立った」は出さない
 *   h(10) 探す欄＝見本の字と「検索する」・ボタンの字は折り返さない（white-space: nowrap）
 *   h(11) 記事＝ページのまま・操作の流れ（番号の箱）・注意は赤（--danger）・金は見出しと飾りだけ・束に無い「このガイドでできること」は作らない
 *   ★門 6 の下書き（相談役 12/11 14:00・14:05）: 探す欄は help-search.tsx（入力補助と結果の窓）へ移した＝h(10) の探す欄の字と CSS はそのファイルで見る・h(6c) の名簿に help-search.tsx と lite.ts と qa.ts（14:20 の 1 問 1 答）を足した（help-session.ts は通信を持つので入れない・中身の見張りは verify-nox-help-suggest）
 *   ★版 2（相談役 12/10 18:20）: h(8) の 5 語は札の字と探す語を分けて見る（「源泉徴収」の札は「源泉」で探す）・h(12) 解決しないときはのボタンは字の下に中央・h(13) 殻の地は背景の色だけ
 */
import fs from "node:fs";
import { HELP_POPULAR_WORDS, HELP_QUICK, HELP_RAIL_GUIDES, HELP_ALERT_SECTIONS, helpCatOf, helpCatHrefOf, helpRailKeyOf } from "../lib/nox/help/nav";
import { helpBundleOf, helpInnerHitOf, helpRefSplitOf, helpImageSrcOf, helpImageSectionOk, helpSubKeyOf, helpUnderOf, HELP_BUNDLE_PATH } from "../lib/nox/help/bundle";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, d?: unknown) { if (ok) pass++; else fails.push(`${label}${d !== undefined ? `: ${JSON.stringify(d)}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");

// h(1)
check("h(1) 壊れない：null・壊れた JSON・記事が配列でない・記事の形の違いは外す", helpBundleOf(null).記事.length === 0 && helpBundleOf("{x").記事.length === 0 && helpBundleOf('{"記事":3}').記事.length === 0
  && helpBundleOf('{"記事":[{"id":"x","問い":"a","本文":{}},{"id":5,"問い":"題","本文":{"手順":"1. 押す"}}]}').記事.map((a) => a.id).join() === "5");

// h(2)
const raw = src(HELP_BUNDLE_PATH);
const j = JSON.parse(raw) as { 記事: { id: number }[] };
const b = helpBundleOf(raw);
check("h(2) 束の記事は全部出る（内向きの言葉に当たる記事だけ外す）", b.記事.length > 0 && b.記事.every((a) => j.記事.some((x) => x.id === a.id)) && j.記事.length - b.記事.length === j.記事.filter((x) => { const a = helpBundleOf(JSON.stringify({ 記事: [x] })).記事[0]; return !a || helpInnerHitOf(a) !== null; }).length, { all: j.記事.length, shown: b.記事.length });
check("h(2b) 内向きの言葉の記事は出さない", helpBundleOf(JSON.stringify({ 記事: [{ id: 9, 問い: "裁定12 の件", 本文: {} }] })).記事.length === 0);

// h(3)
const ids = new Set([5, 7]);
const seg = helpRefSplitOf("前（問い 5）中（問い 99）後 問い 7 と 問い 8", ids);
check("h(3) （問い N）：公開可はリンク・下書きは括弧ごと出さない・文の中は字のまま", seg.filter((s) => s.id === 5).length === 1 && !seg.some((s) => s.text.includes("問い 99")) && seg.some((s) => s.id === 7) && seg.some((s) => s.id == null && s.text === "問い 8"), seg);

// h(4)
check("h(4) 絵の名前の決まり", helpImageSrcOf("06-3-nyukin") === "/help/06-3-nyukin.png" && helpImageSrcOf("../x") === null && helpImageSrcOf("a/b") === null && helpImageSrcOf("http://x") === null && helpImageSrcOf("ABC") === null);
check("h(4b) 置いてよい節は手順だけ", helpImageSectionOk("手順") && helpImageSectionOk("手順（店の端末）") && !helpImageSectionOk("よくあるつまずき"));
const withImg = JSON.stringify({ 記事: [{ id: 6, 問い: "題", 本文: { 手順: "1. 押す" }, 絵: [{ 名前: "06-1-kaitaku", 説明: "窓", 節: "手順", 下: "1" }] }] });
check("h(4c) 置き場に無い絵は出さない（public/help/ が空でも落ちない）", helpBundleOf(withImg, () => false).記事[0].絵.length === 0 && helpBundleOf(withImg, () => true).記事[0].絵.length === 1);

// h(5)
check("h(5) 絵の「下」の形（小見出しの頭の字・中は -N）", helpSubKeyOf("3. 入金する") === "3" && helpSubKeyOf("A. 会計を分ける") === "A" && helpSubKeyOf("② シフト配置") === "②" && helpSubKeyOf("キャスト") === "キャスト"
  && JSON.stringify(helpUnderOf("3-2")) === '{"key":"3","item":"2"}' && JSON.stringify(helpUnderOf("A-2")) === '{"key":"A","item":"2"}' && JSON.stringify(helpUnderOf("②")) === '{"key":"②","item":null}' && JSON.stringify(helpUnderOf("キャスト")) === '{"key":"キャスト","item":null}');

// h(6)
const pg = src("app/help/page.tsx"), ap = src("app/help/[id]/page.tsx"), mw = src("lib/supabase/middleware.ts");
const files = ["app/help/page.tsx", "app/help/[id]/page.tsx", "app/help/help-shell.tsx", "lib/nox/help/bundle.ts", "lib/nox/help/load.ts", "components/nox/help/help-md.tsx", "components/nox/help/help-image.tsx", "components/nox/help/help-index.tsx", "components/nox/help/help-drawer.tsx", "lib/nox/help/nav.ts", "components/nox/help/help-search.tsx", "lib/nox/help/lite.ts", "lib/nox/help/qa.ts"];
check("h(6) 静的・noindex・束に無い id は作らない", pg.includes('export const dynamic = "force-static";') && pg.includes("robots: { index: false, follow: false }") && ap.includes("export const dynamicParams = false;") && ap.includes("robots: { index: false, follow: false }"));
check("h(6b) 柵の外：app/(manage) の外・middleware の PROTECTED に /help が無い", fs.existsSync("app/help/page.tsx") && !fs.existsSync("app/(manage)/help") && !/PROTECTED = \[[^\]]*"\/help"/.test(mw));
check("h(6c) DB・外の通信・env を持たない／/lp と規約に触れない", files.every((f) => { const s = src(f); return !/createClient|supabase|fetch\(|process\.env/.test(s) && !/["'`]\/lp|\/terms|lib\/nox\/legal|lib\/nox\/terms/.test(s); }));

// h(7)
check("h(7) 差し込み口は空の時に今のまま（質問箱は出さない・右上はログイン）", src("components/nox/help/help-index.tsx").includes('{askSlot && <div style={{ marginTop: 12 }} data-help-ask-slot="1">{askSlot}</div>}') && src("app/help/help-shell.tsx").includes("{headerRight === undefined ? HELP_LOGIN_LINK : headerRight}"));

// h(8)〜h(11)（作り直し・12/10 17:45）
const idx = src("components/nox/help/help-index.tsx"), shell = src("app/help/help-shell.tsx"), drawer = src("components/nox/help/help-drawer.tsx"), sgx = src("components/nox/help/help-search.tsx");
const names = b.分け方.map((g) => g.名前);
check("h(8) よく検索される操作は固定の 5 語・入口 4 つの行き先（4 つ目＝問い合わせる・字の便 1）・よく使うガイドは分け方の絞り込み", HELP_POPULAR_WORDS.map((w) => w.label).join() === "初期設定,延長,シフト,領収書,源泉徴収" && HELP_POPULAR_WORDS.map((w) => w.q).join() === "初期設定,延長,シフト,領収書,源泉"
  && idx.includes("onClick={() => run(w.q)}")
  && HELP_QUICK.map((q) => q.href).join() === [helpCatHrefOf("はじめに"), "/help#categories", helpCatHrefOf("困ったとき"), "/help?contact=1"].join() /* ★字の便 1: 4 つ目＝問い合わせる */
  && HELP_RAIL_GUIDES.every((g) => g.cat !== null && names.includes(g.cat) && g.href === helpCatHrefOf(g.cat) && !/\/help\/\d/.test(g.href))
  && ["はじめに", "困ったとき"].every((n) => names.includes(n)) && helpRailKeyOf("毎日の営業") === "register" && helpRailKeyOf("お知らせ") === null);
check("h(8b) ?c= は束の分け方の名前だけ通す", helpCatOf("困ったとき", b.分け方) === "困ったとき" && helpCatOf("<x>", b.分け方) === null && helpCatOf(null, b.分け方) === null && helpCatHrefOf("報酬と給与") === "/help?c=%E5%A0%B1%E9%85%AC%E3%81%A8%E7%B5%A6%E4%B8%8E#articles");
check("h(9) 右上＝ログイン／画面に戻る・デモへの道と「役に立った」を出さない", shell.includes('data-help-head="login">ログイン</Link>') && shell.includes('data-help-head="back">画面に戻る</a>')
  && files.every((f) => !/デモ画面へ|NOX デモを開く|役に立った|改善が必要|href="\/demo/.test(src(f))));
check("h(10) 探す欄＝見本の字と「検索する」・ボタンの字は折り返さない", sgx.includes('placeholder="例：延長料金の変更、打刻、給与"') && sgx.includes('data-help-search-go="1">検索する</button>')
  && /\.nox-help-search button \{[^}]*white-space: nowrap/.test(sgx) && /\.nox-help-tag \{[^}]*white-space: nowrap/.test(idx) && /\.nox-help-more button \{[^}]*white-space: nowrap/.test(idx)
  && /\.nox-help-toggle \{[^}]*white-space: nowrap/.test(shell) && drawer.includes('aria-controls="nox-help-rail"'));
check("h(11) 記事＝ページ・操作の流れの箱・注意は赤・金は飾りだけ・束に無い欄は作らない", ap.includes('sec("手順", "操作の流れ", a.本文.手順)') && src("components/nox/help/help-md.tsx").includes('className="nox-help-steps"')
  && /\.nox-help-alert \{[^}]*border-left: 4px solid var\(--danger\)/.test(ap) && HELP_ALERT_SECTIONS.join() === "できないこと"
  && !/このガイドでできること/.test(ap) && !/color: var\(--champ\)/.test(ap));
check("h(12) 解決しないときはのボタンは字の下に中央（390 も同じ＝狭い幅で横並びに戻さない）", /\.nox-help-callout \{[^}]*flex-direction: column; align-items: center; text-align: center;/.test(idx)
  && !/justify-content: space-between[^}]*\}\s*\.nox-help-callout strong/.test(idx) && !/@media[^{]*\{[^@]*\.nox-help-callout \{[^}]*(display: flex|flex-direction: row|justify-content)/.test(idx));
check("h(13) 殻の地はログインの背景の色だけ（loginBg の中央寄せの flex を持ち込まない＝狭い幅で中身の幅に広がって切れる）", !shell.includes("...t.loginBg") && shell.includes("background: t.loginBg.background") && /\.nox-help-shell \{[^}]*width: 100%/.test(shell));

if (fails.length) { console.error(`✗ verify:nox-help 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-help OK (${pass} checks)`);
