/*
 * verify:nox-help-suggest — ヘルプの探す欄（入力補助・検索の窓・答えの窓・問い合わせの窓）（相談役 12/11 14:00・14:05・14:20・14:25・14:35・14:55・15:05・下書きの CC・門 6・DB 不触・env 不要・chain には入れていない）。
 *   g(1) 軽い一覧（記事）：本文を持たない・探し方は今の「検索する」（helpSearchOf）と同じ結果（本物の束で 12 語）
 *   ★14:35: 札は「確認済み」（緑）と「この機能はありません」（灰）だけ・開ける役は screen_map の「役」から
 *   ★14:55・15:05: 2 段（探す字だけの軽い一覧を先に配る・答えは窓を開いた時に分け方の塊を 1 つ読む）・qa は build の qa_list.json と qa/NN.json（qa_build案 版 2）
 *   g(2) qa の読み：壊れない（null・壊れた JSON・形の違い）・番号の形・だぶり・塊に答えの無い問・束に無い記事と欠番の近い質問を外す・画面の path は店の中の道だけ・qa の元の記事に無い記事は 1 本 1 問（qa が先）
 *   g(2e) 2 段の形：軽い一覧は 7 つの欄だけ・塊は { 鍵: 答え }・窓で読んだ塊の 1 問を確かめる・塊を読むのは help-session.ts だけ（塊 1 つに 1 回）・route は静的
 *   g(3) qa の探し方と入力補助：最大 8 本・150ms・空の字は 0 本・質問の文の頭 → 質問の文に入る → ほか・番号でも当たる
 *   g(4) 短い説明（記事の代わりの短い答え）：頭の文から・印だけ外す・向かない頭は出さない・上限で切る・本物の束で向かない数 30／79
 *   g(5) 入力補助の部品：combobox と listbox・↑↓・Enter・Esc・欄の外・「『字』で検索する」・0 本の字・行は質問の文と分け方
 *   g(6) 検索の窓：dialog・「近い質問の答え」・上から 3 問・「答えを開く」・「すべての結果を見る（N 件）」（N＝質問の数）・0 問は「合う質問が見つかりません」と 5 語の札・「問い合わせる」・× ・Esc・窓の外・後ろを動かさない・Tab は窓の中
 *   g(7) 答えの窓：並び（質問の答え → 質問 → 札 → 短い答え → 開く画面 → 確認すること → 操作ガイド → 近い質問 → 場所のコピーと問い合わせる）・「この画面を開く」の 3 つの形・「この機能はありません」は「代わりの画面を開く」・読んでいる間の字・場所の URL
 *   g(8) 問い合わせの窓：受付の字・LINE の定数が空の時は LINE の字が窓に出ない・下書きの字・送れるか（ログイン前・役）・今の問い合わせの道（POST /api/inquiry・種類 question）
 *   g(9) 配線：トップは軽い一覧だけを渡す・結果の一覧は「質問」と「記事」の 2 段・?q=NX-0001 で答えの窓・ほかの ?q= は結果の一覧・記事の上にも探す欄・右上の島の返りに役と店（読むだけ）・窓のファイルは通信を持たない
 *   g(11) 束の重さ（14:55・本番のビルドの Out of Memory の後）：client の部品は docs/manual の束と load.ts を import しない・？の窓は開いた時に /help/screens を読む
 *   g(10) 見た目の決まり：ボタンの字は折り返さない・窓のボタンは中央の組・390 で窓は横いっぱいに近い・よく検索される 5 語は今のまま
 */
import fs from "node:fs";
import { helpBundleOf, helpSearchOf, HELP_BUNDLE_PATH, type HelpArticle } from "../lib/nox/help/bundle";
import { HELP_RESULT_TOP, HELP_SUGGEST_DELAY_MS, HELP_SUGGEST_MAX, HELP_SUMMARY_MAX, helpLiteOf, helpLiteSearchOf, helpSummaryOf } from "../lib/nox/help/lite";
import { HELP_INQUIRY_NOTE, HELP_QA_ARTICLE_FALLBACK, HELP_QA_CHUNK_RE, HELP_QA_KEY_RE, HELP_QA_LIST_PATH, HELP_QA_MARKS, HELP_QA_NO_RE, HELP_SUPPORT, helpFromOf, helpFromParamOf, helpInquiryAutoOf, helpInquiryBodyOf, helpPlanJaOf, helpInquiryLineShownOf, HELP_INQUIRY_AUTO_HEAD, HELP_INQUIRY_MAX, helpInquiryDraftOf, helpInquirySendOf, helpInquirySubjectOf, helpLineOf, helpOpenLabelOf, helpOpenPlanOf, helpQaAnswerParseOf, helpQaBadgeOf, helpQaChunkOf, helpQaChunkPathOf, helpQaChunksOf, helpQaChunkUrlOf, helpQaFromArticles, helpQaLinkOf, helpQaListOf, helpQaLiteListParseOf, helpQaLiteOf, helpQaMergeOf, helpQaPathOk, helpQaSearchOf, helpQaSuggestOf, helpScreenRolesOf, type HelpQa } from "../lib/nox/help/qa";
import path from "node:path";
import { HELP_POPULAR_WORDS } from "../lib/nox/help/nav";
import { inquiryKindsFor } from "../lib/nox/inquiry/labels";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, d?: unknown) { if (ok) pass++; else fails.push(`${label}${d !== undefined ? `: ${JSON.stringify(d)}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");

const b = helpBundleOf(src(HELP_BUNDLE_PATH));
const ids = new Set(b.記事.map((a) => a.id));
const lite = b.記事.map(helpLiteOf);

// g(1)
check("g(1) 軽い一覧は本文・絵・できる人・飛び先・短い説明を持たない（6 つの欄だけ＝短い説明は記事を 1 問にした物の答えとして窓で読む）", lite.length === b.記事.length && lite.every((a) => Object.keys(a).join() === "id,問い,分け方,画面,別の言い方,つまずき"));
const WORDS = ["シフト", "延長", "源泉", "領収書", "初期設定", "打刻", "pin", "給与 明細", "キャスト　写真", "レジ", "締め", "zzz"];
const diff = WORDS.filter((w) => helpSearchOf(b.記事, w).map((a) => a.id).join() !== helpLiteSearchOf(lite, w).map((a) => a.id).join());
check("g(1b) 記事の探し方は今の「検索する」と同じ結果（本物の束で 12 語・空白と全角の空白で分けた語も）", diff.length === 0, diff);

// g(2)
// build の形（qa_build案 版 2）：軽い一覧 { 分け方: { NN: 名 }, 問: [[番号, NN, 質問, 別の言い方, 札|null]] } と塊 qa/NN.json { 番号: 答え }
const titles = new Map(b.記事.map((a) => [a.id, a.問い]));
const ans1 = (o: Record<string, unknown> = {}) => ({ 番号: "NX-0001", 質問: "シフトを組みたい", だれ向け: ["店長"], 札: null, 答え: ["シフトで組みます。", "希望を見ます。"], 開く画面: { 名: "シフト", path: "/shift" }, 確認すること: ["期間"], 元の記事: [18, 5], 近い質問: ["NX-0002", "NX-0032", "NX-9999"], 根拠: ["app/x.ts:1"], ...o });
const listRaw = JSON.stringify({ 分け方: { "01": "はじめに・初期設定", "02": "ログイン" }, 問: [["NX-0001", "01", "シフトを組みたい", ["シフト作成"], null], ["NX-0001", "01", "だぶり", [], null], ["NX-0002", "02", "打刻を直したい", [], "確認済み"], ["NX-1", "01", "番号の形が違う", [], null], ["NX-0003", "01", "答えが塊に無い", [], null], ["NX-0004", "01", "印が違う", [], "見本"], ["NX-0005", "02", "答えが空", [], null], "x", null] });
const chunkRaw: Record<string, string> = {
  "01": JSON.stringify({ "NX-0001": ans1(), "NX-0004": ans1({ 番号: "NX-0004", 開く画面: { 名: "初期設定", path: "/setup#step" }, 近い質問: [] }) }),
  "02": JSON.stringify({ "NX-0002": ans1({ 番号: "NX-0002", 札: "確認済み", 元の記事: [99999], 開く画面: { 名: "外", path: "https://evil.example/x" }, 近い質問: ["NX-0002"] }), "NX-0005": ans1({ 番号: "NX-0005", 答え: [] }) }),
};
const roles = helpScreenRolesOf(JSON.stringify({ 画面: [{ 画面: "/shift", 役: ["オーナー", "店長", "社長"] }, { 画面: "/setup", 役: [] }, { 記事: [] }] }));
const ql = helpQaListOf(listRaw, (nn) => chunkRaw[nn] ?? null, titles, roles);
check("g(2) qa の読みは壊れない（null・壊れた JSON・形の違い・塊が無い・塊が壊れている は空かその問だけ外す）", [null, undefined, "", "{", "[]", "{\"問\":3}"].every((r) => helpQaListOf(r as string | null, () => null, titles).length === 0)
  && helpQaListOf(listRaw, () => "{", titles).length === 0 && helpQaListOf(listRaw, () => null, titles).length === 0);
check("g(2b) 番号の形（NX-0000）・質問と答えが要る・だぶりは先の 1 つ・塊に答えの無い問は外す", HELP_QA_NO_RE.test("NX-0001") && !HELP_QA_NO_RE.test("NX-1") && ql.map((x) => x.番号).join() === "NX-0001,NX-0002,NX-0004" && ql[0].質問 === "シフトを組みたい");
check("g(2b2) 欄の読み替え：分け方の番号→名と塊・だれ向け→対象・答えはつないで 1 つ・開く画面 { 名, path }→画面・元の記事の 1 つ目→記事（題つき）・札 null＝行で確かめた（札なし）・ほかの印は空・根拠は持たない",
  ql[0].分け方 === "はじめに・初期設定" && ql[0].塊 === "01" && ql[1].塊 === "02" && ql[0].対象.join() === "店長" && ql[0].短い答え === "シフトで組みます。希望を見ます。" && ql[0].画面?.名前 === "シフト" && ql[0].画面?.path === "/shift" && ql[0].記事?.id === 18 && ql[0].記事?.題 === titles.get(18)
  && ql[0].印 === "行で確かめた" && ql[1].印 === "確認済み" && ql[2].印 === "" && ql[2].画面?.path === "/setup#step" && !("根拠" in ql[0]) && HELP_QA_MARKS.join() === "確認済み,行で確かめた,この機能はありません");
check("g(2b3) 開ける役は screen_map の「役」を道（? と # を外す）で引く・4 つの字だけ・無い画面は空＝全員", ql[0].画面?.役.join() === "オーナー,店長" && ql[2].画面?.役.length === 0 && roles.size === 1 && helpScreenRolesOf(null).size === 0 && helpScreenRolesOf("{").size === 0);
check("g(2c) 束に無い記事・欠番と一覧に無い近い質問（NX-0032 など）・自分自身は外す・外へ飛ぶ path は画面ごと外す", ql[0].近い質問.join() === "NX-0002" && ql[1].記事 === null && ql[1].画面 === null && ql[1].近い質問.length === 0 && helpQaPathOk("/setup#step")
  && helpQaPathOk("/payroll?tab=attendance") && !helpQaPathOk("//evil") && !helpQaPathOk("https://x") && !helpQaPathOk("/a\\b") && !helpQaPathOk("javascript:alert(1)"));
const fb = helpQaFromArticles(b.記事.map((a) => ({ ...helpLiteOf(a), 説明: helpSummaryOf(a) })));
const merged = helpQaMergeOf(ql, fb);
check("g(2d) qa の元の記事に無い記事は 1 本 1 問（鍵 a＋記事の番号・番号と印は空・題が質問・本文の頭が短い答え・向かない記事は決まった 1 文・塊 a）・qa が先・qa の元の記事の記事は出さない",
  fb.length === b.記事.length && fb.every((x) => x.番号 === "" && x.鍵 === `a${x.記事?.id}` && x.塊 === "a" && x.印 === "" && x.短い答え !== "") && fb.filter((x) => x.短い答え === HELP_QA_ARTICLE_FALLBACK).length === b.記事.filter((a) => helpSummaryOf(a) === null).length
  && ids.has(18) && merged.slice(0, 3).every((x) => x.番号 !== "") && !merged.some((x) => x.鍵 === "a18") && merged.some((x) => x.鍵 === "a5") && merged.length === 3 + fb.length - 1
  && HELP_QA_LIST_PATH === "docs/manual/build/qa_list.json" && helpQaChunkPathOf("07") === "docs/manual/build/qa/07.json");
const lq = helpQaLiteOf(ql[0]); const ch = helpQaChunkOf(merged, "01");
check("g(2e) 2 段の形：軽い一覧は 7 つの欄だけ（答えを持たない）・塊は { 鍵: 答え }（答えは探す字を持たない）・塊の名は 01〜20 と a", Object.keys(lq).join() === "鍵,番号,質問,別の言い方,分け方,印,塊" && Object.keys(ch).join() === "NX-0001,NX-0004"
  && Object.keys(ch["NX-0001"]).filter((k) => k !== "答えの行").join() === "鍵,対象,短い答え,画面,確認すること,記事,近い質問" /* ★夜便 2 A-1: 答えの行（2 行以上の時だけ）を足した */ && helpQaChunksOf(merged).join() === "01,02,a" && HELP_QA_CHUNK_RE.test("01") && HELP_QA_CHUNK_RE.test("a") && !HELP_QA_CHUNK_RE.test("../x") && helpQaChunkUrlOf("07") === "/help/qa/07");
check("g(2f) 窓で読んだ塊の 1 問を確かめる（無い・形の違い・鍵の違いは null・外へ飛ぶ path は画面ごと外す・近い質問は鍵の形だけ）", helpQaAnswerParseOf(JSON.parse(JSON.stringify(ch["NX-0001"])), "NX-0001")?.短い答え === ch["NX-0001"].短い答え
  && helpQaAnswerParseOf(undefined, "NX-0001") === null && helpQaAnswerParseOf(ch["NX-0001"], "NX-0004") === null && helpQaAnswerParseOf({ 鍵: "a1", 短い答え: "x", 画面: { 名前: "外", path: "https://x" }, 近い質問: ["../x", "NX-0001"] }, "a1")?.画面 === null
  && helpQaAnswerParseOf({ 鍵: "a1", 短い答え: "x", 近い質問: ["../x", "NX-0001"] }, "a1")?.近い質問.join() === "NX-0001" && HELP_QA_KEY_RE.test("a113") && !HELP_QA_KEY_RE.test("x"));
// 本物の qa（docs/manual/build/qa_list.json がある時だけ＝門 6 の束でマニュアル用 CC が書く・今の main には無い）
const realList = (() => { try { return fs.readFileSync(HELP_QA_LIST_PATH, "utf8"); } catch { return null; } })();
if (realList) {
  const real = helpQaListOf(realList, (nn) => { try { return fs.readFileSync(helpQaChunkPathOf(nn), "utf8"); } catch { return null; } }, titles);
  const n = (JSON.parse(realList) as { 問: unknown[] }).問.length;
  check("g(2g) 本物の qa：一覧の問は全部読める（塊に答えがある）・近い質問に欠番が出ても落ちない", real.length === n && real.every((x) => x.近い質問.every((k) => real.some((y) => y.番号 === k))), { real: real.length, n });
}

// g(3)
const mk = (番号: string, 質問: string, o: Partial<HelpQa> = {}): HelpQa => ({ 鍵: 番号 || "a1", 番号, 質問, 別の言い方: [], 分け方: "x", 対象: [], 印: "", 塊: "01", 短い答え: "a", 画面: null, 確認すること: [], 記事: null, 近い質問: [], ...o });
const pool = [mk("NX-0001", "店の打刻", { 別の言い方: ["シフト"] }), mk("NX-0002", "あとでシフトを直す"), mk("NX-0003", "シフトを作る")];
check("g(3) 入力補助は最大 8 本・150ms・空の字は 0 本", HELP_SUGGEST_MAX === 8 && HELP_SUGGEST_DELAY_MS === 150 && helpQaSuggestOf(pool, "").length === 0 && helpQaSuggestOf(pool, "　 ").length === 0
  && helpQaSuggestOf(Array.from({ length: 12 }, (_, i) => mk(`NX-00${10 + i}`, `シフト ${i}`)), "シフト").length === 8);
check("g(3b) 並び：質問の文の頭 → 質問の文に入る → 別の言い方などで当たる（同じ組は並びの順）・番号でも当たる", helpQaSuggestOf(pool, "シフト").map((x) => x.番号).join() === "NX-0003,NX-0002,NX-0001" && helpQaSearchOf(pool, "nx-0002").length === 1 && helpQaSearchOf(pool, "シフト 作る").length === 1);
check("g(3c) 記事を 1 問にした物（qa がそろう前）でも本物の束の「シフト」で 8 本・qa は記事の 1 問より先（同じ字でも）", helpQaSuggestOf(fb, "シフト").length === 8
  && helpQaSuggestOf([mk("", "シフトを作る", { 鍵: "a1" }), mk("NX-0009", "あとでシフト")], "シフト").map((x) => x.鍵).join() === "NX-0009,a1");

// g(4)
const art = (body: Partial<HelpArticle["本文"]>): HelpArticle => ({ id: 1, 問い: "t", 別の言い方: [], 分け方: "x", できる人: [], 画面: "", 飛び先: [], 絵: [], 本文: { まず知っておくこと: null, ほかの節: [], 手順: null, いつから効くか: null, よくあるつまずき: null, 関係する問い: [], ...body } });
check("g(4) 説明は頭の文から・印だけ外す（箇条・太字・（問い N））", helpSummaryOf(art({ まず知っておくこと: "- **できます。** 棚卸しで出ます（問い 43）。\n- 次" })) === "できます。 棚卸しで出ます。"
  && helpSummaryOf(art({ ほかの節: [{ 見出し: "できないこと", 本文: "**消せません。** 代わりに取り消します。" }] })) === "消せません。 代わりに取り消します。");
check("g(4b) 向かない頭は出さない（表・見出し・手順の番号・丸数字・文の終わりが無い）", [art({ まず知っておくこと: "| a | b |" }), art({ ほかの節: [{ 見出し: "x", 本文: "### A. 足す\n\n1. 押す" }] }), art({ 手順: "1. 押す。" }), art({ 手順: "① 押す。" }), art({ まず知っておくこと: "キャスト" }), art({})].every((a) => helpSummaryOf(a) === null));
const long = helpSummaryOf(art({ まず知っておくこと: "あ".repeat(200) + "。" }));
check("g(4c) 長い頭は上限で切って「…」（2 行で切るのは画面の CSS）", long !== null && long.length === HELP_SUMMARY_MAX && long.endsWith("…"));
const none = b.記事.filter((a) => helpSummaryOf(a) === null).length;
check("g(4d) 本物の束：説明に向かない記事の数（README に書いた数＝79 本のうち 30 本・束が替わればここも替わる）", b.記事.length !== 79 || none === 30, { all: b.記事.length, none });

// g(5)
const sg = src("components/nox/help/help-search.tsx");
check("g(5) combobox と listbox（aria-expanded・aria-controls・aria-activedescendant・option・aria-selected）", sg.includes('role="combobox"') && sg.includes("aria-expanded={shown}") && sg.includes("aria-controls={listId}") && sg.includes("aria-activedescendant=") && sg.includes('role="listbox"') && sg.includes('role="option"') && sg.includes("aria-selected="));
check("g(5b) ↑↓ で選ぶ・Enter で答えの窓（選んでいない時は検索の窓）・Esc と欄の外で閉じる", sg.includes('e.key === "ArrowDown" || e.key === "ArrowUp"') && sg.includes('e.key === "Enter" && shown && active >= 0 && active < goIdx') && sg.includes('e.key === "Escape" && shown') && sg.includes('document.addEventListener("mousedown", onDown)') && sg.includes("onSubmit={(e) => { e.preventDefault(); openSearch(value); }}"));
check("g(5c) 一番下に「『字』で検索する」・0 本は「合う質問が見つかりません」・行は質問の文と小さく分け方", sg.includes("⌕ 『{word}』で検索する") && sg.includes(">合う質問が見つかりません</li>") && sg.includes("<b>{x.質問}</b><small>{x.分け方}</small>"));

// g(6)
check("g(6) 検索の窓＝dialog（aria-modal）・「近い質問の答え」・打った字・上から 3 問・「答えを開く」", sg.includes('role="dialog" aria-modal="true" aria-labelledby={titleId}') && sg.includes('{head("近い質問の答え", null, "")}') && sg.includes("<h2 id={titleId}>{title}</h2>") && sg.includes("『{view.q}』") && HELP_RESULT_TOP === 3 && sg.includes("hits.slice(0, HELP_RESULT_TOP)") && sg.includes('data-help-result-open="1">答えを開く</button>'));
check("g(6b) 答えを読むまでは質問と分け方・読んだら短い答え（2 行）・「すべての結果を見る（N 件）」＝質問の数（14:55 の決め 2）・0 問は「合う質問が見つかりません」と 5 語の札・「問い合わせる」", sg.includes('{sum ? <p data-help-result-summary="1">{sum}</p> : <p data-help-result-cat="1">{x.分け方}</p>}') && sg.includes("const hits = helpQaSearchOf(qa, view.q);") && sg.includes("data-help-result-all={hits.length}>すべての結果を見る（{hits.length} 件）") && !/helpLiteSearchOf|HelpLite\b/.test(sg)
  && sg.includes(">合う質問が見つかりません</p>") && sg.includes("popular.map((w) =>") && sg.includes('data-help-result-contact="1">問い合わせる</button>'));
check("g(6c) × ・Esc・窓の外で閉じて探す欄へ戻る（字は残す）・開いている間は後ろを動かさない・Tab は窓の中", sg.includes('aria-label="閉じる" onClick={closeAll}') && sg.includes('if (e.key === "Escape") { e.preventDefault(); closeAll(); return; }') && sg.includes("if (e.target === e.currentTarget) closeAll();")
  && sg.includes("const unlock = lockPageScroll();") && sg.includes("unlock(); };") /* ★12/16 夜（N2）: 後ろ止めは lockPageScroll（html と body の両方） */ && sg.includes("inputRef.current?.focus()") && sg.includes('if (e.key !== "Tab" || !dlgRef.current) return;') && !/onValue\(""\)/.test(sg));

// g(7)
const order = ['{head("質問の答え", view.back, "data-help-answer-back")}', "nox-help-rd-question\"", "nox-help-rd-chips\" data", "nox-help-rd-answer\" data", "<h3>開く画面</h3>", "{helpOpenLabelOf(x.印)}</a>", "<h3>うまくいかないときに確認すること</h3>", "操作ガイド『{ans.記事.題}』を開く", "<h3>近い質問</h3>", ">この質問の場所をコピー</button>", ">解決しないので問い合わせる</button>"].map((s) => sg.indexOf(s));
check("g(7) 答えの窓の並び（質問の答え → 質問 → 札 → 短い答え（左に色の線）→ 開く画面 → 確認すること → 操作ガイド → 近い質問 → 場所のコピーと問い合わせる）", order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1])) && /\.nox-help-rd-answer \{[^}]*border-left: 4px solid/.test(sg)
  && sg.includes("<span>{x.分け方}</span>") && sg.includes("対象：{ans.対象.join(\"・\")}") && sg.includes("<Badge m={x.印} /></div>"), order);
check("g(7f) 答えを読んでいる間は「答えを読んでいます…」（質問と札は先に出る）・読めない時は「答えを読めませんでした…」・答えは窓を開いた時に読む（検索の窓は上の 3 問・答えの窓はその問）", sg.includes(">答えを読んでいます…</p>") && sg.includes("答えを読めませんでした。少し待ってから開き直してください。")
  && sg.includes("need(helpQaSearchOf(qa, v.q).slice(0, HELP_RESULT_TOP));") && sg.includes("if (v.x) need([v.x]);") && sg.includes("fetchHelpAnswer(x).then("));
check("g(7e) 札は「確認済み」（緑）と「この機能はありません」（灰）だけ・「行で確かめた」と印なしは出さない・近い質問の行も同じ決まり（14:35）", helpQaBadgeOf("確認済み")?.tone === "ok" && helpQaBadgeOf("この機能はありません")?.tone === "none" && helpQaBadgeOf("行で確かめた") === null && helpQaBadgeOf("") === null
  && sg.includes("<span>{y.質問}</span><Badge m={y.印} />") && /\.nox-help-rd-badge\[data-tone="ok"\] \{[^}]*color: var\(--ok\)/.test(sg) && /\.nox-help-rd-badge\[data-tone="none"\] \{[^}]*#8a8f96/.test(sg) && !/行で確かめた/.test(sg));
const scr = { 名前: "シフト", path: "/shift?tab=make&step=1", 役: ["オーナー", "店長"] };
const pOpen = helpOpenPlanOf(scr, { head: "back", role: "manager" }), pLogin = helpOpenPlanOf(scr, { head: "login", role: null }), pDeny = helpOpenPlanOf(scr, { head: "back", role: "cast" }), pAll = helpOpenPlanOf({ ...scr, 役: [] }, { head: "back", role: "cast" });
check("g(7b) 「この画面を開く」：ログイン中で開ける役＝その道（同じタブ）／ログイン前＝ログインの後にその道へ／開けない役＝「この画面は（役）だけが開けます」", pOpen?.kind === "open" && pOpen.href === "/shift?tab=make&step=1" && pLogin?.kind === "login" && pLogin.href === "/login?next=%2Fshift%3Ftab%3Dmake%26step%3D1"
  && pDeny?.kind === "deny" && pDeny.text === "この画面はオーナー・店長だけが開けます" && pAll?.kind === "open" && helpOpenPlanOf(null, { head: "back", role: "owner" }) === null && helpOpenPlanOf(scr, { head: "none", role: null })?.kind === "deny"
  && sg.includes('<a className="nox-help-rd-fill" href={plan.href} data-help-answer-open={plan.kind}>{helpOpenLabelOf(x.印)}</a>'));
check("g(7g) 「この機能はありません」の問いで開く画面がある時のボタンは「代わりの画面を開く」（14:55 の決め 8）・ほかは「この画面を開く」", helpOpenLabelOf("この機能はありません") === "代わりの画面を開く" && helpOpenLabelOf("行で確かめた") === "この画面を開く" && helpOpenLabelOf("確認済み") === "この画面を開く" && helpOpenLabelOf("") === "この画面を開く");
check("g(7c) この質問の場所＝/help?q=NX-0001（記事を 1 問にした物は記事の道）", helpQaLinkOf("https://x.jp", { 番号: "NX-0001", 鍵: "NX-0001" }) === "https://x.jp/help?q=NX-0001" && helpQaLinkOf("https://x.jp", { 番号: "", 鍵: "a7" }) === "https://x.jp/help/7" && helpQaLinkOf("https://x.jp", { 番号: "", 鍵: "x" }) === null);
check("g(7d) 近い質問は軽い一覧から引く（一覧に無い鍵は出さない）・押すとその答え・「‹ 戻る」で前の窓", sg.includes("ans.近い質問.map((n) => byKey.get(n)).filter((y): y is HelpQaLite => !!y)") && sg.includes('show({ kind: "answer", x: y, back: view })') && sg.includes('{...{ [backKey]: "1" }}>‹ 戻る</button>'));

// g(8)
// ★字の便 1（Agoora 12/14・当てる形_問い合わせの窓 8 節の決め・字は (B)）: 窓の中身は help-inquiry.tsx（探す欄・箇所の［？］・マスタの画面で同じ物）
const inq = src("components/nox/help/help-inquiry.tsx");
check("g(8) 受付の字（(B)・濃く）・見出し「問い合わせる」と「‹ 戻る」・問い合わせの文・「文をコピーする」「この内容で送る」・探す欄の窓は共通の中身を使う", HELP_SUPPORT.受付 === "受付：平日 10:00〜18:00・翌営業日までに返信" && inq.includes("{HELP_SUPPORT.受付}")
  && sg.includes(`{head("問い合わせる", view.back, "data-help-inquiry-back")}`) && sg.includes("<HelpInquiryBody session={session} x={view.x} from={fromNow} />") && inq.includes(">問い合わせの文</label>") && inq.includes("data-help-inquiry-copy=\"1\">文をコピーする</button>") && inq.includes("\"この内容で送る\"}</button>")
  && /\.nox-help-iq-hours \{[^}]*color: var\(--ink\)/.test(inq) && !/var\(--sub\)|font-size: 1[0-3](\.\d)?px/.test(inq.split("HELP_INQUIRY_CSS = `")[1]?.split("`;")[0] ?? "x"));
const walk8 = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk8(path.join(d, e.name)) : /\.(tsx?|jsx?)$/.test(e.name) ? [path.join(d, e.name)] : []));
check("g(8b) LINE の窓口＝名前「NOXサポート」・ID @276htrlr・友だち追加のリンク https://lin.ee/tFmSXu4c（Agoora 12/14）・値は qa.ts の 1 か所だけ・どれかが空なら箱ごと出さない・a の href を開くだけ（API・鍵を持たない）",
  HELP_SUPPORT.名前 === "NOXサポート" && HELP_SUPPORT.lineId === "@276htrlr" && HELP_SUPPORT.lineUrl === "https://lin.ee/tFmSXu4c" && helpLineOf()?.url === "https://lin.ee/tFmSXu4c"
  && helpLineOf({ lineId: "@a", lineUrl: "" }) === null && helpLineOf({ lineId: "", lineUrl: "https://x" }) === null && helpLineOf({ lineId: "@a", lineUrl: "http://x" }) === null
  && inq.includes("{line && helpInquiryLineShownOf(sess, kiosk) && (") && inq.includes(`href={line.url} target="_blank" rel="noopener noreferrer" data-help-inquiry-line-add="1">LINE で友だち追加する</a>`) && inq.includes("LINE ID：{line.id}")
  && [...walk8("app"), ...walk8("components"), ...walk8("lib")].filter((p) => /lin\.ee\/|@276htrlr/.test(src(p))).map((p) => p.replace(/\\/g, "/")).join() === "lib/nox/help/qa.ts"
  && ![inq, src("lib/nox/help/qa.ts")].some((x) => /api\.line\.me|channel_?access|LINE_CHANNEL/i.test(x)));
check("g(8c) 下書きは「困っていること：」だけ・添える物（立場・直前の画面・関係する質問の番号）は送る時に本文の後ろへ（BANZEN と同じ）・2000 字まで（書いた文の方を切る）",
  helpInquiryDraftOf() === "困っていること：\n" && helpInquiryAutoOf({ role: "manager", from: "/shift", x: { 番号: "NX-0001" } }) === `${HELP_INQUIRY_AUTO_HEAD}\n立場：店長\n直前の画面：/shift\n関係する質問：NX-0001`
  && helpInquiryAutoOf({ role: null, from: null, x: null }) === `${HELP_INQUIRY_AUTO_HEAD}\n立場：（ログインしていません）` && helpInquiryBodyOf("あ".repeat(3000), "添").length === HELP_INQUIRY_MAX && helpInquiryBodyOf("あ".repeat(3000), "添").endsWith("\n\n添")
  && helpInquiryBodyOf("困っていること：x\n", "添") === "困っていること：x\n\n添" && inq.includes("helpInquiryBodyOf(text, helpInquiryAutoOf({ role: sess.role, plan: sess.plan ?? null, from, x, pick }))") /* ★ヘルプの窓 段 1: 選んだ困りごと（pick）を添える（窓の外は null＝行を足さない） */
  /* ★字の便 1（相談役 12/14 の決め 3）: プランは読めた時だけ（立場の次の行）・org_billing はオーナーだけ読める＝ほかの役は null */
  && helpInquiryAutoOf({ role: "owner", plan: "ご契約中（月払い）", from: null, x: null }) === `${HELP_INQUIRY_AUTO_HEAD}\n立場：オーナー\nプラン：ご契約中（月払い）`
  && helpPlanJaOf({ status: "active", interval: "month" }) === "ご契約中（月払い）" && helpPlanJaOf({ status: "active", interval: "year", collection_method: "send_invoice" }) === "ご契約中（年払い・銀行振込）"
  && helpPlanJaOf({ status: "trialing", interval: null }) === "お試し中" && helpPlanJaOf(null) === null && helpPlanJaOf({ status: "x" }) === null
  && helpFromOf("https://x.jp/shift?tab=1", "https://x.jp") === "/shift" && helpFromOf("https://x.jp/help/3", "https://x.jp") === null && helpFromOf("https://y.jp/shift", "https://x.jp") === null
  && helpFromParamOf("/register?tab=a") === "/register?tab=a" && helpFromParamOf("/help/3") === null && helpFromParamOf("//x") === null && helpFromParamOf("https://x") === null && helpFromParamOf(null) === null);
check("g(8d) 送れるか：ログイン前＝login・オーナーと店長＝ok・ほかの役＝role（送るボタンは ok の時だけ）・断りは 1 行・件名は 60 字まで・LINE の箱はオーナー・店長・ログイン前だけ（スタッフ・キャスト・店の端末は出さない＝8 節の決め 2・6）",
  helpInquirySendOf({ head: "login", role: null }) === "login" && helpInquirySendOf({ head: "back", role: "owner" }) === "ok" && helpInquirySendOf({ head: "back", role: "manager" }) === "ok"
  && helpInquirySendOf({ head: "back", role: "cast" }) === "role" && helpInquirySendOf({ head: "back", role: "staff" }) === "role" && helpInquirySubjectOf({ 番号: "NX-0001", 質問: "あ".repeat(100) }).length === 60
  && HELP_INQUIRY_NOTE.login === "送るにはログインが要ります" && HELP_INQUIRY_NOTE.role === "送れるのはオーナーと店長です" && inq.includes(`{can === "ok" && <button`)
  && helpInquiryLineShownOf({ head: "back", role: "owner" }, false) && helpInquiryLineShownOf({ head: "login", role: null }, false) && !helpInquiryLineShownOf({ head: "back", role: "cast" }, false) && !helpInquiryLineShownOf({ head: "back", role: "staff" }, false) && !helpInquiryLineShownOf({ head: "back", role: "manager" }, true));
const ses = src("components/nox/help/help-session.ts");
check("g(8e) この内容で送る＝今の問い合わせの道（POST /api/inquiry・種類 question・冪等キー・内容 2000 字まで）・question は今の道でオーナーと店長が送れる種類", ses.includes('fetch("/api/inquiry", { method: "POST"') && ses.includes('kind: "question"') && ses.includes("idemKey: crypto.randomUUID()") && ses.includes("body: body.slice(0, 2000)")
  && inquiryKindsFor("owner").includes("question") && inquiryKindsFor("manager").includes("question") && inquiryKindsFor("cast").length === 0);
check("g(8f) 答えの塊を読むのは help-session.ts だけ（その問の分け方の塊を 1 つ・塊 1 つに 1 回・失敗は読み直す・形の違う鍵と塊は読まない）", ses.includes("fetch(helpQaChunkUrlOf(x.塊))") && ses.includes("chunkOnce.get(x.塊)") && ses.includes("chunkOnce.delete(x.塊)") && ses.includes("!HELP_QA_KEY_RE.test(x.鍵) || !HELP_QA_CHUNK_RE.test(x.塊)") && ses.includes("helpQaAnswerParseOf(c[x.鍵], x.鍵)"));
check("g(8g) /help?contact=1 で問い合わせの窓（頭の 4 つ目・AI の質問箱・解約の案内＝8 節の決め 5）・マスタの画面は店舗の追加の依頼だけ今の欄（決め 4）", src("components/nox/help/help-index.tsx").includes('const contact = sp.get("contact") === "1";') && sg.includes('useEffect(() => { if (inquiryKey) show({ kind: "inquiry", x: null, back: null }); }, [inquiryKey, show]);')
  && src("components/nox/help/help-ask.tsx").includes('<Link href="/help?contact=1" data-help-ask-contact="ops">') && src("app/(manage)/billing/billing-board.tsx").includes('const BILLING_CONTACT_HREF = "/help?contact=1";') && !/href="\/master\/inquiry"/.test(src("components/nox/help/help-ask.tsx"))
  && src("app/(manage)/master/inquiry/inquiry-board.tsx").includes("<HelpInquiryBody session={helpSession}") && !/件名（/.test(src("app/(manage)/master/inquiry/inquiry-board.tsx")));

// g(9)
const idx = src("components/nox/help/help-index.tsx"), pg = src("app/help/page.tsx"), ap = src("app/help/[id]/page.tsx"), head = src("app/api/help/head/route.ts");
check("g(9) トップは軽い一覧だけを渡す（束の本文と qa の答えを配らない）・一覧の探し方も軽い一覧", pg.includes("<HelpIndex articles={b.記事.map(helpLiteOf)} qa={loadHelpQaLite(b)}") && idx.includes("articles: HelpLite[]; qa: HelpQaLite[]") && idx.includes("helpLiteSearchOf(articles, q)") && !/HelpArticle\b|HelpQa\b/.test(idx)
  && src("lib/nox/help/load.ts").includes("export const loadHelpQaLite = (b: HelpBundle): HelpQaLite[] => loadHelpQaAll(b).map(helpQaLiteOf);"));
check("g(9e) 探した時の結果の一覧は「質問」（N 件・行を押すと答えの窓）と「記事」の 2 段（14:55 の決め 2）", idx.includes("const qHits = useMemo(() => (q.trim() ? helpQaSearchOf(qa, q) : []), [qa, q]);") && idx.includes('<h3 className="nox-help-stage">質問<small>{qHits.length} 件</small></h3>') && idx.includes('<h3 className="nox-help-stage">記事<small>{hits.length} 本</small></h3>')
  && idx.indexOf(">質問<small>") < idx.indexOf(">記事<small>") && idx.includes("onClick={() => openAnswer(x.鍵)} data-help-qrow={x.鍵}") && idx.includes(">合う質問が見つかりません</p>"));
const rq = src("app/help/qa/[chunk]/route.ts"), rs = src("app/help/screens/route.ts");
check("g(9f) 答えの塊と画面ごとの記事は build の時に作る静的な JSON（force-static・無い塊は作らない・GET だけ・DB と通信を持たない・/help は柵の外）", rq.includes('export const dynamic = "force-static";') && rq.includes("export const dynamicParams = false;") && rq.includes("helpQaChunksOf(loadHelpQaAll(loadHelpBundle())).map((chunk) => ({ chunk }))") && rq.includes("NextResponse.json(helpQaChunkOf(list, chunk))")
  && rs.includes('export const dynamic = "force-static";') && rs.includes('import screenMap from "@/docs/manual/build/screen_map.json";') && [rq, rs].every((x) => !/export async function (POST|PUT|PATCH|DELETE)|createClient|supabase|process\.env|fetch\(/.test(x)));
check("g(9b) ?q=NX-0001 は答えの窓・ほかの ?q= は結果の一覧・トップの探す欄は HelpSearch・5 語の札は今のまま", idx.includes("if (HELP_QA_NO_RE.test(w)) openAnswer(w);") && idx.includes("else run(w);") && idx.includes('const rawQ = sp.get("q")') && idx.includes("<HelpSearch qa={qa} value={input}") && idx.includes("onClick={() => run(w.q)}"));
check("g(9g) 記事のページは軽い一覧を HTML に入れない＝欄に初めて触れた時に /help/qa-list（静的）を 1 回だけ読む・届くまで入力補助は「読んでいます…」", src("app/help/qa-list/route.ts").includes('export const dynamic = "force-static";') && src("app/help/qa-list/route.ts").includes("NextResponse.json(loadHelpQaLite(loadHelpBundle()))")
  && ses.includes("fetch(HELP_QA_LIST_URL)") && ses.includes("if (!l) listOnce = null;") && sg.includes("qa={qa ?? []} waiting={qa === null} onTouch={touch}") && sg.includes('data-help-suggest-wait="1">読んでいます…</li>') && sg.includes("onFocus={onTouch}")
  && helpQaLiteListParseOf([helpQaLiteOf(ql[0]), { 鍵: "../x", 質問: "a", 塊: "01" }, { 鍵: "NX-0001", 番号: "NX-0002", 質問: "a", 塊: "01" }, 3])?.length === 1 && helpQaLiteListParseOf({}) === null);
check("g(9c) 記事の上にも探す欄（記事の枠の上・14:55 の決め 4・すべての結果は /help?q= へ・同じタブ）", ap.includes("<HelpArticleSearch popular={HELP_POPULAR_WORDS} />") && !/loadHelpQa/.test(ap) && sg.includes("router.push(`/help?q=${encodeURIComponent(q)}#articles`)"));
check("g(9d) 右上の島の返りに役と今の店（GET だけ・読むだけ・書かない）・窓のファイルと qa.ts と lite.ts は通信・DB・env を持たない", head.includes("NextResponse.json({ head, role, storeId, plan }") && head.includes('supabase.from("org_billing").select("status, interval, collection_method").maybeSingle()') && head.includes('supabase.rpc("auth_role")') && head.includes("currentStoreIdOf(supabase)") && !/export async function (POST|PUT|PATCH|DELETE)/.test(head) && !/\.insert\(|\.update\(|\.delete\(|\.upsert\(/.test(head)
  && [sg, src("lib/nox/help/qa.ts"), src("lib/nox/help/lite.ts")].every((s) => !/fetch\(|createClient|supabase|process\.env|window\.open/.test(s)) && (sg.match(/target=/g) ?? []).length === 0 && !/fetch\(|createClient|supabase|process\.env|window\.open/.test(inq));

// g(10)
check("g(10) ボタンとリンクの札の字は折り返さない・窓のボタンは中央の組（右へ寄せない）", /\.nox-help-search button \{[^}]*white-space: nowrap/.test(sg) && /\.nox-help-rd-btn \{[^}]*white-space: nowrap/.test(sg) && /\.nox-help-rd-fill \{[^}]*white-space: nowrap/.test(sg) && /\.nox-help-rd-tags button \{[^}]*white-space: nowrap/.test(sg)
  && /\.nox-help-rd-center \{[^}]*justify-content: center/.test(sg) && /\.nox-help-rd-foot \{[^}]*justify-content: center/.test(sg) && /\.nox-help-rd-tags \{[^}]*justify-content: center/.test(sg) && !/flex-end|margin-left: auto/.test(sg));
check("g(10b) 390 で窓は横いっぱいに近い（狭い幅の左右の余白 8px・窓の幅 100%）", /\.nox-help-rd \{ width: min\(640px, 100%\)/.test(sg) && /@media \(max-width: 760px\) \{[^@]*\.nox-help-rd-scrim \{ padding: 56px 8px 16px; \}/.test(sg));
check("g(10c) よく検索される 5 語は今のまま", HELP_POPULAR_WORDS.map((w) => w.label).join() === "初期設定,延長,シフト,領収書,源泉徴収");

// g(11)
const walkAll = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkAll(path.join(d, e.name)) : /\.(tsx?|jsx?)$/.test(e.name) ? [path.join(d, e.name)] : []));
const clientFiles = [...walkAll("app"), ...walkAll("components")].filter((f) => /^["']use client["']/.test(src(f).trimStart()));
const heavy = clientFiles.filter((f) => /from ["']@\/docs\/manual\/|from ["']@\/lib\/nox\/help\/load["']|from ["'][./]+docs\/manual\//.test(src(f)));
check("g(11) client の部品は docs/manual の束（index.json・screen_map.json・qa）と load.ts を import しない（店の殻・マイページ・初期設定・ヘルプのどの client の束にも入れない＝14:55 の決め 1）", clientFiles.length > 50 && heavy.length === 0, heavy);
const ent = src("components/nox/help/help-entry.tsx");
check("g(11b) 帯の［？］は窓を持たない（/help/screens も screen_map も読まない＝/help?from の a）・/help の頭の表は help-session.ts だけが読む（/help/screen-qa・静的・無い時は空）", !/^import[^\n]*screen_map/m.test(ent) && !/fetch\(/.test(ent)
  && ses.includes("fetch(HELP_SCREEN_QA_URL)") && ses.includes("if (j === null) screenQaOnce = null;") && src("app/help/screen-qa/route.ts").includes('export const dynamic = "force-static";') && !/createClient|supabase|process\.env/.test(src("app/help/screen-qa/route.ts")));

if (fails.length) { console.error(`✗ verify:nox-help-suggest 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-help-suggest OK (${pass} checks)`);
