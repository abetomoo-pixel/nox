/*
 * verify:nox-shift-nav — 裁定306（2026-09-25・スマホ実機の崩れ一式）の L1／L2 の係留（DB 不触・env 不要）。
 *   npm run verify:nox-shift-nav。f0 76 段目。
 *
 *  (1) 純関数 lib/nox/ui/month-nav.ts: ymLabelOf「YYYY年M月」／ymShift（年跨ぎ）／ymFromSearch（形が正しいときだけ）／ymSearchOf（他クエリ保持）／
 *      recruitNoteOf（募集中の期間の月≠表示月→「募集期間: M月」・同じ月は null・複数月は「・」）／outOfPeriodNoteOf（/mine: 活性 0 日→注記・null＝RPC 未適用は注記なし）／
 *      staffCellCompactOf（「早 0/0」の 1 行ずつ・最大 2・残りは +n）
 *  (2) 配線（逐語 grep）: 確定タブ・「配置を組む」・/mine が同じ部品 MonthNav を import（306-6）・sticky（306-1）・?ym＝useYmQuery（3 画面）・募集期間注記＝recruitNoteOf（306-2）・
 *      「＋ キャスト別にまとめて追加」は表示月に追従（306-2）・旧 shiftMonth なし・/mine は outOfPeriodNoteOf と ?ym 優先（306-4）
 *  (3) 崩れ（逐語 grep＋CSS）: 306-3／306-8 .nox-plantools（≤899 は column・seg は width 100%）・306-5 未確定＝.nox-cald--unpub（≤899 は border-top 3px・バッジは非表示）＋凡例「帯＝未確定」・
 *      絶対配置のバッジ 0・306-7 期間カード .nox-periodcard（pc-acts の button は writing-mode horizontal・nowrap）・フォーム .nox-periodform（pf-row 2＋pf-acts）・状態は SegSelect（PERIOD_ST_OPTIONS・Picker 0）・
 *      「作成」は pf-acts の最後（★裁定406: 文言「作成して募集を始める」・中央 .nox-cta）・306-10 staff-shift-manage は staffCellCompactOf（.nox-sscell-narrow は ≤899 のみ・nowrap）
 *  逆テスト（手動・各 1 回）: ymLabelOf の「年」を外す→sn(1-1) 赤／shift-board の nox-plantools を外す→sn(3-1) 赤／308: MonthNav を planbar 上へ戻す→sn(2-6) 赤・戻して緑。
 */
import fs from "node:fs";
import { outOfPeriodNoteOf, recruitNoteOf, staffCellCompactOf, ymFromSearch, ymLabelOf, ymSearchOf, ymShift } from "../lib/nox/ui/month-nav";

/** ★上の段の便（相談役 12/23）: shift-board の MonthNav は 希望の一覧と「配置を組む」の 2 つ（シフト作成の月の行は cal-nav） */
const NMN = 2;
let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); }

// (1)
check("sn(1-1) ymLabelOf: 2026-09→2026年9月・2026-12→2026年12月・形が違えばそのまま", ymLabelOf("2026-09") === "2026年9月" && ymLabelOf("2026-12") === "2026年12月" && ymLabelOf("2026/09") === "2026/09");
check("sn(1-2) ymShift: ±1・年跨ぎ（2026-12+1＝2027-01・2026-01−1＝2025-12）・+13", ymShift("2026-12", 1) === "2027-01" && ymShift("2026-01", -1) === "2025-12" && ymShift("2026-09", 13) === "2027-10");
check("sn(1-3) ymFromSearch: ?ym=2026-10→採用・形が違う（2026-13／2026-9／abc）や無しは null・他のクエリと同居可", ymFromSearch("?ym=2026-10") === "2026-10" && ymFromSearch("?a=1&ym=2026-10") === "2026-10" && ymFromSearch("?ym=2026-13") === null && ymFromSearch("?ym=2026-9") === null && ymFromSearch("?ym=abc") === null && ymFromSearch("") === null);
check("sn(1-4) ymSearchOf: 他のクエリを保持して ym を差し替え・空なら ?ym だけ", ymSearchOf("?a=1&ym=2026-09", "2026-10") === "?a=1&ym=2026-10" && ymSearchOf("", "2026-10") === "?ym=2026-10");
const P = [{ start_date: "2026-10-01", end_date: "2026-10-15", status: "open" }, { start_date: "2026-09-16", end_date: "2026-09-30", status: "published" }];
check("sn(1-5) recruitNoteOf: open の期間の月≠表示月→「募集期間: 10月」・同じ月は null・open なし（published だけ）は null・月跨ぎは「10月・11月」",
  recruitNoteOf(P, "2026-09") === "募集期間: 10月" && recruitNoteOf(P, "2026-10") === null && recruitNoteOf([P[1]], "2026-09") === null
  && recruitNoteOf([{ start_date: "2026-10-20", end_date: "2026-11-05", status: "open" }], "2026-09") === "募集期間: 10月・11月");
check("sn(1-6) outOfPeriodNoteOf: 活性日あり→null・periods null（RPC 未適用）→null・募集なし→「募集中の期間がありません…」・期間外→「この月は提出できる期間の外です（募集期間: 10月）」",
  outOfPeriodNoteOf(3, [P[0]], "2026-09") === null && outOfPeriodNoteOf(0, null, "2026-09") === null && outOfPeriodNoteOf(0, [], "2026-09")?.includes("募集中の期間がありません") === true
  && outOfPeriodNoteOf(0, [P[0]], "2026-09") === "この月は提出できる期間の外です（募集期間: 10月）");
const cc = staffCellCompactOf([{ name: "早番", n: 1, m: 2 }, { name: "遅番", n: 0, m: 0 }, { name: "中番", n: 2, m: 2 }]);
check("sn(1-7) staffCellCompactOf: 「早 1/2」「遅 0/0」の 2 行＋more 1・2 枠以下は more 0", JSON.stringify(cc.lines) === JSON.stringify(["早 1/2", "遅 0/0"]) && cc.more === 1 && staffCellCompactOf([{ name: "早番", n: 0, m: 0 }]).more === 0);

// (2) 配線
const sb = fs.readFileSync("app/(manage)/shift/shift-board.tsx", "utf8");
const wf = fs.readFileSync("app/mine/wishes/wish-form.tsx", "utf8");
const mn = fs.readFileSync("components/nox/month-nav.tsx", "utf8");
const ssm = fs.readFileSync("app/(manage)/shift/staff-shift-manage.tsx", "utf8");
const css = fs.readFileSync("app/globals.css", "utf8");
// ★裁定589（12/8 R2-V の張り替え）: ① 提出一覧も表示の月（MonthNav）で見る＝shift-board の MonthNav は 2→3（提出一覧・配置・確定）
check("sn(2-1) 306-6: 確定タブ（roster）・配置・① 提出一覧・/mine が同じ部品 MonthNav を import（shift-board 3 箇所・wish-form 1 箇所）・部品は ‹ › 今月・aria-label",
  sb.includes('from "@/components/nox/month-nav"') && wf.includes('from "@/components/nox/month-nav"') && (sb.match(/<MonthNav /g) || []).length === NMN /* ★便 4 の 3-4: 確定シフトは自分の送り（rosterNavJsx・月は ymShift で同じ動き）＝6 → 4 */ && sb.includes("setMonth(ymShift(month, -1))") && sb.includes("setMonth(ymShift(month, 1))") && sb.includes("{rosterNavJsx}") /* ★シフトの便 3（12/21 夜）: 提出一覧・シフト作成の月カレンダー・確定シフトの人ごとに月の送り＝4 → 6 */ /* ★便 SH-UI-c2 C2-18 ⑤: ① のカレンダーは ③ へ＝2 箇所 → ★裁定589: 提出一覧の月で 3 箇所 → ★便 C の r（12/19 17:45）: シフト作成の切り替え（カレンダーから入れる・人から組む）で 5 箇所 */ && (wf.match(/<MonthNav /g) || []).length === 1
  && mn.includes('aria-label="前の月"') && mn.includes('aria-label="次の月"') && mn.includes(">今月</button>") && mn.includes("ymLabelOf(ym)"));
check("sn(2-2) 306-1: 見出しは sticky（3 画面とも sticky・CSS .nox-monthnav--sticky は position: sticky）", (sb.match(/<MonthNav [^>]*sticky/g) || []).length === 1 /* ★便 4 の 3-4: 確定シフトは見本 v10 の送りの行（貼りつけない）＝3 → 1 */ /* ★シフトの便 3: 確定シフトの人ごとも sticky＝2 → 3 */ && mn.includes("nox-monthnav--sticky") && /\.nox-monthnav--sticky \{ position: sticky;/.test(css));
// ★0277（R2b・12/8 R2-V の張り替え）: /mine は期間を読まない＝最初の月は今日の月で ?ym があれば useYmQuery がそれにする（initialMonthOf(ps, today) は無い）
check("sn(2-3) 306-1／306-2: 月 state は ?ym と同期（useYmQuery を shift-board と wish-form が呼ぶ・replaceState・/mine の最初の月は今日の月で ?ym を優先＝useYmQuery が読む）・旧 shiftMonth なし",
  sb.includes("useYmQuery(month, setMonth)") && wf.includes("useYmQuery(month, setMonth)") && mn.includes("window.history.replaceState(") && mn.includes("const q = ymFromSearch(window.location.search);") && wf.includes("const [month, setMonth] = useState(today.slice(0, 7));") && !wf.includes("initialMonthOf(") && !sb.includes("shiftMonth("));
// ★裁定589（12/8 R2-V の張り替え）: 「配置を組む」の募集期間の注記（recruitNoteOf）は外した＝期間が無い。表示月への追従は今のまま
check("sn(2-4) 306-2: 「配置を組む」に募集期間の注記は無い（recruitNoteOf を渡さない）・「＋ キャスト別にまとめて追加」は表示月に追従（setAddDate(…`${month}-01`)）",
  !sb.includes("note={recruitNoteOf(") && sb.includes("setAddDate(month === bizToday.slice(0, 7) ? bizToday : `${month}-01`)"));
// ★0277（R2b・12/8 R2-V の張り替え）: /mine の注記＝期間の外（outOfPeriodNoteOf）→ 出せる範囲（今日〜来月の末日）の外（outOfRangeNoteOf）
check("sn(2-5) 306-4: /mine は outOfRangeNoteOf(active.size, month, today, lastDay) を注記に・案内文は right", wf.includes("note={outOfRangeNoteOf(active.size, month, today, lastDay)}") && !wf.includes("outOfPeriodNoteOf(") && wf.includes("right={<span"));

// (3) 崩れ
check("sn(3-1) 306-3／306-8: 配置ツールは .nox-plantools（build と roster の 2 箇所）・CSS ≤899 は seg が全幅 1 行・ボタンは次の行に横並び（★便 M2 M-15: CSV／印刷は横並び各 50%）",
  (sb.match(/className="nox-plantools"|className="nox-noprint nox-plantools"/g) || []).length === 1 /* ★便 4 の 3-1: 確定シフトは .nox-rst-bar へ */ && sb.includes('className="nox-noprint nox-rst-bar"') && css.includes(".nox-rst-out > * { flex: 1; }") && css.includes(".nox-plantools { margin-left: 0; width: 100%; flex-wrap: wrap; align-items: stretch; }") && css.includes(".nox-plantools .nox-seg { flex: 1 1 100%; display: flex; }") && css.includes(".nox-plantools > button { flex: 1 1 0; min-width: 0; }"));
// ★裁定589-g（12/8 R2-V の張り替え・1 対 1）: 確定シフトのセルの「本人に未公開」（.nox-cald--unpub・印・凡例の下端の赤い帯）は外した＝確定はいつの分でも本人に見える。絶対配置のバッジ 0 は今のまま
check("sn(3-2) 306-5→束 H→★裁定589: 本人に未公開の印（.nox-cald--unpub・data-cell-unpub・「下端の赤い帯＝本人に未公開」）は無い・CSS にも無い・絶対配置のバッジ 0",
  !sb.includes("nox-cald--unpub") && !sb.includes("data-cell-unpub=") && !sb.includes("下端の赤い帯＝本人に未公開") && !sb.includes('position: "absolute", top: 3, right: 5')
  && !css.includes(".nox-cald.nox-cald--unpub {") && !css.includes(".nox-cald .nox-cald-unpub {") && !css.includes(".nox-unpub-legend {"));
// ★裁定589・590 Q8（12/8 R2-V の張り替え）: ① の期間カード（.nox-periodcard・編集／削除）は外した＝期間が無い。縦書き 0 は今のまま
check("sn(3-3) 306-7→★裁定589: 期間カード .nox-periodcard（pc-sub・pc-acts）は無い・縦書き 0",
  !sb.includes('className="nox-periodcard"') && !sb.includes('className="pc-sub"') && !sb.includes('className="pc-acts"') && !/writing-mode:\s*vertical/.test(sb) && !/writing-mode: vertical/.test(css));
// ★裁定589・590 Q8（12/8 R2-V の張り替え）: ① の期間の新規フォーム（.nox-periodform・pf-row 3 行・状態の SegSelect・作成して募集を始める）は外した。shift-board に <Picker 0 は今のまま
check("sn(3-4) 306-7→★裁定589: 期間の新規フォーム .nox-periodform（pf-row・必要人数 7 欄 data-period-needs・状態の SegSelect・「作成して募集を始める」）は無い・shift-board に <Picker 0",
  !sb.includes('className="nox-periodform"') && (sb.match(/className="pf-row"/g) || []).length === 0 && !sb.includes('data-period-needs="1"') && !sb.includes('className="pf-acts nox-cta"') && !sb.includes("<SegSelect value={pStatus}") && !sb.includes("const PERIOD_ST_FORM_OPTIONS") && !sb.includes('data-period-status-fixed="published"') && !sb.includes("<Picker")
  && !sb.includes('"作成して募集を始める"'));
// ★裁定589（12/8 R2-V の張り替え）: 配置の MonthNav の注記（recruitNoteOf）は外した・shift-board の MonthNav は 3（① 提出一覧の月を足した）
check("sn(2-6) ★308-2: 「配置を組む」の MonthNav（h2・sticky・注記なし）は曜日行（.nox-calgrid）の直前の兄弟＝planView 分岐の直前（タブ切替・幅で消えない）・planbar 上には無い", /<MonthNav (disabled=\{loadBusy\} )?ym=\{month\} today=\{bizToday\} heading="h2" sticky onChange=\{setMonth\}[^\n]*\/>/.test(sb) /* ★シフトの便 3 の 5 の d: 読み込み中は押せない */ && !/note=\{recruitNoteOf\(/.test(sb) && /const placeCalJsx = \(<>\s*<CalLegend [^\n]*\/>\s*<div className="nox-calgrid">/.test(sb) && sb.includes('{planView === "cal" ? placeCalJsx : staffMatrixJsx}') /* ★便 C の r: 月カレンダーは placeCalJsx（中身はそのまま） */ /* ★便 SH-UI-c2 C2-18 ⑤／C2-19: 曜日行の直前は凡例（planView 分岐の中） */ && !/suffix=" キャストシフト計画"/.test(sb) && (sb.match(/<MonthNav /g) || []).length === NMN /* ★便 4 */ /* ★シフトの便 3（12/21 夜）: 提出一覧・シフト作成の月カレンダー・確定シフトの人ごとに月の送り＝4 → 6 */);
check("sn(3-6) ★308-1: 期間フォームの「作成」は ≤899px で幅いっぱいの 1 行（.pf-acts は column・button width 100%）", /@media \(max-width: 899px\) \{ \.nox-periodform \.pf-acts \{ flex-direction: column; \} \.nox-periodform \.pf-acts > button \{ width: 100%; \} \}/.test(css));
check("sn(3-5) 306-10: staff-shift-manage は staffCellCompactOf（.nox-sscell-narrow＝≤899 のみ・nowrap・wide は ≤899 で非表示）",
  ssm.includes("staffCellCompactOf(rows)") && ssm.includes('className="nox-sscell-narrow num"') && ssm.includes('className="nox-sscell-wide"') && css.includes(".nox-sscell-narrow { display: none; }") && css.includes(".nox-sscell-wide { display: none !important; }") && css.includes(".nox-sscell-narrow { display: block; white-space: nowrap;"));

if (fails.length) {
  console.error(`FAIL ${fails.length} 件 / pass ${pass}`);
  for (const f of fails) console.error(" - " + f);
  process.exit(1);
}
console.log(`verify:nox-shift-nav OK (${pass} checks)`);
console.log("裁定306 L1／L2: 年月見出し MonthNav の共用（3 画面）・?ym 同期・募集期間／期間外の注記・配置ツール 1 行×2・未確定の帯＋凡例・期間カード縦 2 段＋横書きボタン・状態 SegSelect・スタッフ月セル圧縮");
