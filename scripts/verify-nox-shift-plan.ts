/*
 * verify:nox-shift-plan — ★まとめて入れて外す（相談役 12/17 18:11 の 3・紙 A＝S2/当てる形_まとめて入れて外す_1217.md と足し 1〜5）。DB 不触・env 不要。
 *  (1) 純関数（lib/nox/shift/plan.ts）: マスの状態（下書き／確定／× シフトなし／相談／本人の確認待ち／空）・上の段の本人の希望・人数と「あと N 人／充足」・
 *      確定に入れる行（下書きと ask_in・相談と確認待ちは入れない）・見送りにする希望・入口の 2 つの対象と入れる日（入れない日 5 つ）と時刻の順・週。
 *  (2) 画面の形（plan-board.tsx・plan-data.ts・shift-board.tsx）: 2 つの帯・押した時に保存・使う RPC・下の帯の字・［直す］・390 のカード・印刷の入口。
 *  使い方: npm run verify:nox-shift-plan
 */
import fs from "node:fs";
import path from "node:path";
import { attendNormOf, boardCellOf, needsUniformOf, PLAN_LEGEND, ROSTER_LEGEND, rosterDaysOf, rosterStepOf, rosterSumOf } from "../lib/nox/shift/board-cell"; // ★便 4: シフト作成と確定シフトの同じマス
import { planBandOf, PLAN_BANDS, planWeekRangeShortDowTextOf } from "../lib/nox/shift/plan-v6";
import { planFromTodayOf } from "../lib/nox/shift/plan-day";
const J10 = (x: unknown): string => JSON.stringify(x);
import * as v6x from "../lib/nox/shift/plan-v6"; // ★0358 の字
import { rpcErrJa } from "../lib/nox/ui/rpc-err"; // ★0358 の字 // ★便 3 の残り: 時間帯別
import {
  PLACE_WORD, placeEditableOf, placePressableOf, placeFixedEditableOf, planEditStatusOf, fixedRemoveBlockOf, FIXED_NO_REMOVE_ATT, FIXED_NO_REMOVE_PUNCH, planAddSpanOf, planCellOf, planConfirmButtonOf, planConfirmIdsOf, planDayCountOf, planDraftCountTextOf, planEntryCastIdsOf,
  planEntryItemsOf, planHaveTextOf, planRejectWishIdsOf, planShortOf, planStepNowOf, planWeekLabelOf, planWeekOf, planWeekShiftOf, wishTextOf, PLAN_CONFIRM_NOTE,
  type PlanEntryCtx, type PlanMarkRow, type PlanShiftRow, type PlanWishRow,
} from "../lib/nox/shift/plan";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: unknown) { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); }
const src = (p: string) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

// ── (1) 純関数 ──
const days = planWeekOf("2026-12-17"); // 木 → 12/14（月）〜12/20（日）
check("sp(1-1) 週＝月〜日の 7 日・送りは 7 日ずつ・字", days[0] === "2026-12-14" && days[6] === "2026-12-20" && planWeekShiftOf("2026-12-14", 1) === "2026-12-21" && planWeekShiftOf("2026-12-14", -1) === "2026-12-07"
  && planWeekLabelOf(days) === "12/14（月） 〜 12/20（日）", days);
const S: PlanShiftRow[] = [
  { id: "s1", cast_id: "a", date: "2026-12-14", start_hm: "20:00:00", end_hm: "25:00:00", status: "planned" },
  { id: "s2", cast_id: "a", date: "2026-12-15", start_hm: "20:00", end_hm: "25:00", status: "confirmed" },
  { id: "s3", cast_id: "a", date: "2026-12-16", start_hm: "21:00", end_hm: "25:00", status: "planned" },
  { id: "s4", cast_id: "b", date: "2026-12-14", start_hm: "19:00", end_hm: "24:00", status: "proposed" },
  { id: "s5", cast_id: "b", date: "2026-12-16", start_hm: "19:00", end_hm: "24:00", status: "planned" },
];
const W: PlanWishRow[] = [
  { id: "w1", cast_id: "a", date: "2026-12-14", start_hm: "20:00", end_hm: "26:00", status: "pending", kind: "work" },
  { id: "w2", cast_id: "b", date: "2026-12-15", start_hm: null, end_hm: null, status: "pending", kind: "off" },
  { id: "w3", cast_id: "b", date: "2026-12-17", start_hm: "21:00", end_hm: "25:00", status: "pending", kind: "work" },
  { id: "w4", cast_id: "a", date: "2026-12-18", start_hm: "20:00", end_hm: "25:00", status: "rejected", kind: "work" },
];
const M: PlanMarkRow[] = [
  { cast_id: "a", date: "2026-12-16", mark: "ask", origin: "pattern", start_hm: "21:00", end_hm: "25:00" },
  { cast_id: "b", date: "2026-12-17", mark: "excluded", origin: "wish_based", start_hm: "21:00", end_hm: "25:00" },
  { cast_id: "b", date: "2026-12-16", mark: "ask_in", origin: "pattern", start_hm: "19:00", end_hm: "24:00" },
];
const cells = ["a", "b", "c"].flatMap((c) => days.map((d) => planCellOf(c, d, S, W, M)));
const at = (c: string, d: string) => cells.find((x) => x.castId === c && x.date === d)!;
check("sp(1-2) マスの状態＝下書き／確定／相談（印 ask）／本人の確認待ち／× シフトなし（行が無く印 excluded）／空・ask_in は下書き", at("a", "2026-12-14").state === "draft" && at("a", "2026-12-15").state === "fixed"
  && at("a", "2026-12-16").state === "ask" && at("b", "2026-12-14").state === "proposed" && at("b", "2026-12-17").state === "excluded" && at("b", "2026-12-16").state === "draft" && at("c", "2026-12-14").state === "empty",
  cells.map((x) => x.state));
check("sp(1-3) 時刻は 5 字・× シフトなしは外した時の時刻を残す", at("a", "2026-12-14").start === "20:00" && at("a", "2026-12-14").end === "25:00" && at("b", "2026-12-17").start === "21:00" && at("b", "2026-12-17").shiftId === null);
check("sp(1-4) 上の段＝本人の希望（出勤は時刻・休み・見送り済みは出さない）", wishTextOf(at("a", "2026-12-14").wish) === "本人希望 20:00〜26:00" && wishTextOf(at("b", "2026-12-15").wish) === "本人希望 休み"
  && at("a", "2026-12-18").wish === null);
check("sp(1-5) 言葉は略さない（足し3 の 3 節の表）", PLACE_WORD.draft === "出勤（下書き）" && PLACE_WORD.fixed === "出勤（確定）" && PLACE_WORD.excluded === "× シフトなし" && PLACE_WORD.ask === "相談"
  && PLACE_WORD.proposed === "確認待ち" /* ★B-4: 前は「本人の確認待ち」 */ && PLACE_WORD.empty === "＋");
check("sp(1-6) 押せるのは確定のほか・［直す］は下書き・相談・確認待ちだけ", !placePressableOf("fixed") && placePressableOf("draft") && placePressableOf("excluded") && placePressableOf("empty")
  && placeEditableOf("draft") && placeEditableOf("ask") && placeEditableOf("proposed") && !placeEditableOf("fixed") && !placeEditableOf("excluded") && !placeEditableOf("empty"));
const needs = [{ dow: 1, required: 3 }, { dow: 1, required: 2 }, { dow: 2, required: 1 }];
const k14 = planDayCountOf(cells, "2026-12-14", needs, new Set([0]), []);
const k15 = planDayCountOf(cells, "2026-12-15", needs, new Set([0]), []);
const k20 = planDayCountOf(cells, "2026-12-20", needs, new Set([0]), []);
check("sp(1-7) 人数＝下書き・相談・確認待ち・確定（外した人は数えない）・必要はその曜日の最大・定休は必要なし", k14.have === 2 && k14.need === 3 && k15.have === 1 && k15.need === 1 && k20.closed && k20.need === null, { k14, k15, k20 });
check("sp(1-8) 「あと N 人」と「充足」・字", planShortOf(2, 3).text === "あと 1 人" && planShortOf(2, 3).tone === "bad" && planShortOf(3, 3).text === "充足" && planShortOf(3, null).tone === "none"
  && planHaveTextOf(2, 3, false) === "2／3 人" && planHaveTextOf(2, null, false) === "2 人" && planHaveTextOf(0, null, true) === "定休");
check("sp(1-9) 確定に入れる行＝下書き（印なしと ask_in）だけ・相談・確認待ち・確定は入れない", JSON.stringify(planConfirmIdsOf(cells).sort()) === JSON.stringify(["s1", "s5"]), planConfirmIdsOf(cells));
check("sp(1-10) 見送りにする希望＝外した日のまだ決めていない出勤の希望", JSON.stringify(planRejectWishIdsOf(cells, W)) === JSON.stringify(["w3"]));
check("sp(1-11) 下の帯の字", planDraftCountTextOf(2) === "下書き：出勤 2 件" && planConfirmButtonOf(2) === "出勤 2 件を確定" && PLAN_CONFIRM_NOTE === "確定すると本人に通知されます");
check("sp(1-12) 手順の今＝下書きが無い週は 2・あれば 3", planStepNowOf(cells) === 3 && planStepNowOf(cells.filter((c) => c.state === "fixed" || c.state === "empty")) === 2);

// 入口の 2 つ
const ctx: PlanEntryCtx = {
  days, shifts: [{ id: "x1", cast_id: "p", date: "2026-12-16", start_hm: "20:00", end_hm: "25:00", status: "confirmed" }],
  wishes: [
    { id: "o1", cast_id: "p", date: "2026-12-15", start_hm: null, end_hm: null, status: "pending", kind: "off" },
    { id: "o2", cast_id: "p", date: "2026-12-17", start_hm: "21:30", end_hm: "26:00", status: "pending", kind: "work" },
    { id: "o3", cast_id: "q", date: "2026-12-18", start_hm: "22:00", end_hm: "26:00", status: "pending", kind: "work" },
  ],
  marks: [{ cast_id: "p", date: "2026-12-19", mark: "excluded", origin: "off_based", start_hm: "20:00", end_hm: "25:00" }],
  availByCast: { p: { 1: "ng" }, r: { 2: "ask", 3: "ng" } },
  availTimeByCast: { r: { 4: { from: 1200, to: 1500 } } },
  rankTimeByCast: { r: { from: 1260, to: 1560 } },
  unavailByCast: { r: new Set(["2026-12-19"]) },
  closedDows: new Set([0]), specials: [],
  hoursOf: (d) => (d === "2026-12-20" ? null : ["19:00", "25:00"]),
  fallback: ["20:00", "26:00"],
};
check("sp(2-1) 入口の対象＝休み希望以外は休み希望の人と基本の働き方の人・希望した日は出勤の希望の人", JSON.stringify(planEntryCastIdsOf("all_but_off", ["p", "q", "r", "s"], ctx)) === JSON.stringify(["p", "r"])
  && JSON.stringify(planEntryCastIdsOf("wish_days", ["p", "q", "r", "s"], ctx)) === JSON.stringify(["p", "q"]));
const ip = planEntryItemsOf("all_but_off", "p", ctx);
check("sp(2-2) 入れない日＝不可の曜日（月）・休み希望（火）・もう行がある日（水）・外した日（土）・定休（日）", JSON.stringify(ip.map((x) => x.date)) === JSON.stringify(["2026-12-17", "2026-12-18"]), ip);
check("sp(2-3) 時刻の順＝その日の出勤の希望が先・無ければ営業時間・元は off_based", ip[0].start_hm === "21:30" && ip[0].end_hm === "26:00" && ip[1].start_hm === "19:00" && ip[1].end_hm === "25:00" && ip.every((x) => x.origin === "off_based" && !x.ask));
const ir = planEntryItemsOf("all_but_off", "r", ctx);
check("sp(2-4) 基本の働き方の人＝相談の曜日は相談の印つき・不可の曜日と出勤不可の日は入れない・時刻は基本の働き方 → ランク", JSON.stringify(ir.map((x) => x.date)) === JSON.stringify(["2026-12-14", "2026-12-15", "2026-12-17", "2026-12-18"])
  && ir.find((x) => x.date === "2026-12-15")!.ask && ir.find((x) => x.date === "2026-12-17")!.start_hm === "20:00" && ir.find((x) => x.date === "2026-12-17")!.end_hm === "25:00"
  && ir.find((x) => x.date === "2026-12-14")!.start_hm === "21:00" && ir.every((x) => x.origin === "pattern"), ir);
const iq = planEntryItemsOf("wish_days", "q", ctx);
check("sp(2-5) 希望した日＝出勤の希望の日だけ・希望の時刻・元は wish_based", iq.length === 1 && iq[0].date === "2026-12-18" && iq[0].start_hm === "22:00" && iq[0].origin === "wish_based");
check("sp(2-6) ［＋］の時刻＝入れる日と同じ順", planAddSpanOf("p", "2026-12-17", ctx).start === "21:30" && planAddSpanOf("s", "2026-12-14", ctx).start === "19:00" && planAddSpanOf("s", "2026-12-20", ctx).start === "20:00");

// ── (2) 画面の形 ──
const pb = src("app/(manage)/shift/plan-board.tsx");
const cn = src("app/(manage)/shift/cal-nav.tsx"), gcssN = src("app/globals.css"); // ★上の段の便（相談役 12/23）
const pd = src("app/(manage)/shift/plan-data.ts");
const sb = src("app/(manage)/shift/shift-board.tsx");
const pl = src("lib/nox/shift/plan.ts");
// ★日の窓の便（相談役 12/22 夕の 5〜9）: 書き込みは plan-ops.ts・マスの窓は plan-cell-win.tsx・確かめの窓は plan-confirm-win.tsx へ分けた
const po = src("app/(manage)/shift/plan-ops.ts"), pw = src("app/(manage)/shift/plan-cell-win.tsx"), pc = src("app/(manage)/shift/plan-confirm-win.tsx");
check("sp(3-1) ★シフトの便 3（相談役 12/21 夜の 3）: 帯の見出し（② シフト配置・確定シフト・開く／閉じる）は無い＝いつも開く・state は開いて始まるまま（前: ② は 2 つの帯）", /* ★シフトの便 3 の張り替え（12/21 夜） */ !sb.includes('data-shift-band=')
  && sb.includes("「② シフト配置／希望を見ながら…／閉じる ▴」と「確定シフト」の帯の見出しは外した（いつも開く）") && sb.includes("useState(true);\n  const [fixOpen, setFixOpen] = useState(true);") && !sb.includes('"閉じる ▴" : "開く ▾"'));
check("sp(3-2) ○×を反映の段は消した（mark-board の部品・［○×の紙を印刷］［○×を反映］のボタンが無い）", !fs.existsSync(path.join(__dirname, "..", "app/(manage)/shift/mark-board.tsx")) && !sb.includes("MarkBoard") && !sb.includes("data-shift-mark-open"));
const rpcs = [...new Set([...(pb + po + pw + pc).matchAll(/(?:supabase|sb)\.rpc\("([a-z_]+)"/g)] /* ★日の窓の便の張り替え（相談役 12/22 夕の 5〜9） */ .map((m) => m[1]))].sort();
check("sp(3-3) 使う RPC＝今ある 4 本と 0355 の 2 本だけ", JSON.stringify(rpcs) === JSON.stringify(["shift_bulk_set_daily", "shift_plan_confirm", "shift_plan_marks_set", "shift_remove", "shift_set", "shift_wish_decide"]), rpcs);
check("sp(3-4) 外す＝印を先に書いてから下書きを消す（消せない時は印を戻す）", /shift_plan_marks_set[^\n]*mark: "excluded"[\s\S]{0,200}shift_remove/.test(po.replace(/await setMark\(sb/g, "shift_plan_marks_set")) && po.includes("下書きが消せなかった＝印を元に戻す") /* ★日の窓の便の張り替え（相談役 12/22 夕の 5〜9） */ );
check("sp(3-5) 確定＝62 件ずつ・本人に知らせ・外した日の希望は見送り", po.includes("chunkOf([...ids], 62)") && po.includes("notifyConfirmed(") && po.includes('rpc("shift_wish_decide", { p_wish_id: wid, p_accept: false })'));
check("sp(3-6) 下の帯＝［この週の下書き N枠を確定］の主のボタン 1 つ（btnPrimary56）・sticky・知らせの 1 行は確かめの窓だけ（★B-6）・★便 C の s（12/19 17:45・Agoora の決め）: 数は表示の週（planWeekConfirmOpenOf）・期間ぜんぶは窓の 2 つ目", pb.includes("data-plan-confirm-n={weekIds.length}>{waiting ? waitWord : weekIds.length === 0 && cells.some((c) => days.includes(c.date) && inPeriod(c.date) && c.state === \"draft\") ? PLAN_AHEAD_NONE : planWeekConfirmOpenOf(weekIds.length)}</button>") /* ★日付のチェックの張り替え（相談役 12/22 夜の 8） */  && pb.includes("...t.btnPrimary56, width: \"100%\", minHeight: 48, whiteSpace: \"nowrap\", ...(weekIds.length === 0 ? NO_DRAFT_STYLE : {})") && pb.includes("...(confirmIds.length === 0 ? NO_DRAFT_STYLE : {})") && pb.includes('const NO_DRAFT_STYLE = { background: "transparent", border: "1px solid var(--shift-line2)", color: "var(--shift-note)"') /* ★相談役 12/23: 下書き 0 は灰の枠と灰の字 */ /* ★便 4 の 1-6: 1 行 */ && pb.includes("text: planAllConfirmOf(period, confirmIds.length)") /* ★日の窓の便の張り替え（相談役 12/22 夕の 5〜9） */  && !pb.includes('data-plan-count="1"') && !pb.includes("planNotifyTextOf") && pc.includes("{planNotifyTextOf(people)}") /* ★日の窓の便の張り替え（相談役 12/22 夕の 5〜9） */  && pb.includes('position: "sticky"'));
check("sp(3-14) ★B（相談役 12/17 20:36）: 中の番号の段が無い・前後の週は折らない・細い字と薄い字が無い・★シフトの便 2（v6）: 週の頭＝‹ 週の範囲 ›・今週・時刻を直す", !pb.includes("data-plan-steps") && !pb.includes("PLAN_STEPS") && (cn.match(/data-plan-(prev|next)=\{kind === "week"/g) ?? []).length === 2 && pb.includes('<ShiftCalNav kind="week" label={planWeekRangeTextOf(days)} prev="前週" now="今週" next="次週"') && cn.includes("aria-label={`前の${unit}`}") && cn.includes("aria-label={`次の${unit}`}") /* ★上の段の便（相談役 12/23）: 週の行は cal-nav の 1 つ */ /* ★見本 NOX-select の張り替え（相談役 12/22 夜の 10） */  && !/fontWeight: [1-5]00\b/.test(pb) && !pb.includes('color: "var(--sub)"'), (pb.match(/color: "var\(--sub\)"/g) ?? []).length);
check("sp(3-7) ［直す］の窓＝時刻・相談は［出勤にする］（ask_in）", pw.includes('data-plan-edit-in="1">出勤にする') && po.includes('mark: "ask_in"'));
check("sp(3-8) ★シフトの便 2（v6）: 1280 も 390 も同じ表（名前の列は固定 sticky）・1280＝箱の幅に合わせる（名前 236＝★便 4 の 2「出勤 14 日（ノルマ：残 2 日）」が 1 行・日は残りを 7 等分・横送りなし）・390＝名前 104（★便 4 の 2・前 82）・日 92（★12/19 14:02 の c: 入らない幅では（箱−82）÷3・3 日ぶん見える・今日の位置へ送るのは 390 だけ）・マスの高さ 66・前の 390 のチップとカードは無い", pb.includes("table-layout: fixed; width: 100%; min-width: 0;") && pb.includes(".nox-p6 .nox-p6-name { position: sticky; left: 0; z-index: 2; width: var(--p6-nw, 236px);") && pb.includes('if (!el || box.fit !== "scroll") return;') /* ★日の窓の便: 768 から横に送らない＝data-fit で分ける（前は 900） */ && pb.includes(".nox-p6 .nox-p6-name { position: sticky; left: 0;") && pb.includes('.nox-p6-scroll[data-fit="scroll"] .nox-p6-name { width: var(--p6-nw, 104px);') && pb.includes('.nox-p6-scroll[data-fit="scroll"] .nox-p6-day { width: var(--p6-dw, 92px); min-width: var(--p6-dw, 92px); max-width: var(--p6-dw, 92px); }') && pb.includes("minHeight: 66") && pb.includes("@media (max-width: 899px)") && !pb.includes("data-plan-chip") && !pb.includes("data-plan-card"));
check("sp(3-9) 印刷は小さい［この週を印刷］1 つ（紙の頁は残す）・★相談役 12/21 午後の 2: どの幅も数の 3 つの下の 1 つ", (pb.match(/data-plan-print="/g) ?? []).length === 1 && (pb.match(/markPrintHrefOf\(days\[0\], days\[6\], true, true\)/g) ?? []).length === 1 /* ★見本 NOX-select の張り替え（相談役 12/22 夜の 10） */  /* ★シフトの便 3 の張り替え（12/21 夜） */  && pb.includes("[data-plan-board] .nox-p6-print-low { display: flex; margin: 10px 0 0; justify-content: center; }"));
check("sp(3-10) 入口は枠のボタン（★シフトの便 3 の 1: 前は主の色 btnGold）・★シフトの便 2（v6 の E）: 人の一覧は最初は未選択・全員選択・「N 人選択・追加 N 枠」・除く物の 1 行", pb.includes("data-plan-entry={k}") && pb.includes('...t.btnGhost, fontWeight: 700, padding: "6px 14px", lineHeight: 1.3') && pb.includes(".nox-p6-wl button, .nox-p6-wl [data-plan-wish-done] { min-height: 44px; font-size: 14px; }") /* ★上の段の便（相談役 12/23）: 字の幅の青の枠・高さ 44 */ /* ★シフトの便 3 の張り替え（12/21 夜） */  && pb.includes("setEntry(k); setEntrySel(new Set());") && pb.includes("checked={on}") && pb.includes('data-plan-entry-all="1"') && pb.includes("{entryPicked.length} 人選択・追加 {entryN} 枠") && pb.includes("過去日・休業日・配置済み・× の枠は除いています。") && !pb.includes("entryOff"));
check("sp(3-11) 字は下限以上（14px より小さい字が無い）", !/fontSize: (1[0-3](\.\d)?|[0-9])\b/.test(pb), (pb.match(/fontSize: \d+(\.\d)?/g) ?? []).filter((x) => Number(x.split(": ")[1]) < 14));
check("sp(3-12) 読むのは店の行だけ（store_id）・印は shift_plan_marks・出勤不可は cast_unavailable_list", (pd.match(/\.eq\("store_id", storeId\)/g) ?? []).length >= 9 && pd.includes('from("shift_plan_marks")') && pd.includes('rpc("cast_unavailable_list"'));
check("sp(3-13) 純関数は DB を知らない（import は special-day と half-hour と need-day（★シフトの便 1・12/18＝これも DB を知らない純関数）だけ）", (pl.match(/^import /gm) ?? []).length === 3 && pl.includes('from "@/lib/nox/shift/need-day"') && !/from "@\/lib\/supabase/.test(src("lib/nox/shift/need-day.ts")) && pl.includes('from "@/lib/nox/shift/special-day"') && pl.includes('from "@/lib/nox/shift/half-hour"'));
check("sp(3-15) 便 12（相談役 12/17 23:06）: 確定シフトの帯は開いて始まる・?at=wait／short で承認待ち／不足日の段へ送る（送った後は URL から外す）・ホームの未処理は at=wait・印刷の頁の見出しは「シフトの表（期間）」で「○×を画面に写す」は無い・機密情報への道は #secrets と「権限・情報管理 › 機密情報」",
  sb.includes("const [fixOpen, setFixOpen] = useState(true);") && sb.includes("data-shift-wait=\"1\"") && sb.includes("q.delete(\"at\")") && sb.includes("pendingAt.current = at0; setFixOpen(true);")
  && src("lib/nox/home/pending.ts").includes("&step=2&ym=${key}&at=wait")
  && src("app/(manage)/shift/print/print-board.tsx").includes("data-print-title=\"1\">シフトの表（") && !src("app/(manage)/shift/print/print-board.tsx").includes("data-print-to-mark") && !src("app/(manage)/shift/print/print-board.tsx").includes("markBoardHrefOf")
  && (src("app/(manage)/casts/casts-board.tsx").match(/href="\/master\/system#secrets"/g) ?? []).length === 2 && !src("app/(manage)/casts/casts-board.tsx").includes("href=\"/master/system\"")
  && src("app/(manage)/master/system/page.tsx").includes("label: \"▰ 機密情報\""));

// ★V（相談役 12/18 15:16・15:22）: 週の表の確定のマスの［直す］と［シフトから外す］
check("sp(5-1) 確定の［直す］は今日（営業日）から先だけ・過ぎた日は出さない・★シフトの便 2: 確定のマスは押すと V の窓（今日から先だけ）", placeFixedEditableOf("2026-12-19", "2026-12-19") && placeFixedEditableOf("2026-12-20", "2026-12-19") && !placeFixedEditableOf("2026-12-18", "2026-12-19")
  && pb.includes('if (c.state === "fixed" && !placeFixedEditableOf(c.date, bizToday)) return;') /* ★日の窓の便の張り替え（相談役 12/22 夕の 5〜9） */  && pb.includes('const pressable = canEdit && !closed && !pastShut(c) && (c.state !== "fixed" || placeFixedEditableOf(c.date, bizToday));'));
check("sp(5-2) 保存で確定が下書きに落ちない（確定は confirmed のまま時刻だけ）", planEditStatusOf("fixed") === "confirmed" && planEditStatusOf("proposed") === "proposed" && planEditStatusOf("draft") === "planned" && planEditStatusOf("ask") === "planned"
  && po.includes("p_status: planEditStatusOf(c.state)") /* ★日の窓の便の張り替え（相談役 12/22 夕の 5〜9） */ );
{ const rm = /export async function cutFixed\([^\n]*\n([\s\S]*?)\n\}/.exec(po)?.[1] ?? "";
  check("sp(5-3) ★日の窓の便（夕の 6）: 確定を外す道＝shift_remove の後に「外した」の印（先に書くと 'confirmed day'）・印が書けなくても本人に 1 通・勤怠は書かない・確定シフトの［外す］も同じ部品", rm.includes('rpc("shift_remove"') && rm.indexOf('mark: "excluded"') > rm.indexOf('rpc("shift_remove"') && sb.includes("await cutFixed(supabase, {") && !rm.includes("attendance") && rm.includes('kind: "shift_removed"')); }
check("sp(5-4) 勤怠の記録がある日・出勤の打刻がある日は［シフトから外す］を出さず訳を 1 行（16px）", fixedRemoveBlockOf(true, false) === FIXED_NO_REMOVE_ATT && fixedRemoveBlockOf(true, true) === FIXED_NO_REMOVE_ATT && fixedRemoveBlockOf(false, true) === FIXED_NO_REMOVE_PUNCH && fixedRemoveBlockOf(false, false) === null
  && FIXED_NO_REMOVE_ATT === "勤怠の記録（遅刻・欠勤の連絡など）があるので外せません。" && FIXED_NO_REMOVE_PUNCH === "出勤の打刻があるので外せません。終わりの時刻は直せます。"
  && pw.includes('fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 8px" }} data-plan-fixed-block="1"') && pw.includes('const cutShown = !put && cell.state !== "excluded" && !blocked;') /* ★日の窓の便の張り替え（相談役 12/22 夕の 5〜9） */ );
check("sp(5-5) ★日の窓の便（見本 v13）: 確定の窓の［外す］は赤い枠・確かめの窓は出さない＝窓の赤い字の 1 行「確定した枠です。時刻を直す・外すと、本人に知らせます。」", pw.includes('btnCut: CSSProperties = { ...t.btnSecondary48, border: "1px solid var(--bad)", color: "var(--bad)" }') && pw.includes('data-plan-edit-cut="1">外す</button>') && src("lib/nox/shift/plan-day.ts").includes('CELL_FIXED_NOTE = "確定した枠です。時刻を直す・外すと、本人に知らせます。"') && !pw.includes("data-plan-fixed-ask") && !pb.includes("data-plan-fixed-ask"));
check("sp(5-6) 確定のマスは薄くしない（opacity 1）・時刻を直したら本人に 1 通（shift_changed）・★シフトの便 2（v6）: 確定は緑の「● 確定」", pb.includes("textAlign: c.state === \"empty\" ? \"center\" : \"left\", lineHeight: 1.35, opacity: 1 }}") /* ★シフトの便 3 の張り替え（12/21 夜） */  && pb.includes('final: { bg: "var(--success-soft)", fg: "var(--ok)" }') && !/#[0-9a-fA-F]{3,6}\b|rgba?\(/.test(pb) && po.includes('if (c.state === "fixed") void notifyCast(sb, { castId: c.castId, kind: "shift_changed"') /* ★日の窓の便の張り替え（相談役 12/22 夕の 5〜9） */ );
check("sp(5-7) 確定シフトの［削除］も打刻の後の断りの字（has punch）", sb.includes('error.message.includes("has punch") ? "出勤の打刻があるので外せません。終わりの時刻は直せます。"'));

// ★シフトの便 1（相談役 12/18 16:24 の 3）: 0351 の日ごとの上書きを読む純関数 1 本（needRowsForDayOf）を 3 か所に通す・上書きの行が無い日は今と同じ数
{
  const nd = src("lib/nox/shift/need-day.ts");
  const { needRowsForDayOf, needMaxForDayOf } = require("../lib/nox/shift/need-day") as typeof import("../lib/nox/shift/need-day");
  const { needDowOf } = require("../lib/nox/shift/special-day") as typeof import("../lib/nox/shift/special-day");
  const needs = [0, 1, 2, 3, 4, 5, 6].flatMap((dw) => [{ id: `a${dw}`, dow: dw, required: dw + 1, from_min: 1200, to_min: 1320 }, { id: `b${dw}`, dow: dw, required: (dw * 3) % 5, from_min: 1320, to_min: 1560 }]).filter((n) => n.dow !== 2);
  const specials = [{ day: "2026-12-24", kind: "open", price_dow: 5, open_hm: "19:00", close_hm: "26:00" }, { day: "2026-12-31", kind: "closed" }] as unknown as Parameters<typeof needDowOf>[1];
  const days: string[] = []; for (let d = new Date("2026-01-01T00:00:00Z"); d < new Date("2027-01-01T00:00:00Z"); d = new Date(d.getTime() + 86400000)) days.push(d.toISOString().slice(0, 10));
  const old = (ymd: string) => { const dw = needDowOf(ymd, specials); const rs = needs.filter((n) => n.dow === dw).map((n) => n.required); return rs.length ? Math.max(...rs) : null; };
  check("sp(6-1) 上書きの行が無い日は今と同じ数（2026 年の 365 日・臨時営業の日と曜日の行が無い曜日を含む）", days.every((d) => needMaxForDayOf(d, needs, [], specials) === old(d)) && days.length === 365);
  const ov = [{ date: "2026-12-19", from_min: 1260, to_min: 1500, required: 9 }, { date: "2026-12-19", from_min: 1200, to_min: 1260, required: 2 }];
  check("sp(6-2) 上書きの行がある日はその行だけ（帯の順・一番多い数）・ほかの日は今と同じ", needMaxForDayOf("2026-12-19", needs, ov, specials) === 9 && JSON.stringify(needRowsForDayOf("2026-12-19", needs, ov, specials).map((n) => (n as unknown as { from_min: number }).from_min)) === "[1200,1260]"
    && days.filter((d) => d !== "2026-12-19").every((d) => needMaxForDayOf(d, needs, ov, specials) === old(d)));
  check("sp(6-3) 読む所 3 つが同じ 1 本を通す（plan.ts・mark.ts・shift-board の bandStatsOf）", src("lib/nox/shift/plan.ts").includes("need: needMaxForDayOf(date, needs, overrides, specials)") && src("lib/nox/shift/mark.ts").includes("need: needMaxForDayOf(date, needs, overrides, specials)")
    && sb.includes("return needRowsForDayOf(ymd, needs, needOverrides, specialDays).map((n) => {") && nd.includes("if (ov.length === 0) return needs.filter((n) => n.dow === dow);"));
}

// ★シフトの便 2（相談役 12/18 20:55 の 2・形の正＝v6・夜に作る順 A〜G）: 純関数（lib/nox/shift/plan-v6.ts）と画面の形
{
  const v6 = require("../lib/nox/shift/plan-v6") as typeof import("../lib/nox/shift/plan-v6");
  const P = (from: string, to: string) => ({ from, to });
  // A 期間の日数・月またぎ・週の分け方
  check("sp(7-1) 期間の既定＝今月・来月・今日から 2 週間・前半・後半（月の末日 28〜31 日）", JSON.stringify(v6.planDefaultPeriodOf("2026-12-18")) === JSON.stringify(P("2026-12-01", "2026-12-31")) && JSON.stringify(v6.planPresetOf("next_month", "2026-12-18")) === JSON.stringify(P("2027-01-01", "2027-01-31"))
    && JSON.stringify(v6.planPresetOf("next_month", "2027-01-31")) === JSON.stringify(P("2027-02-01", "2027-02-28")) && JSON.stringify(v6.planPresetOf("two_weeks", "2026-12-25")) === JSON.stringify(P("2026-12-25", "2027-01-07"))
    && JSON.stringify(v6.planHalfOf(0, "2028-02-10")) === JSON.stringify(P("2028-02-01", "2028-02-15")) && JSON.stringify(v6.planHalfOf(1, "2028-02-10")) === JSON.stringify(P("2028-02-16", "2028-02-29")) && JSON.stringify(v6.planHalfOf(1, "2026-04-03")) === JSON.stringify(P("2026-04-16", "2026-04-30")));
  check("sp(7-2) 期間の日数（両端を含む・月またぎ・うるう年）と確かめ（逆順・93 日より長い・字の形）", v6.planDaysOf("2026-12-25", "2027-01-07").length === 14 && v6.planDaysOf("2028-02-01", "2028-03-01").length === 30 && v6.planDaysOf("2026-12-01", "2026-12-31").length === 31
    && v6.planPeriodErrOf(P("2026-12-10", "2026-12-01")) === "終了日を開始日より後にしてください。" && v6.planPeriodErrOf(P("2026-01-01", "2026-04-30")) === "期間は 93 日までにしてください。" && v6.planPeriodErrOf(P("2026-01-01", "2026-04-03")) === null && v6.planPeriodErrOf({ from: "", to: "2026-12-01" }) === "開始日と終了日を入れてください。");
  const pm = P("2026-12-01", "2026-12-31");
  const weeks: string[] = []; { let a = v6.planAnchorOf(pm, "2026-12-01"); for (let i = 0; i < 8; i++) { weeks.push(v6.mondayOf(a)); if (!v6.planCanStepOf(a, 1, pm)) break; a = v6.planStepOf(a, 1, pm, "2026-12-18"); } }
  check("sp(7-3) 週の分け方＝月曜はじまりの 7 日・12 月は 5 週（11/30〜1/3）・前へ／次へは期間の外へ出ない・今週＝今日を含む週（今日が期間の外なら動かない）・開いた時は今日を含む週", JSON.stringify(weeks) === JSON.stringify(["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"])
    && !v6.planCanStepOf("2026-12-01", -1, pm) && v6.planCanStepOf("2026-12-07", -1, pm) && !v6.planCanStepOf("2026-12-31", 1, pm) && v6.planStepOf("2026-12-03", -1, pm, "2026-12-18") === "2026-12-01"
    && v6.planStepOf("2026-12-29", 1, pm, "2026-12-18") === "2026-12-31" && v6.planStepOf("2026-12-02", 0, pm, "2026-12-18") === "2026-12-18" && v6.planStepOf("2026-12-02", 0, pm, "2027-01-05") === "2026-12-02"
    && v6.planAnchorOf(pm, "2026-12-18") === "2026-12-18" && v6.planAnchorOf(P("2027-01-01", "2027-01-31"), "2026-12-18") === "2027-01-01");
  check("sp(7-4) 読む範囲＝期間の週の頭〜週の終わりと表示の月の和・URL の鍵（?pf=&pt=）・字", JSON.stringify(v6.planLoadRangeOf(pm, "2026-12-18")) === JSON.stringify(P("2026-11-30", "2027-01-03")) && JSON.stringify(v6.planLoadRangeOf(P("2026-12-25", "2027-01-07"), "2027-01-02")) === JSON.stringify(P("2026-12-21", "2027-01-31"))
    && JSON.stringify(v6.planPeriodFromSearchOf("?tab=queue&pf=2026-12-01&pt=2026-12-31")) === JSON.stringify(pm) && v6.planPeriodFromSearchOf("?pf=2026-12-31&pt=2026-12-01") === null && v6.planPeriodFromSearchOf("?from=2026-12-01") === null
    && v6.planPeriodTextOf(pm) === "2026年 12/1 〜 12/31" && v6.planWeekRangeTextOf(planWeekOf("2026-12-18")) === "12/14 〜 12/20");
  // B 字と色
  const cOf = (state: string, wish: unknown = null) => ({ castId: "c", date: "2026-12-20", state, wish, start: "20:00", end: "25:00", shiftId: "s", mark: null }) as unknown as Parameters<typeof v6.planToneOf>[0];
  check("sp(7-5) 表の字（★12/19 14:02 の b: マスの中は「確認待ち」（凡例は「本人の確認待ち」）・色は下書きと同じ青＝DB は触らない）・色の組（金は使わない）・空きのマスの字・上段の 2 行目（★シフトの便 3: 赤「不足 あと N」・緑「OK」・数は「3/4」・休業は「—」）", v6.PLACE_WORD6.proposed === "確認待ち" && v6.PLACE_WORD6.draft === "○ 下書き" && v6.PLACE_WORD6.fixed === "● 確定" && v6.PLACE_WORD6.excluded === "× 外した"
    && v6.planToneOf(cOf("proposed")) === "planned" && v6.planToneOf(cOf("fixed")) === "final" && v6.planToneOf(cOf("excluded")) === "cut" && v6.planToneOf(cOf("empty", { kind: "off", id: "w" })) === "rest" && v6.planToneOf(cOf("empty", { kind: "work", id: "w", start: "20:00", end: "25:00" })) === "asked"
    && v6.planEmptyWordOf(cOf("empty")) === "＋" && v6.planEmptyWordOf(cOf("empty", { kind: "off", id: "w" })) === "休" && v6.planEmptyWordOf(cOf("empty", { kind: "work", id: "w", start: "20:00", end: "25:00" })) === "希望"
    && JSON.stringify(v6.planCountSubOf(2, 4)) === JSON.stringify({ text: "不足 あと 2", tone: "bad" }) && JSON.stringify(v6.planCountSubOf(4, 4)) === JSON.stringify({ text: "OK", tone: "ok" }) /* ★シフトの便 3 の張り替え（12/21 夜） */  && v6.planCountSubOf(1, null).tone === "none"
    && v6.planCountTextOf(3, 4, false) === "3/4" && v6.planCountTextOf(3, null, false) === "3" && v6.planCountTextOf(0, null, true) === "—" && !/#c9a|#d4af|#b8963/i.test(pb));
  // C 戻す帯の対象
  check("sp(7-6) 押すとすぐ × と 5 秒の戻す帯は下書き（相談・本人の確認待ちを含む）だけ・確定と空きと × は出さない・時刻を直すモードで窓を開けるマス", v6.planUndoableOf("draft") && v6.planUndoableOf("ask") && v6.planUndoableOf("proposed") && !v6.planUndoableOf("fixed") && !v6.planUndoableOf("empty") && !v6.planUndoableOf("excluded") && v6.PLAN_UNDO_MS === 5000
    && v6.planEditableInModeOf("draft", "2026-12-01", "2026-12-18") && v6.planEditableInModeOf("fixed", "2026-12-18", "2026-12-18") && !v6.planEditableInModeOf("fixed", "2026-12-17", "2026-12-18") && !v6.planEditableInModeOf("empty", "2026-12-20", "2026-12-18") && !v6.planEditableInModeOf("excluded", "2026-12-20", "2026-12-18")
    && v6.planUndoTextOf("ゆい", "2026-12-20") === "ゆい さんの 12/20 を外しました");
  // F 数・足りない日
  const cells = [
    { castId: "a", date: "2026-11-30", state: "draft" }, { castId: "a", date: "2026-12-01", state: "draft", shiftId: "s1" }, { castId: "a", date: "2026-12-02", state: "fixed", shiftId: "s2" }, { castId: "b", date: "2026-12-02", state: "proposed", shiftId: "s3" },
    { castId: "b", date: "2026-12-03", state: "excluded" }, { castId: "b", date: "2026-12-04", state: "ask", shiftId: "s4" }, { castId: "a", date: "2027-01-01", state: "draft", shiftId: "s5" }, { castId: "b", date: "2026-12-05", state: "empty" },
  ] as unknown as Parameters<typeof v6.planPlacedCountOf>[0];
  const need: Record<string, { have: number; need: number | null; closed: boolean }> = { "2026-12-17": { have: 1, need: 3, closed: false }, "2026-12-18": { have: 1, need: 3, closed: false }, "2026-12-19": { have: 3, need: 3, closed: false }, "2026-12-20": { have: 0, need: null, closed: true }, "2026-12-21": { have: 0, need: null, closed: false }, "2026-12-22": { have: 2, need: 4, closed: false } };
  const short = v6.planShortDaysOf(P("2026-12-15", "2026-12-22"), "2026-12-18", (d) => need[d] ?? { have: 0, need: null, closed: false });
  check("sp(7-7) 入れた数＝期間の中の下書き・相談・確認待ち・確定（× と空きと期間の外は数えない）・足りない日は今日から（休業と必要を決めていない日は数えない）・確定の窓の日ごとの下書き", v6.planPlacedCountOf(cells, pm) === 4
    && JSON.stringify(short) === JSON.stringify([{ date: "2026-12-18", left: 2 }, { date: "2026-12-22", left: 2 }])
    && JSON.stringify(v6.planDraftsByDayOf(cells, pm, new Set(["s1", "s3", "s5"]))) === JSON.stringify([{ date: "2026-12-01", castIds: ["a"] }, { date: "2026-12-02", castIds: ["b"] }]) && v6.planConfirmOpenOf(63) === "下書き 63 枠を確認・確定");
  // G 右端
  check("sp(7-8) 右端＝その月の出勤の日数（同じ日は 1 日・× と空きは数えない）とノルマ（あと N 日は赤・達成は緑・ノルマなし）・その月に効いているプランの行", v6.planMonthDaysOf("a", cells, "2026-12") === 2 && v6.planMonthDaysOf("b", cells, "2026-12") === 2
    && JSON.stringify(v6.planNormTextOf(12, 16)) === JSON.stringify({ days: "12 日", norm: "ノルマ 16 日", sub: "あと 4 日", tone: "bad" }) && v6.planNormTextOf(16, 16).sub === "達成" && v6.planNormTextOf(3, null).norm === "ノルマなし" && v6.planNormTextOf(3, 0).tone === "none"
    && v6.planIdForMonthOf([{ cast_id: "a", plan_id: "p1", valid_from: "2026-01-01", valid_to: "2026-11-30" }, { cast_id: "a", plan_id: "p2", valid_from: "2026-12-01", valid_to: null }, { cast_id: "b", plan_id: "p3", valid_from: null, valid_to: null }], "a", "2026-12-18") === "p2"
    && v6.planIdForMonthOf([{ cast_id: "a", plan_id: "p1", valid_from: "2026-01-01", valid_to: "2026-11-30" }], "a", "2026-12-18") === null);
  // 未提出
  const periods = [{ start_date: "2026-12-01", end_date: "2026-12-15" }, { start_date: "2026-12-16", end_date: "2026-12-31" }];
  const wd = [{ cast_id: "a", date: "2026-12-20" }, { cast_id: "b", date: "2026-12-03" }];
  const wp = v6.planWishPeriodOf(periods, planWeekOf("2026-12-18"));
  check("sp(7-9) 未提出は出している週を含む募集の期間で数える（週の頭を含む期間が先）・期間が無い週は出さない・休み希望だけの人は「休みのみ」", wp?.start_date === "2026-12-01" && v6.planWishPeriodOf(periods, planWeekOf("2027-01-12")) === null && v6.planWishPeriodOf(periods, planWeekOf("2026-11-30"))?.start_date === "2026-12-01" && v6.planWishPeriodOf(periods, planWeekOf("2026-11-25")) === null
    && v6.planSubmitOf("a", wp, wd, false) === "not" && v6.planSubmitOf("b", wp, wd, false) === "submitted" && v6.planSubmitOf("a", wp, wd, true) === "off_only" && v6.planSubmitOf("a", null, wd, false) === null && v6.planSubmitOf("a", periods[1], wd, false) === "submitted");
  check("sp(7-10) 純関数（plan-v6.ts）は DB を知らない（import は plan.ts の型と lib/nox/month の末日だけ・month.ts も DB を知らない）", (src("lib/nox/shift/plan-v6.ts").match(/^import /gm) ?? []).length === 3 && src("lib/nox/shift/plan-v6.ts").includes('import { fitWordOf } from "@/lib/nox/shift/fit-word";') && !/^import /m.test(src("lib/nox/shift/fit-word.ts")) /* ★シフトの便 3 の張り替え（12/21 夜） */  && src("lib/nox/shift/plan-v6.ts").includes('import type { PlaceState, PlanCell } from "@/lib/nox/shift/plan";') && src("lib/nox/shift/plan-v6.ts").includes('import { monthLastDayOf } from "@/lib/nox/month";') && !/from "@\/lib\/supabase/.test(src("lib/nox/month.ts")));
  // 画面の形
  check("sp(7-11) A 期間の窓（今月・来月・今日から 2 週間・開始日・終了日・前半・後半・この期間で開く）・URL に ?pf=&pt=（shift-board が消す from／to と別の鍵）", pb.includes('data-plan-period-win="1"') && pb.includes('{ "data-plan-preset": k }') /* ★シフト作成の小さい便の張り替え（相談役 12/25 16:40）: 近道 5 つは 1 つの作り */ && pb.includes('data-plan-pfrom="1"') && pb.includes('data-plan-pto="1"') && pb.includes('{ "data-plan-half": String(h) }') && JSON.stringify(v6.PLAN_HALF_WORD) === JSON.stringify(["前半 1〜15日", "後半 16〜末日"]) && pb.includes('data-plan-period-open="1">この期間で開く')
    && pb.includes('q.set("pf", p.from); q.set("pt", p.to);') && !sb.includes('q.delete("pf")'));
  check("sp(7-12) C 押す動き＝下書きは押すとすぐ ×（press の道は前のまま）と 5 秒の戻す帯（↶ 戻す）・確定は V の窓だけ・D ★便 C の u（12/21 昼）: ［時刻を直す］のモードは外した（時刻の段を押すと時刻の窓）", pb.includes("setTimeout(() => setUndo(null), PLAN_UNDO_MS)") && pb.includes('data-plan-undo-run="1">↶ 戻す') && !pb.includes("editMode") && !pb.includes('"直すのを終わる"') && pb.includes('if (c && c.state === "excluded") { const ok = await press(c);'));
  check("sp(7-13) F 下の数（入れた数・予想人件費は owner／manager だけで今ある forecastDay を読むだけ・足りない日の一覧）・確定は期間ぜんぶ（62 件ずつ・確かめの窓に日ごとの下書きと本日以降の不足日）", pb.includes('data-plan-short="1">不足 <b className="num"' /* ★上の段の便（相談役 12/23）: 数は箱の頭の 3 つ（下書きの数は確定のボタン） */) && pb.includes("入れた数（期間ぜんぶ・確定も入る）") /* ★便 4 の 1-5: 3 つ（入れた数は凡例の横の説明へ） */ && pb.includes("const weekLabor = canSeeLabor && data ? planWeekLaborOf(") && pb.includes("{stat.labor !== null && <span>予想人件費（") && sb.includes("labor: canSeeLabor ? open.reduce(") && pb.includes("const f = forecastDay(list, comps);") && pb.includes('data-plan-short-win="1"') && pb.includes("const periodCells = useMemo(() => cells.filter((c) => c.date >= period.from && c.date <= period.to), [cells, period]);")
    && pb.includes("const confirmIds = useMemo(() => planConfirmIdsOf(periodCells.filter((c) => c.date >= bizToday)), [periodCells, bizToday]);") && pb.includes('{ word: conf.key === "week" ? "この週の" : "本日以降の", days: shortDays') && pc.includes("{short.word}不足日") && pc.includes('data-plan-run="1">{busy ? "処理中…" : picked.length < ids.length ? `選んだ ${picked.length} 枠を確定` : `${scope.word}の ${picked.length} 枠を確定`}') /* ★日の窓の便の張り替え（相談役 12/22 夕の 5〜9） */  /* ★シフトの便 3 の張り替え（12/21 夜） */  && pc.includes("const picked = ids.filter((id) => !offIds.has(id));") /* ★シフトの便 3 の張り替え（12/21 夜） */  /* ★便 C の s: 週ごと（期間ぜんぶは窓の 2 つ目） */ && sb.includes("comps={comps} canSeeLabor={canSeeLabor}"));
  check("sp(7-14) G 右端は読めた時だけ（normDays が null なら列ごと出さない）・ノルマの解決は resolveNormTargetsOf（cast_norms の当月＞プランの既定）・出勤日数の軸が OFF なら全員なし・未提出の赤は募集の期間（shift_periods を読むだけ）", pb.includes("const showNorm = !!data?.normDays;") && pd.includes("resolveNormTargetsOf(normTargetsOf(") && pd.includes("if (!axes.days) { normDays[id] = null; continue; }") && pd.includes('.from("shift_periods").select("start_date, end_date, status").eq("store_id", storeId)')
    && pd.includes('.from("cast_norms").select("cast_id, days_target").eq("store_id", storeId).eq("period", normMonth)') && pb.includes("canSeeLabor ? month : null"));
  check("sp(7-15) ★12/19 の直し（相談役 12:16）: a 表の下の長い文と予想人件費の下の長い文は「ⓘ 説明」の中（字はそのまま）・b 凡例に「本人の確認待ち」・確定の N には入れない（planConfirmIdsOf は前のまま）", (pb.match(/<HelpQ word="説明"[ >]/g) ?? []).length === 2 /* ★上の段の便（相談役 12/23）: 月カレンダーの凡例の横にも 1 つ */ && pb.includes('<span style={{ display: "block", marginTop: 8 }} data-plan-hint="1">') && pb.includes('data-plan-labor-note="1">{laborNote}</span>') && !pb.includes("data-dup-moved=") /* ★便 3 の書込の絵の直し 4（相談役 12/21 夜の 4）: 「説明」は凡例の横の 1 つ（中の字はそこへ寄せた） */
    && pb.includes("マスを押すと、時刻を直す・確定する・外すの窓が開きます。空きの［＋］") && !pb.includes("下書きを押すと × で外れます") /* ★日の窓の便の張り替え（相談役 12/22 夕の 5〜9） */  && pb.includes("予想人件費は、${isCal ? \"この月\" : \"この週\"}のシフト時間×基本時給の概算です（時間帯の時給とスタッフの分は入りません") && !pb.includes('<p style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", margin: "8px 0 0" }} data-plan-hint')
    && !pb.includes('<span style={{ color: "var(--primary)" }}>本人の確認待ち</span>') /* ★シフトの便 3 の 5 の b: 本人の確認待ちの口は画面から外した */ && planConfirmIdsOf([{ castId: "a", date: "2026-12-20", state: "proposed", shiftId: "p1", mark: null, wish: null, start: "20:00", end: "25:00" } as never]).length === 0);
  check("sp(7-16) ★12/19 14:02（相談役）: a 時刻は 14（マスの左右の余白 0・日の列は広げない）・c 390 は表だけ箱の左右いっぱい＋日の列は（箱−104）÷2 で 150 を超えない（2 日ずつ）＋入らない時は時刻を 2 行・d 期間の帯は 1 行（年はまたぐ時だけ）・e 390 の週の 2 行は幅いっぱい・f 一番下に帯とナビの高さの余白＋押せる物の scroll-margin・g 凡例は 390 で 3＋2", pb.includes('padding: "4px 0", cursor: pressable') && pb.includes("marginLeft: -box.padL, marginRight: -box.padR") && v6.planDayW390Of(326) === 111 && v6.planDayW390Of(356) === 126 && v6.planDayW390Of(396) === 146 && v6.planDayW390Of(700) === 150 /* ★日付のチェックの張り替え（相談役 12/22 夜の 8） */  && JSON.stringify(v6.planTimeLinesOf("20:00〜25:00")) === JSON.stringify(["20:00〜", "25:00"])
    && v6.planPeriodShortOf({ from: "2026-12-01", to: "2026-12-31" }) === "12/1 〜 12/31" && v6.planPeriodShortOf({ from: "2026-12-15", to: "2027-01-14" }) === "2026年 12/15 〜 2027年 1/14" && pb.includes(">作成期間</span>") && pb.includes(">変える ▾</span>")
    && gcssN.includes(".nox-scal-nav { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);") /* ★上の段の便（相談役 12/23）: 月の行と週の行は同じ形 */ /* ★便 C の u（12/21 昼）: ［時刻を直す］を外したので 390 は［今週］を幅いっぱい */ && !pb.includes('data-plan-bottom-space="1"') /* ★便 C の直し s（12/21）: 箱の中の下の空きは無くした */ && pb.includes("scroll-margin-bottom: var(--p6-bar-space, 0px);") && !pb.includes(".nox-p6-legend { display: grid;") /* ★日の窓の便: 480〜899 の 3 列の格子を外した（768 で［説明］を開くと列の幅に押し込まれて崩れたため・凡例は折り返す並び） */);
  check("sp(7-17) ★12/19 14:25 の 2: 戻す帯の［↶ 戻す］は折らない・縮めない（左の文の方を折る）", pb.includes('minHeight: 44, flex: "0 0 auto", whiteSpace: "nowrap" }} data-plan-undo-run="1">↶ 戻す</button>') && pb.includes('fontWeight: 700, flex: "1 1 auto", minWidth: 0, overflowWrap: "anywhere" }}>{planUndoTextOf('));
}

// ★便 C（相談役 12/19 17:45・Agoora の決め）: q 流れは手順の中・r 前の入れ方 2 つの切り替え・s 確定は週ごと・t 時刻は入らない時だけ折る
{
  const v6 = require("../lib/nox/shift/plan-v6") as typeof import("../lib/nox/shift/plan-v6");
  // （純関数は plan-v6.ts）
  const d7 = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"];
  check("sp(8-1) s 表示の週のうち期間の中の日（月またぎは期間の初日から・重ならない週は null）", JSON.stringify(v6.planWeekInPeriodOf(d7, { from: "2026-12-01", to: "2026-12-31" })) === JSON.stringify({ from: "2026-12-01", to: "2026-12-06" }) && v6.planWeekInPeriodOf(d7, { from: "2027-01-01", to: "2027-01-31" }) === null && JSON.stringify(v6.planWeekInPeriodOf(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"], { from: "2026-12-01", to: "2026-12-31" })) === JSON.stringify({ from: "2026-12-28", to: "2026-12-31" }));
  check("sp(8-2) s ボタンの字（N＝表示の週の下書き・0 は「この週に下書きはありません」）・窓の 2 つ目（期間ぜんぶ M 枠）", v6.planWeekConfirmOpenOf(5) === "この週の下書き 5枠を確定" && v6.planWeekConfirmOpenOf(0) === "この週に下書きはありません" && v6.planAllConfirmOf({ from: "2026-12-01", to: "2026-12-31" }, 40) === "期間ぜんぶ（12/1 〜 12/31）の下書き 40 枠を確定", [v6.planWeekConfirmOpenOf(5), v6.planAllConfirmOf({ from: "2026-12-01", to: "2026-12-31" }, 40)]);
  check("sp(8-3) s 帯から期間の字を外した・窓は週（この週の日ごとの人・この週の足りない日）→ 2 つ目で期間ぜんぶ・同じ RPC（shift_plan_confirm に id の並び・mig なし）", !pb.includes('data-plan-count="1"') && pc.includes('data-plan-run-all="1"') && pb.includes("disabled: confirmIds.length === 0, onClick: askAll }") && pc.includes("planConfirmIdsForDaysOf(cells, daySet)") && ((pb + po + pw + pc).match(/sb\.rpc\("shift_plan_confirm"/g) ?? []).length === 3 /* ★上の段の便 C: 一覧・調整・［今日］の 1 行の確定（confirmDraftOne）で 2→3 */ /* ★日の窓の便の張り替え（相談役 12/22 夕の 5〜9） */  /* ★シフトの便 3 の 4（案 B）: 時刻の窓の［この 1 枠だけ確定］で 1→2（引数の形は同じ・mig なし） */);
  check("sp(8-4) r 見方の切り替え＝人から｜月カレンダー（★12/21 の直し・2 等分・選んだ物は青の塗り btnGold）・前の部品をそのまま（月カレンダー placeCalJsx・名前から複数日＝ShiftAddForm の窓・★相談役 12/21 午後の 2: 人からの「＋ キャスト別にまとめて追加」は外した＝名前を押すと同じ窓・確定シフトの帯の中の物は残す）・スタッフ別は確定シフトの帯の中だけ", JSON.stringify(v6.PLAN_ENTRY_VIEWS.map((x) => x[1])) === JSON.stringify(["月カレンダー", "人から", "時間帯別"]) /* ★上の段の便（相談役 12/23）: 並びを替えた・初めは月カレンダー */ && pb.includes("useState<PlanEntryView>(kept?.view ?? (altViews ? \"cal\" : \"table\"))") && pb.includes(".nox-p6-views { display: grid; width: 100%; grid-auto-flow: row; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr) minmax(0, 1fr); }") && pb.includes('className="nox-p6-views" data-plan-views="1"') && pb.includes('.nox-p6-views > button[data-on="1"] { background: var(--primary-fill); color: white; font-weight: 800; }') && sb.includes("grid: placeMonthJsx,") /* ★シフトの便 3 の 2: 月カレンダーは新しいセル */ && !sb.includes("{staffMatrixJsx}</>,") && sb.includes('{planView === "cal" ? placeCalJsx : staffMatrixJsx}') && !sb.includes('data-plan-alt-add="1"') && !pb.includes("personTools") && (sb.match(/setAddStatus\("confirmed"\); setAddCast\(null\); setAddModal\(true\); \}\}>＋ キャスト/g) ?? []).length === 1);
  check("sp(8-9) ★12/21 の r の直し: 入口の 2 つは［希望の取り込み］の箱＝切り替えの上（★便 4 の 1-2・どの見方でも）・名前を押すと名前から複数日の窓（その人）・月カレンダーの時の帯は期間ぜんぶ（同じ確かめの窓）", pb.indexOf('data-plan-entry-tools="1"') > pb.indexOf('data-plan-wishbox="1"') && pb.indexOf('data-plan-entry-tools="1"') < pb.indexOf('data-plan-views="1"') && pb.includes("✓ すべての希望を下書きに反映済み") && pb.includes("希望の一覧を見る{wishList.n > 0") && sb.includes('wishList={storeDecides ? null : { n: openWishes.length, open: openWishList }}') && pb.includes("onClick={() => onPickCast(c.id)}") && sb.includes("setAddCast(casts.find((c) => c.id === id) ?? null); setAddModal(true); }}") && pb.includes('data-plan-confirm-scope="all" data-plan-confirm-n={confirmIds.length}>{waiting ? waitWord : confirmIds.length > 0 ? `✓ ${isCal && altViews && planPeriodOffMonthOf(period, altViews.month) ? planRangeConfirmOpenOf(period, confirmIds.length)') && pb.includes("onClick={askAll}") && pb.includes(': entryView !== "table" /*') && v6.planPeriodConfirmOpenOf(40) === "この期間の下書き 40 枠を確定");
  check("sp(8-10) ★便 C の u（相談役 12/21 昼）: ★日の窓の便（見本 v13）でマスのどこを押しても同じ窓（1 つのボタン）・窓のチェック（初めは OFF・その人の出している週のほかの日の下書きだけ・変わる数）・保存は 1 枠ずつ shift_set（下書きのまま）",
    !pb.includes("data-plan-time-edit") && pb.includes('if (c.state === "empty" && !c.wish && !unavailOf(c)) { await press(c); return; }') && pw.includes("const [same, setSame] = useState(false);")
    && pw.includes('data-plan-same-week-check="1"') && pw.includes("const e2 = await saveSpan(sb, o, s.st, s.en);")
    && v6.planSameWeekDraftsOf([{ castId: "a", date: "2026-12-21", state: "draft", shiftId: "s1", start: "20:00", end: "25:00" }, { castId: "a", date: "2026-12-22", state: "draft", shiftId: "s2", start: "20:00", end: "25:00" }, { castId: "a", date: "2026-12-23", state: "draft", shiftId: "s3", start: "21:00", end: "25:00" }, { castId: "a", date: "2026-12-24", state: "fixed", shiftId: "s4", start: "19:00", end: "25:00" }, { castId: "a", date: "2026-12-25", state: "excluded", shiftId: null, start: "19:00", end: "25:00" }, { castId: "b", date: "2026-12-22", state: "draft", shiftId: "s6", start: "19:00", end: "25:00" }, { castId: "a", date: "2026-12-29", state: "draft", shiftId: "s7", start: "19:00", end: "25:00" }] as never, "a", "2026-12-21", ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"], () => true).map((c) => c.shiftId).join(",") === "s2,s3"
    && v6.planSameWeekChangedOf([{ start: "20:00", end: "25:00", shiftId: "s2" }, { start: "21:00", end: "25:00", shiftId: "s3" }] as never, "20:00", "25:00").length === 1);
  check("sp(8-11) ★便 C の v（相談役 12/21 昼・Agoora の決め）: 右端の列は外した・左の頭は「キャスト」／「出勤／ノルマ」・名前の下に「出勤 14 日（ノルマ達成）」「（ノルマ：残 2 日）」（★便 4 の 2）・見えるのは今と同じ人（normDays＝店長とオーナー）・提出の字は残す",
    !pb.includes('data-plan-sum-head="1"') && !pb.includes("data-plan-sum={c.id}") && pb.includes('<span data-plan-norm-head="1" style={{ wordBreak: "keep-all", overflowWrap: "normal" }}>出勤／<wbr />ノルマ</span>') && pb.includes("const an = attendNormOf(planMonthDaysOf(c.id, cells, month), data.normDays ? data.normDays[c.id] ?? null : null)") && pb.includes("<AttendNormText v={an} id={c.id} />") && src("components/nox/attend-norm-text.tsx").includes('<span className="ok">ノルマ達成</span>') && src("components/nox/attend-norm-text.tsx").includes('<span className="ng">残 {v.left} 日</span>') && pb.includes("data-plan-submit={sub}")
    && JSON.stringify(v6.planNormShortOf(15, 21)) === JSON.stringify({ label: "15/21日", short: true }) && JSON.stringify(v6.planNormShortOf(21, 21)) === JSON.stringify({ label: "21/21日", short: false }) && JSON.stringify(v6.planNormShortOf(15, null)) === JSON.stringify({ label: "15日", short: false }) && v6.planNormShortOf(3, 0).label === "3日");
  check("sp(8-12) ★便 C の w（相談役 12/21 昼の足し）: 出勤の希望が出ている日は状態に関わらず「希」（下書き・確認待ち・確定・外した）・見送った希望も出ていた事は消さない（読みに rejected を足し、マスの希望・入口・確定の見送りは今までどおり pending／accepted で絞る）・凡例「希＝本人の希望あり」・mig なし",
    v6.planWishAskedOf([{ cast_id: "a", date: "2026-12-21", status: "rejected", kind: "work" }], "a", "2026-12-21") && v6.planWishAskedOf([{ cast_id: "a", date: "2026-12-21", status: "pending", kind: null }], "a", "2026-12-21") && !v6.planWishAskedOf([{ cast_id: "a", date: "2026-12-21", status: "pending", kind: "off" }], "a", "2026-12-21") && !v6.planWishAskedOf([{ cast_id: "a", date: "2026-12-21", status: "withdrawn", kind: "work" }], "a", "2026-12-21") && !v6.planWishAskedOf([{ cast_id: "a", date: "2026-12-22", status: "pending", kind: "work" }], "a", "2026-12-21")
    && pd.includes('.in("status", ["pending", "accepted", "rejected"])') && pb.includes('const asked = c.state !== "empty" && !!data && planWishAskedOf(data.wishes, c.castId, c.date);') && pb.includes('data-plan-legend-wish="1">{PLAN_WISH_MARK}</span>') && pb.includes("${PLAN_WISH_LEGEND}。") /* ★シフトの便 3 の 1: 凡例は札「希望」・言葉は「説明」の中 */ && v6.PLAN_WISH_LEGEND === "希望＝本人の希望あり" && v6.PLAN_WISH_MARK === "希望" && pb.includes("const wishMark = asked ? <span aria-label=\"本人の希望あり\" data-plan-wish-mark=\"row\"") /* ★シフトの便 3 の 1: 角の印をやめ、札と同じ段の右に「希望」 */
    && src("lib/nox/shift/plan.ts").includes('const liveWish = (w: PlanWishRow): boolean => w.status === "pending" || w.status === "accepted";'));
  check("sp(8-5) t 時刻は幅で決めない＝「〜」の後に wbr（1 行に入らない時だけ 2 行）・前の narrow.dayW < 92 の分け方は無い", pb.includes('<span style={{ whiteSpace: "nowrap" }} data-plan-time2="0">{a}</span>{b && <><wbr /><span style={{ whiteSpace: "nowrap" }} data-plan-time2="1">{b}</span></>}') && !pb.includes("narrow.dayW < 92"));
  check("sp(8-6) p データが届いた後と日の幅が決まった後にも今日の位置へ送る（前は日の列が無い時に 1 回だけで 0 のまま）", pb.includes("}, [anchor, days, data, box.fit, box.dayW]);"));
  check("sp(8-7) q シフトの流れの帯（Fold）は頁に無い・中身は手順の折りたたみの中", !sb.includes('<Fold name="shift-flow"') && pb.includes("{howtoExtra}</div>}"));
  { const gcss = src("app/globals.css"), sbx = src("app/(manage)/shift/shift-board.tsx"); // ★便 C の直し（相談役 12/21）
    check("sp(8-8) ★12/21 の直し: s 帯は sticky（390 は実の下のナビのすぐ上・1280 は画面の下）で箱の中の下の空きは無い・箱と body は送りの器を作らない clip・t 時刻はマスの左右に 6px ずつ空けて入らない時だけ 2 行・下のナビの地は透けない", pb.includes('className="nox-p6-bar" style={{ position: "sticky", ...(navH') && pb.includes(".nox-p6-bar { bottom: 0; }") && pb.includes(".nox-p6-bar { bottom: var(--nox-bnav-h, 0px); }") && pb.includes("position: \"sticky\", ...(navH !== null ? { bottom: navH } : {}), zIndex: 30,") && pb.includes("document.querySelector<HTMLElement>(\".nox-nav-bottom\")") && !pb.includes("data-plan-bottom-space") && sbx.includes("data-shift-place-plan=\"1\">") && pb.includes('<section className="nox-cardtop" style={{ ...t.card, marginBottom: 0, overflow: "clip"') /* ★上の段の便（相談役 12/23）: 箱は表の所だけ */ && gcss.includes("@supports (overflow-x: clip) { html:has([data-plan-bar]), html:has([data-plan-bar]) body { overflow-x: clip; } }") && pb.includes('overflowWrap: "normal", padding: "0 6px", textDecoration: c.state === "excluded" ? "line-through" : undefined }} data-plan-time="1"') /* ★シフトの便 3 の張り替え（12/21 夜） */  && /\.nox-tabbar \{[^}]*background: rgb\(13, 13, 18\);/.test(gcss) && !/\.nox-tabbar \{[^}]*rgba\(13, 13, 18, \.92\)/.test(gcss)); }
}

// (10) ★上の段の便（相談役 12/23 午後・決め 1 は Agoora 12/23 15:45）: 過ぎた日は見るだけ・箱の頭の数・希望の一覧の行き帰り
//   逆テスト（手動・1 回）: planFromTodayOf の >= を > にする→sp(10-1) 赤。
{
  const af = src("app/(manage)/shift/shift-add-form.tsx");
  check("sp(10-1) 過ぎた日のマスはどれも押せない・まとめ確定は今日から先だけ・過ぎた日にだけ下書きが残る時の字", pb.includes("const pastShut = (c: PlanCell) => isPast(c.date);") && pb.includes("if (pastShut(c)) return;") && pb.includes("disabled={busy || !canEdit || pastShut(x)") && J10(planFromTodayOf(["2026-12-22", "2026-12-23", "2026-12-24"], "2026-12-23")) === J10(["2026-12-23", "2026-12-24"]) && v6x.PLAN_AHEAD_NONE === "今日から先の下書きはありません" && (pb.match(/planFromTodayOf\(/g) ?? []).length === 3);
  check("sp(10-2) 見ている月と作成期間がずれた時だけ、ボタンに日付を出す", v6x.planPeriodOffMonthOf({ from: "2026-12-01", to: "2026-12-31" }, "2026-12") === false && v6x.planPeriodOffMonthOf({ from: "2026-12-01", to: "2026-12-31" }, "2027-01") === true && v6x.planPeriodOffMonthOf({ from: "2026-12-16", to: "2027-01-15" }, "2026-12") === true && v6x.planRangeConfirmOpenOf({ from: "2026-12-01", to: "2026-12-31" }, 3) === "12/1 〜 12/31 の下書き 3枠を確定");
  check("sp(10-3) 希望の一覧＝履歴を 1 つ足して移り「← 戻る」で帰る・見方と週の控えは今日と確定シフトへ移ると消す", sb.includes("window.history.pushState({ noxWishList: 1 }") && sb.includes('data-shift-wish-back="1">← 戻る</button>') && sb.includes('if (tab === "today" || tab === "roster") planKeep.current = null;') && sb.includes('window.removeEventListener("popstate", f)'));
  check("sp(10-4) 名前から入れる窓＝シフト作成から開いた時だけ過ぎた日を選べない・確定シフトの［＋ キャストを追加］は字 14・高さ 44", af.includes("noPast && !!bizToday && ymd < bizToday") && (sb.match(/setAddNoPast\(true\)/g) ?? []).length === 1 && sb.includes("setAddModal(false); setAddNoPast(false);") && gcssN.includes("[data-roster-add] .nox-addc { font-size: 14px; min-height: 44px; }"));
}
// (9) ★便 3 の残り（相談役 12/21 夜の 2・夜の 4）: 月カレンダーのマス（monthCellOf）・時間帯別（planBandOf）・休みの日のマス。
//   逆テスト（手動・1 回）: monthCellOf の showState を常に true にする→sp(9-1) 赤／planBandOf の h < 6 の +24 を外す→sp(9-3) 赤。
{
  const P = (have: number, confirmed: number, required: number, past = false) => boardCellOf({ have, confirmed, required, past, mode: "plan" });
  const R = (confirmed: number, required: number, past = false) => boardCellOf({ have: confirmed + 3, confirmed, required, past, mode: "roster" });
  check("sp(9-1) ★便 4 の 1-3・1-4（見本 v8）シフト作成のマス: 数は「配置／必要」・下書きと一部確定は青・確定は緑・不足は赤「あと2」・未定（0 人）・必要の無い日は人数だけ・過ぎた日は灰（足りない字は出さない）", P(4, 0, 4).tone === "draft" && P(4, 0, 4).word === "下書き" && P(4, 0, 4).count === "4/4" && P(4, 2, 4).word === "一部確定" && P(4, 2, 4).narrow === "一部" && P(5, 5, 4).tone === "fixed" && P(2, 2, 4).tone === "short" && P(2, 2, 4).word === "あと2" && P(0, 0, 4).tone === "undecided" && P(0, 0, 4).word === "未定" && P(3, 0, 0).count === "3" && P(3, 0, 0).unit && P(0, 0, 0).word === null && P(2, 2, 4, true).past && P(2, 2, 4, true).word === "確定" && P(0, 0, 4, true).word === null, JSON.stringify([P(4, 2, 4), P(2, 2, 4, true)]));
  check("sp(9-2) ★便 4 の 3-2・3-3（見本 v10）確定シフトのマス: 確定した人数だけで見る（下書きは数えない）・過ぎた日も同じ色・凡例は 7 つ／5 つ", R(2, 4).count === "2/4" && R(2, 4).tone === "short" && R(2, 4, true).tone === "short" && R(2, 4, true).word === "あと2" && !R(2, 4, true).past && R(4, 4, true).tone === "fixed" && R(0, 4).tone === "undecided" && PLAN_LEGEND.length === 7 && ROSTER_LEGEND.length === 5, JSON.stringify([R(2, 4, true)]));
  const N7 = (n: number) => [0, 1, 2, 3, 4, 5, 6].map((dow) => ({ dow, required: n }));
  check("sp(9-8) ★便 4 の 1-7・2・3-5: 「1 日あたり N 人」は営業の曜日ぜんぶが同じ時だけ・名前の下の字 3 つ・人ごとの日（週は月曜から・3 日ずつ・月の中だけ・月をまたぐ送り）・この月の確定の枠と時間",
    needsUniformOf(N7(4), new Set()) === 4 && needsUniformOf([...N7(4).slice(0, 6), { dow: 6, required: 5 }], new Set()) === null && needsUniformOf([...N7(4).slice(0, 6), { dow: 6, required: 5 }], new Set([6])) === 4 && needsUniformOf(N7(4).slice(1), new Set()) === null && needsUniformOf([], new Set()) === null
    && attendNormOf(14, 14).norm === "done" && attendNormOf(12, 14).norm === "left" && attendNormOf(12, 14).left === 2 && attendNormOf(14, null).norm === "none" && attendNormOf(14, null).days === "出勤 14 日"
    && JSON.stringify(rosterDaysOf("2026-12-23", 7)) === JSON.stringify(["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]) && rosterDaysOf("2026-12-01", 7).length === 6 && JSON.stringify(rosterDaysOf("2026-12-05", 3)) === JSON.stringify(["2026-12-04", "2026-12-05", "2026-12-06"]) && rosterDaysOf("2026-12-31", 3).length === 1
    && rosterStepOf(["2026-12-28", "2026-12-31"], 1) === "2027-01-01" && rosterStepOf(["2026-12-01"], -1) === "2026-11-30"
    && JSON.stringify(rosterSumOf([{ start_hm: "20:00", end_hm: "25:00" }, { start_hm: "21:00", end_hm: "24:00" }], (a, b) => (Number(b.slice(0, 2)) - Number(a.slice(0, 2))) * 60)) === JSON.stringify({ n: 2, hours: 8 }));
  check("sp(9-3) 時間帯別: 開始 20:30→21時前・21:00／21:45→21時台・22:00／25:00（翌 1 時）→22時以降・時刻なし→null・帯は 3 つ", planBandOf("20:30") === "pre21" && planBandOf("21:00") === "h21" && planBandOf("21:45") === "h21" && planBandOf("22:00") === "post22" && planBandOf("01:00") === "post22" && planBandOf("25:00") === "post22" && planBandOf(null) === null && JSON.stringify(PLAN_BANDS.map((x) => x[1])) === JSON.stringify(["21時前", "21時台", "22時以降"]));
  const pmc = src("components/nox/shift-cal-cell.tsx");
  check("sp(9-4) 休みの日のマス（決め 7・★便 4）: 休みの日は字だけ（臨時休業＝休業・定休日＝定休）・確定シフトで人が入っていれば赤の人数・今日は「今日」の字", pmc.includes("if (closed) return (") && pmc.includes('data-pmc-closed="1"') && pmc.includes('{closedLabel ?? "休業"}') && (sb.match(/closed=\{isClosedDay\(ymd\)\} closedLabel=\{specialOf\(ymd\) === "closed" \? "休業" : "定休"\}/g) ?? []).length === 2 && pmc.includes('data-pmc-today="1">今日</small>}'));
}

// (9b) ★便 3（相談役 12/21 夜の 9）: 390・430 の上の段を低く・［今週］を週の送りの行に・短い週の字・時間帯の見出しを割らない・「今日」の字は狭い幅で出さない・上のタブは等分・「OK」「多い +N」は緑。
//   逆テスト（手動・1 回）: planWeekRangeShortDowTextOf の月が同じ時の省きを外す→sp(9-5) 赤。
{
  const gcss9 = src("app/globals.css");
  check("sp(9-5) 短い週の字＝「12/21（月）〜27（日）」・月が替わる時は「12/28（月）〜1/3（日）」・390／430 は［今週］を週の送りの行に（上の段の右は隠す）・字 14 以上・高さ 44", planWeekRangeShortDowTextOf(["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]) === "12/21（月）〜27（日）" && planWeekRangeShortDowTextOf(["2026-12-28", "2027-01-03"]) === "12/28（月）〜1/3（日）"
    && !pb.includes("nox-p6-right") && gcss9.includes(".nox-scal-nav button { min-height: 44px;") && gcss9.includes("@media (max-width: 767px) { .nox-scal-nav button { padding: 0 6px; font-size: 14px; }") /* ★上の段の便（相談役 12/23）: 週の行は 1 行・右に今週と次週 */ && pb.includes(".nox-p6-legend [data-plan-legend-badge], .nox-p6-legend [data-plan-legend-wish] { white-space: nowrap; }") && pb.includes(".nox-p6-views > button { min-height: 44px;"));
  check("sp(9-6) 時間帯の見出しは言葉の途中で割らない（nowrap・390／430 は字 16）・「今日」の字は 767 以下で出さない（青の枠だけ）・シフトの上のタブは 767 以下で等分（字 14）", pb.includes('className="nox-p6-band-w" style={{ display: "block", fontSize: 18, fontWeight: 800, whiteSpace: "nowrap" }}') && pb.includes(".nox-p6-band-w { font-size: 16px !important; }")
    && gcss9.includes(".nox-pmc .nox-pmc-today, .nox-pmc .nox-pmc-p, .nox-pmc .nox-pmc-y { display: none; }") && gcss9.includes(".nox-subnav.nox-subnav--eq { display: grid; grid-template-columns: repeat(var(--subnav-n, 4), minmax(max-content, 1fr));") && gcss9.includes(".nox-subnav.nox-subnav--eq button { min-width: 0; font-size: 14px;") && sb.includes('<nav className="nox-subnav nox-subnav--eq nox-shift-utabs"'));
  check("sp(9-7) ★相談役 12/23 朝の 2: 札が入らない幅（並び 840 未満・今日の下書き 1064 未満・今日の不足 980 未満）は札を出さず字だけ・分け目はマスの並びの幅・追加の窓の丸い印は 14", gcss9.includes("container: pmcgrid / inline-size;") && ["839px) {", "1063px) {", "979px) {"].every((x) => gcss9.includes("@container pmcgrid (max-width: " + x)) && gcss9.includes("[data-day-draft-win] .nox-ava2 { font-size: 14px; }"));
}

// (9c) ★0358（相談役 12/21 夜の 2）: 印のある日の採用の断り（marked day）と duplicate の字
{
  check("sp(9-7) 採用の断りの字＝marked day は『外した』か『相談』の印の字（rpc-err と shift-board の両方）・duplicate はシフトがもうある日の字（WISH_DUP_JA）", rpcErrJa("marked day") === v6x.WISH_MARKED_JA && v6x.WISH_MARKED_JA === "この日は『外した』か『相談』の印があります。シフト作成の表で直してから採用してください" && sb.includes('if (msg.includes("marked day")) return WISH_MARKED_JA;') && sb.includes("return WISH_DUP_JA;") && v6x.WISH_DUP_JA.startsWith("この日はもうシフトがあります（下書きか確定）。"));
}

// (9d) ★便 E（相談役 12/22 1 時台）: 確定シフトのカレンダー＝月曜はじまり・今日の枠は青・確定人時を 1 行
{
  const gcssE = src("app/globals.css");
  check("sp(e-1) ★便 E → 便 4 の 3-4: 確定シフトのカレンダーは月曜はじまり・今日の枠は青・この月の確定 N 枠・N 時間（前の帯と同じ計算）は月の送りの行の右・3 つの見方の時刻は planTimeOf（25:00 の形）・印刷は前の表のまま",
    sb.includes('data-roster-cal="1"') && sb.includes("mondayCalCellsOf(month, monthDays)") && gcssE.includes(".nox-pmc.today { outline: 2px solid #4c93ff;") && sb.includes("rosterSumOf(rosterRows, spanMinutes)") && sb.includes('data-roster-sum="1">この月の確定')
    && sb.includes("time: planTimeOf(x.start_hm, x.end_hm)") && sb.includes('<span className="tm num">{planTimeOf(s.start_hm, s.end_hm)}') && sb.includes('data-roster-staff-print="1">{staffMatrixJsx}') && sb.includes('className="nox-tablewrap nox-print-only"'));
}

if (fails.length) { console.error(`✗ verify:nox-shift-plan 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-shift-plan OK (${pass} checks)`);
