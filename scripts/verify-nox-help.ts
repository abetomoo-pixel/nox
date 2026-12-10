/*
 * verify:nox-help — ヘルプのページ（/help・/help/[id]）の純関数と配線（下書きの CC 12/9 夜・DB 不触・env 不要）。
 *   h(1) 束の読みは壊れない（null・壊れた JSON・形の違いは空の束）
 *   h(2) 公開可の束（docs/manual/build/index.json）の記事は全部出る・内向きの言葉に当たる記事は出さない
 *   h(3) 本文の「（問い N）」＝束にある N はリンク・下書きの N は括弧ごと出さない・文の中の「問い N」は字のまま
 *   h(4) 絵の名前の決まり（../・/・http を通さない）・置いてよい節（手順だけ）・置き場に無い絵は出さない（public/help/ が空でも落ちない）
 *   h(5) 絵の「下」の 5 つの形（数字・数字の中・英字・丸数字・小見出しの名前）
 *   h(6) 柵の外・静的・noindex・DB と外の通信を持たない・/lp と規約に触れない
 *   h(7) 差し込み口（askSlot・headerRight）は空の時に今のまま
 */
import fs from "node:fs";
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
const files = ["app/help/page.tsx", "app/help/[id]/page.tsx", "app/help/help-shell.tsx", "lib/nox/help/bundle.ts", "lib/nox/help/load.ts", "components/nox/help/help-md.tsx", "components/nox/help/help-image.tsx", "components/nox/help/help-index.tsx"];
check("h(6) 静的・noindex・束に無い id は作らない", pg.includes('export const dynamic = "force-static";') && pg.includes("robots: { index: false, follow: false }") && ap.includes("export const dynamicParams = false;") && ap.includes("robots: { index: false, follow: false }"));
check("h(6b) 柵の外：app/(manage) の外・middleware の PROTECTED に /help が無い", fs.existsSync("app/help/page.tsx") && !fs.existsSync("app/(manage)/help") && !/PROTECTED = \[[^\]]*"\/help"/.test(mw));
check("h(6c) DB・外の通信・env を持たない／/lp と規約に触れない", files.every((f) => { const s = src(f); return !/createClient|supabase|fetch\(|process\.env/.test(s) && !/["'`]\/lp|\/terms|lib\/nox\/legal|lib\/nox\/terms/.test(s); }));

// h(7)
check("h(7) 差し込み口は空の時に今のまま（質問箱は出さない・右上はログイン）", src("components/nox/help/help-index.tsx").includes('{askSlot && <div style={{ marginTop: 12 }} data-help-ask-slot="1">{askSlot}</div>}') && src("app/help/help-shell.tsx").includes("{headerRight === undefined ? HELP_LOGIN_LINK : headerRight}"));

if (fails.length) { console.error(`✗ verify:nox-help 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-help OK (${pass} checks)`);
