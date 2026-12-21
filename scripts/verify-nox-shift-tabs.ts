/*
 * verify:nox-shift-tabs — 裁定274（R15）シフト画面 5→3 タブの写像 lib/nox/shift/tabs.ts の係留（純関数・DB 不触）。
 *   ★裁定406（2026-10-22・便 SH-UI-b）: 上段＝今日／シフト作成／確定シフト・「シフト作成」は手順 4 段（build→submit→queue→publish）・
 *   旧 calendar は ③ の中・URL（?tab=make&step=n&period=）の往復＝tabFromSearch／searchOfTab・shift-board は ShiftTab 型＋手順 ol。
 *   npm run verify:nox-shift-tabs（env 不要）。f0 59 段目。
 *
 *  (1) 3 タブの順と語（今日／作る／確定）・各タブの中の旧キー（作る＝作成|仮シフト・確定＝承認待ち|確定シフト・今日は 1 択）
 *  (2) 旧キー 5 本が 1 本も落ちない＝viewOfTab が全キーを 3 タブのどれかに写像し、VIEW_TABS の和集合＝旧 5 キー
 *  (3) tabOfView＝現在のキーがそのタブの中なら据え置き・外なら先頭（作る→作成／確定→承認待ち）・today は today
 *  (4) 往復＝viewOfTab(tabOfView(v, t)) === v・tabOfView(viewOfTab(t), t) === t（深リンクの state を壊さない）
 *  (5) shift-board の実装が旧キー 5 本を state 型に持ち、tabs.ts を通している（逐語 grep）
 *  逆テスト 1 本（手動・1 回）: viewOfTab の calendar を "confirm" にする→st(2-2)／(4-1) 赤・戻して緑。
 */
import fs from "node:fs";
import { LEGACY_SHIFT_TABS, SHIFT_VIEWS, VIEW_TABS, searchOfTab, stepOfTab, tabFromSearch, tabOfStep, tabOfView, viewOfTab, type ShiftTab, type ShiftView, shiftViewsOf } from "../lib/nox/shift/tabs";
import { nextPeriodDefaults, overlappingPeriods, periodsOverlap, spanDays, addDays, mdOf } from "../lib/nox/shift/period";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) {
  if (ok) pass++;
  else fails.push(`${label}${detail ? `: ${detail}` : ""}`);
}

// (1) ★裁定406
check("st(1-1) 4 タブの順と語＝今日／提出一覧／シフト作成／確定シフト（★シフトの便 3）・店が決める店は提出一覧を出さない", /* ★シフトの便 3（相談役 12/21 夜の 3）張り替え: 1 列の 4 タブ・手順の段は無い */ JSON.stringify(SHIFT_VIEWS) === JSON.stringify([["today", "今日"], ["submit", "提出一覧"], ["make", "シフト作成"], ["fixed", "確定シフト"]]) && JSON.stringify(shiftViewsOf(true).map(([v]) => v)) === JSON.stringify(["today", "make", "fixed"]), JSON.stringify(SHIFT_VIEWS));
// ★裁定589・590 Q8（12/8 R2-V の張り替え・1 対 1）: ① 期間を作る（build）と ④ 公開シフト（publish）を外した＝シフト作成は 2 段（① 提出一覧 ② シフト配置）・内部キーは 5（today／queue／calendar／roster／submit）・
//   URL の step は 2 段で数え直す（古い step=3・4 は ② に寄せる）・古い period は消す
check("st(1-2) シフト作成＝queue 1 つ・提出一覧＝submit 1 つ（手順の段は無い）・期間を作る（build）と公開シフト（publish）は無い", /* ★シフトの便 3（相談役 12/21 夜の 3）張り替え: 1 列の 4 タブ・手順の段は無い */ JSON.stringify(VIEW_TABS.make) === JSON.stringify([["queue", "シフト作成"]]) && JSON.stringify(VIEW_TABS.submit) === JSON.stringify([["submit", "提出一覧"]]), JSON.stringify(VIEW_TABS.make));
check("st(1-3) 確定シフト＝roster 1 択（手順を出さない）", JSON.stringify(VIEW_TABS.fixed) === JSON.stringify([["roster", "確定シフト"]]), JSON.stringify(VIEW_TABS.fixed));
check("st(1-4) 今日は 1 択（手順を出さない）", VIEW_TABS.today.length === 1 && VIEW_TABS.today[0][0] === "today");
// (2)
const all = (Object.values(VIEW_TABS).flat() as ReadonlyArray<readonly [ShiftTab, string]>).map(([k]) => k).sort();
check("st(2-1) VIEW_TABS の和集合＋旧 calendar＝5 キー（旧 today／queue／calendar／roster は 1 本も落ちない・build／publish は無い）", JSON.stringify([...all, "calendar"].sort()) === JSON.stringify([...LEGACY_SHIFT_TABS].sort()) && ["today", "queue", "calendar", "roster"].every((k) => (LEGACY_SHIFT_TABS as readonly string[]).includes(k)) && !(LEGACY_SHIFT_TABS as readonly string[]).includes("build") && !(LEGACY_SHIFT_TABS as readonly string[]).includes("publish") && LEGACY_SHIFT_TABS.length === 5, all.join(","));
check("st(2-2) viewOfTab: today→today・submit→submit・queue／calendar→make・roster→fixed", /* ★シフトの便 3（相談役 12/21 夜の 3）張り替え: 1 列の 4 タブ・手順の段は無い */ viewOfTab("today") === "today" && viewOfTab("submit") === "submit" && viewOfTab("calendar") === "make" && viewOfTab("queue") === "make" && viewOfTab("roster") === "fixed");
// (3)
check("st(3-1) tabOfView: 外から押すと先頭（make→queue・submit→submit・fixed→roster・today→today）", /* ★シフトの便 3（相談役 12/21 夜の 3）張り替え: 1 列の 4 タブ・手順の段は無い */ tabOfView("make") === "queue" && tabOfView("submit") === "submit" && tabOfView("fixed") === "roster" && tabOfView("today") === "today");
check("st(3-2) tabOfView: 中のキーは据え置き（make,queue→queue・fixed,roster→roster）・旧 calendar は ② queue", tabOfView("make", "queue") === "queue" && tabOfView("fixed", "roster") === "roster" && tabOfView("make", "calendar") === "queue");
check("st(3-3) tabOfView: 別タブのキーは無視して先頭（fixed,submit→roster・make,roster→queue・submit,queue→submit）", /* ★シフトの便 3（相談役 12/21 夜の 3）張り替え: 1 列の 4 タブ・手順の段は無い */ tabOfView("fixed", "submit") === "roster" && tabOfView("make", "roster") === "queue" && tabOfView("submit", "queue") === "submit");
// (4)
const views: ShiftView[] = ["today", "submit", "make", "fixed"]; // ★シフトの便 3: 4 タブ
check("st(4-1) 往復 viewOfTab(tabOfView(v,t))===v（全 v×t）", views.every((v) => LEGACY_SHIFT_TABS.every((t) => viewOfTab(tabOfView(v, t)) === v)));
check("st(4-2) 往復 tabOfView(viewOfTab(t),t)===t（旧キーの深リンクを壊さない・calendar だけ ③ queue に正規化）", LEGACY_SHIFT_TABS.every((t) => tabOfView(viewOfTab(t), t) === (t === "calendar" ? "queue" : t)));
// (4b) ★裁定406: 手順番号と URL
check("st(4-3) stepOfTab: submit 1／queue 2／calendar 2・today／roster は null", stepOfTab("submit") === 1 && stepOfTab("queue") === 2 && stepOfTab("calendar") === 2 && stepOfTab("today") === null && stepOfTab("roster") === null);
check("st(4-4) tabOfStep: 古いリンクの 1＝提出一覧・ほか（2・3・4・9・0・不正・null）はシフト作成", /* ★シフトの便 3（相談役 12/21 夜の 3）張り替え: 1 列の 4 タブ・手順の段は無い */ tabOfStep(1) === "submit" && tabOfStep("2") === "queue" && tabOfStep(3) === "queue" && tabOfStep(4) === "queue" && tabOfStep(9) === "queue" && tabOfStep(0) === "queue" && tabOfStep("x") === "queue" && tabOfStep(null) === "queue");
check("st(4-5) tabFromSearch: ?tab=make&step=2→queue・?tab=make&step=1→submit・?tab=make（step なし）→queue・?tab=make&at=wait→submit・?tab=submit→submit・?tab=fixed→roster・なし／不明→today", /* ★シフトの便 3（相談役 12/21 夜の 3）張り替え: 1 列の 4 タブ・手順の段は無い */ tabFromSearch("?tab=make&step=2") === "queue" && tabFromSearch("?tab=make&step=3") === "queue" && tabFromSearch("?tab=make&step=1") === "submit" && tabFromSearch("tab=fixed") === "roster" && tabFromSearch("?tab=make") === "queue" && tabFromSearch("?tab=make&at=wait") === "submit" && tabFromSearch("?tab=submit") === "submit" && tabFromSearch("") === "today" && tabFromSearch("?tab=zzz") === "today");
check("st(4-6) searchOfTab: 他のクエリ保持・step は書かない（どのタブも消す）・古い period は消す", /* ★シフトの便 3（相談役 12/21 夜の 3）張り替え: 1 列の 4 タブ・手順の段は無い */ searchOfTab("?ym=2026-10", "queue") === "?ym=2026-10&tab=make" && searchOfTab("?step=2&period=p1", "roster") === "?tab=fixed" && searchOfTab("?ym=2026-10&period=p1", "submit") === "?ym=2026-10&tab=submit" && searchOfTab("", "today") === "?tab=today");
check("st(4-7) URL 往復 tabFromSearch(searchOfTab(\"\", t))＝t（calendar→queue）", LEGACY_SHIFT_TABS.every((t) => tabFromSearch(searchOfTab("", t)) === (t === "calendar" ? "queue" : t)));
// (5)
const src = fs.readFileSync("app/(manage)/shift/shift-board.tsx", "utf8");
check("st(5-1) shift-board: state 型は ShiftTab（★裁定589: 5 キー）・URL から初期化（tabFromSearch）・URL に写す（searchOfTab＋replaceState・URL 由来のキーが state に乗るまで書かない）", src.includes('useState<ShiftTab>("today")') && src.includes("const t0 = mk ? \"queue\" : tabFromSearch(window.location.search); urlTabPending.current = t0; setTab(t0);") /* ★シフトの組み方の便（12/17）: step=mark は ② の中の○×の反映 */ && src.includes("if (urlTabPending.current && tab !== urlTabPending.current) return;") && src.includes("let next = searchOfTab(window.location.search, tab);") /* ★裁定589（12/8 R2-V）: 期間（focusPeriodId）を渡さない */ && src.includes("window.history.replaceState("));
check("st(5-2) shift-board: タブは tabs.ts（shiftViewsOf／viewOfTab／tabOfView）を通す・手順の ol は無い", /* ★シフトの便 3（相談役 12/21 夜の 3）張り替え: 1 列の 4 タブ・手順の段は無い */ src.includes('from "@/lib/nox/shift/tabs"') && src.includes("shiftViewsOf(storeDecides).map(") && src.includes("viewOfTab(tab)") && src.includes("tabOfView(") && !src.includes('<ol className="nox-steps"'));
check("st(5-3) shift-board: 旧 5 タブの nav・旧 seg（VIEW_TABS[viewOfTab(tab)].length > 1）は残っていない", !src.includes('[["today", "今日"], ["queue", "承認待ち"], ["build", "シフト作成"]') && !src.includes("VIEW_TABS[viewOfTab(tab)].length > 1"));
check("st(5-4) shift-board: 旧 calendar パネルは ② queue でも描く（④ publish は無い）・① 提出一覧／② 配置の頭がある・④ 公開シフト／確定シフトの期間切替パネルは無い", src.includes('(tab === "calendar" || tab === "queue") && (!isManagerUp || fixOpen) && (') /* ★シフトの組み方の便（12/17）: ○×の反映の段の間は出さない */ && !src.includes('tab === "publish"') && src.includes('data-shift-submit="1"') && !src.includes('data-shift-publish="1"') && !src.includes('data-shift-fixed-periods="1"') && src.includes('data-shift-place-head="1"'));
check("st(5-5) shift-board: ① の公開ボタン・「作成して募集を始める」・④ の公開（publishPeriod）・締め切って配置へ（setPeriodStatus closed）は無い＝期間と公開の段が無い", !src.includes('onClick={() => cur && void setPeriodStatus(cur, "published")}>スタッフに公開する') && !src.includes('"作成して募集を始める"') && !src.includes("async function publishPeriod(") && !src.includes("openPeriodInStep(") && !src.includes("async function setPeriodStatus("));
check("st(5-6) shift-board: 提出一覧は shift_wishes の kind／created_at を読む（2 経路とも）", (src.match(/\.select\("id, cast_id, date, start_hm, end_hm, status, kind, created_at"\)/g) ?? []).length === 2);

// (6) ★便 T（2026-09-18）: 計画期間の既定日付と重なり判定（lib/nox/shift/period.ts・純関数）。逆テスト＝periodsOverlap の `<=` を `<` にする→pe(6-2) 赤。
const EX = [{ start_date: "2026-09-15", end_date: "2026-09-30" }];
check("pe(6-1) 既定＝既存の最終日の翌日から同じ長さ（16 日）・締切は開始の前日", JSON.stringify(nextPeriodDefaults(EX, "2026-09-18")) === JSON.stringify({ start: "2026-10-01", end: "2026-10-16", deadline: "2026-09-30" }), JSON.stringify(nextPeriodDefaults(EX, "2026-09-18")));
check("pe(6-2) 重なり＝閉区間（末日と初日が同じ日でも重なる・DB の daterange '[]' && と同型）", periodsOverlap(EX[0], { start_date: "2026-09-30", end_date: "2026-10-05" }) && periodsOverlap(EX[0], { start_date: "2026-09-20", end_date: "2026-09-30" }) && !periodsOverlap(EX[0], { start_date: "2026-10-01", end_date: "2026-10-16" }));
check("pe(6-3) 既存なし＝今日の翌日から半月（15 日）・締切は開始の前日", JSON.stringify(nextPeriodDefaults([], "2026-09-18")) === JSON.stringify({ start: "2026-09-19", end: "2026-10-03", deadline: "2026-09-18" }));
check("pe(6-4) overlappingPeriods＝重なる既存だけ・未入力は 0 件・複数既存は最終日が最大のものを基準", overlappingPeriods(EX, "2026-09-20", "2026-09-30").length === 1 && overlappingPeriods(EX, "", "2026-09-30").length === 0 && nextPeriodDefaults([{ start_date: "2026-10-01", end_date: "2026-10-10" }, ...EX], "2026-09-18").start === "2026-10-11");
check("pe(6-5) 月またぎ・閏日: addDays／spanDays／mdOf", addDays("2026-12-31", 1) === "2027-01-01" && addDays("2028-02-28", 1) === "2028-02-29" && spanDays({ start_date: "2026-09-15", end_date: "2026-09-30" }) === 16 && mdOf("2026-09-05") === "9/5");
check("pe(6-6) 不正区間（start>end）は重ならない扱い（DB は 'bad range' で先に落ちる）", !periodsOverlap({ start_date: "2026-09-30", end_date: "2026-09-15" }, EX[0]));

if (fails.length) {
  console.error(`FAIL ${fails.length} 件 / pass ${pass}`);
  for (const f of fails) console.error(" - " + f);
  process.exit(1);
}
console.log(`verify:nox-shift-tabs ALL PASS (${pass} assertions)`);
console.log("シフト 3 タブ(裁定274→406): 順と語 / 7 キーの写像（旧 5 欠落 0）/ tabOfView の据え置き・先頭 / 往復恒等 / 手順と URL / shift-board の結線（逐語）");
