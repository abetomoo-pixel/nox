/*
 * verify:nox-shift-plan — ★まとめて入れて外す（相談役 12/17 18:11 の 3・紙 A＝S2/当てる形_まとめて入れて外す_1217.md と足し 1〜5）。DB 不触・env 不要。
 *  (1) 純関数（lib/nox/shift/plan.ts）: マスの状態（下書き／確定／× シフトなし／相談／本人の確認待ち／空）・上の段の本人の希望・人数と「あと N 人／充足」・
 *      確定に入れる行（下書きと ask_in・相談と確認待ちは入れない）・見送りにする希望・入口の 2 つの対象と入れる日（入れない日 5 つ）と時刻の順・週。
 *  (2) 画面の形（plan-board.tsx・plan-data.ts・shift-board.tsx）: 2 つの帯・押した時に保存・使う RPC・下の帯の字・［直す］・390 のカード・印刷の入口。
 *  使い方: npm run verify:nox-shift-plan
 */
import fs from "node:fs";
import path from "node:path";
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
const pd = src("app/(manage)/shift/plan-data.ts");
const sb = src("app/(manage)/shift/shift-board.tsx");
const pl = src("lib/nox/shift/plan.ts");
check("sp(3-1) ② は 2 つの帯（見出し全体がボタン・用途の 1 行・開く／閉じる）・シフト配置も確定シフトも開いて始まる（★便 12：確定シフトも開く）", sb.includes('data-shift-band="place"') && sb.includes('data-shift-band="fix"')
  && sb.includes("希望を見ながら、出勤・休みを調整") && sb.includes("決まったシフトを見る・直す") && sb.includes("useState(true);\n  const [fixOpen, setFixOpen] = useState(true);") && sb.includes('"閉じる ▴" : "開く ▾"'));
check("sp(3-2) ○×を反映の段は消した（mark-board の部品・［○×の紙を印刷］［○×を反映］のボタンが無い）", !fs.existsSync(path.join(__dirname, "..", "app/(manage)/shift/mark-board.tsx")) && !sb.includes("MarkBoard") && !sb.includes("data-shift-mark-open"));
const rpcs = [...new Set([...pb.matchAll(/supabase\.rpc\("([a-z_]+)"/g)].map((m) => m[1]))].sort();
check("sp(3-3) 使う RPC＝今ある 4 本と 0355 の 2 本だけ", JSON.stringify(rpcs) === JSON.stringify(["shift_bulk_set_daily", "shift_plan_confirm", "shift_plan_marks_set", "shift_remove", "shift_set", "shift_wish_decide"]), rpcs);
check("sp(3-4) 外す＝印を先に書いてから下書きを消す（消せない時は印を戻す）", /shift_plan_marks_set[^\n]*mark: "excluded"[\s\S]{0,200}shift_remove/.test(pb) && pb.includes("下書きが消せなかった＝印を元に戻す"));
check("sp(3-5) 確定＝62 件ずつ・本人に知らせ・外した日の希望は見送り", pb.includes("chunkOf(ids, 62)") && pb.includes("notifyConfirmed(") && pb.includes('rpc("shift_wish_decide", { p_wish_id: wid, p_accept: false })'));
check("sp(3-6) 下の帯＝数・主のボタン 1 つ（btnPrimary56）・sticky・知らせの 1 行は確かめの窓だけ（★B-6）", pb.includes("planDraftCountTextOf(confirmIds.length)") && pb.includes("...t.btnPrimary56, opacity: confirmIds.length === 0") && (pb.match(/\{PLAN_CONFIRM_NOTE\}/g) ?? []).length === 1 && pb.includes('fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 14px" }}>{PLAN_CONFIRM_NOTE}') && pb.includes('position: "sticky"'));
check("sp(3-14) ★B（相談役 12/17 20:36）: 中の番号の段が無い・前後の週は折らない・本人希望の段は同じ高さ・細い字と薄い字が無い", !pb.includes("data-plan-steps") && !pb.includes("PLAN_STEPS") && (pb.match(/data-plan-(prev|next)="1"/g) ?? []).length === 2 && /‹ 前の週/.test(pb) && pb.includes(".nox-plan-wlabel { grid-column: 1 / -1") && (pb.match(/minHeight: 40, marginBottom: 4/g) ?? []).length === 2 && !/fontWeight: [1-5]00\b/.test(pb) && !pb.includes('color: "var(--sub)"'), (pb.match(/color: "var\(--sub\)"/g) ?? []).length);
check("sp(3-7) ［直す］の窓＝時刻・相談は［出勤にする］（ask_in）", pb.includes('data-plan-edit-in="1">出勤にする') && pb.includes('mark: "ask_in"'));
check("sp(3-8) 390＝7 日のチップとカード・1280＝表（同じ列の幅 108／118）", pb.includes("data-plan-chip") && pb.includes("data-plan-card") && pb.includes("width: 108 + 118 * 7") && pb.includes("@media (max-width: 899px)"));
check("sp(3-9) 印刷は小さい［この週を印刷］1 つ（紙の頁は残す）", (pb.match(/data-plan-print/g) ?? []).length === 1 && pb.includes("markPrintHrefOf(days[0], days[6], true, true)"));
check("sp(3-10) 入口の 2 つは主のボタンの色（btnGold＝--primary-fill）・人の一覧（全員にチェック）", pb.includes("data-plan-entry={k}") && pb.includes("...t.btnGold, fontSize: 16") && pb.includes('type="checkbox" checked={!entryOff.has(p.id)}'));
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
check("sp(5-1) 確定の［直す］は今日（営業日）から先だけ・過ぎた日は出さない", placeFixedEditableOf("2026-12-19", "2026-12-19") && placeFixedEditableOf("2026-12-20", "2026-12-19") && !placeFixedEditableOf("2026-12-18", "2026-12-19")
  && pb.includes('(c.state === "fixed" && placeFixedEditableOf(c.date, bizToday))'));
check("sp(5-2) 保存で確定が下書きに落ちない（確定は confirmed のまま時刻だけ）", planEditStatusOf("fixed") === "confirmed" && planEditStatusOf("proposed") === "proposed" && planEditStatusOf("draft") === "planned" && planEditStatusOf("ask") === "planned"
  && pb.includes("const status = planEditStatusOf(edit.state);") && !pb.includes('const status = edit.state === "proposed" ? "proposed" : "planned";'));
{ const rm = /async function removeFixed\(\) \{([\s\S]*?)\n  \}/.exec(pb)?.[1] ?? "";
  check("sp(5-3) 確定を外す道＝shift_remove だけ（外した印を書かない＝'confirmed day' に当たらない）・本人に 1 通・勤怠は書かない", rm.includes('rpc("shift_remove"') && !rm.includes("shift_plan_marks_set") && !rm.includes("attendance") && rm.includes('kind: "shift_removed"')); }
check("sp(5-4) 勤怠の記録がある日・出勤の打刻がある日は［シフトから外す］を出さず訳を 1 行（16px）", fixedRemoveBlockOf(true, false) === FIXED_NO_REMOVE_ATT && fixedRemoveBlockOf(true, true) === FIXED_NO_REMOVE_ATT && fixedRemoveBlockOf(false, true) === FIXED_NO_REMOVE_PUNCH && fixedRemoveBlockOf(false, false) === null
  && FIXED_NO_REMOVE_ATT === "勤怠の記録（遅刻・欠勤の連絡など）があるので外せません。" && FIXED_NO_REMOVE_PUNCH === "出勤の打刻があるので外せません。終わりの時刻は直せます。"
  && pb.includes('data-plan-fixed-block="1"') && pb.includes('fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: 0 }} data-plan-fixed-block'));
check("sp(5-5) 確定の窓：［シフトから外す］は赤い枠・確かめの窓（○○ さんの M/D のシフトを外します。本人に知らせます。）", pb.includes('border: "2px solid var(--bad)", color: "var(--bad)" }} data-plan-fixed-remove="1">シフトから外す') && pl.includes("のシフトを外します。本人に知らせます。") && pb.includes("data-plan-fixed-ask"));
check("sp(5-6) 確定のマスは灰の枠・薄くしない（opacity 1）・時刻を直したら本人に 1 通（shift_changed）", pb.includes('fixed: { bd: "#a8a49a"') && pb.includes('...(c.state === "fixed" ? { opacity: 1 } : {})') && pb.includes('kind: "shift_changed"'));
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

if (fails.length) { console.error(`✗ verify:nox-shift-plan 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-shift-plan OK (${pass} checks)`);
