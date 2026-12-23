/*
 * verify:nox-day-win — ★日の窓の便（相談役 12/22 夕の 5〜9・見本＝日の窓 v2・マスの窓 v13・週 v12）。DB 不触・env 不要。
 *  (1) 純関数（lib/nox/shift/plan-day.ts）: 日ごとの確定の出し方・範囲の枠・知らせる人数・幅の分かれ目・札・時刻の字・日の窓の並びと数・追加の候補。
 *  (2) 書き込みの順（plan-ops.ts を偽の client で流す）: 下書きを外す（印→消す→だめなら印を戻す）・確定を外す（消す→印→知らせ）・確定（62 件ずつ・途中で止まったら見送りを書かない）。
 *  (3) 画面の形: 確かめの窓は選んだ日だけ・過ぎた日の確定は開かない・人がいる日の臨時休業は押せない・追加は下書き・閲覧だけの人に押す物を出さない。
 *  使い方: npm run verify:nox-day-win
 */
import fs from "node:fs";
import path from "node:path";
import * as d from "../lib/nox/shift/plan-day";
import { PLAN_BADGE } from "../lib/nox/shift/plan-v6";
import type { PlanCell, PlanShiftRow, PlanWishRow } from "../lib/nox/shift/plan";
import { cutDraft, cutFixed, confirmShifts, putDraft, saveSpan, clearCutMarks, confirmDraftOne, confirmErrJa, readConfirmTargets, readOpenShift, wishDayTaken } from "../app/(manage)/shift/plan-ops";
import * as wl from "../lib/nox/shift/wish-list";

let pass = 0; const fails: string[] = [];
const check = (l: string, ok: boolean, x?: unknown) => { if (ok) pass++; else fails.push(l + (x !== undefined ? ": " + JSON.stringify(x) : "")); };
const src = (p: string) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const J = JSON.stringify;
const D = "2026-12-23";
const cell = (castId: string, state: PlanCell["state"], x: Partial<PlanCell> = {}): PlanCell => ({ castId, date: D, state, shiftId: state === "empty" || state === "excluded" ? null : `s-${castId}`, mark: null, wish: null, start: state === "empty" ? null : "20:00", end: state === "empty" ? null : "25:00", ...x }) as PlanCell;
const wish = (cast_id: string, x: Partial<PlanWishRow> = {}): PlanWishRow => ({ id: `w-${cast_id}`, cast_id, date: D, start_hm: "20:00", end_hm: "25:00", status: "pending", kind: "work", ...x });

// ── (1) 純関数 ──
check("dw(1-1) この日を確定＝下書きがある日だけ・数は下書きの枠", J(d.planDayConfirmOf([cell("a", "draft"), cell("b", "fixed")], [], D, false)) === J({ kind: "confirm", n: 1 }));
check("dw(1-2) 全部確定＝確定済み・相談や確認待ちが残る日と、だれもいない日は何も出さない", d.planDayConfirmOf([cell("a", "fixed")], [], D, false).kind === "done" && d.planDayConfirmOf([cell("a", "fixed"), cell("b", "ask")], [], D, false).kind === "none" && d.planDayConfirmOf([cell("a", "fixed"), cell("b", "proposed")], [], D, false).kind === "none" && d.planDayConfirmOf([cell("a", "empty")], [], D, false).kind === "none");
check("dw(1-3) 下書きが無く希望だけ残る＝希望 N 件・休み希望と決めた希望と枠のある人は数えない", J(d.planDayConfirmOf([cell("a", "empty"), cell("b", "empty"), cell("c", "fixed"), cell("e", "empty")], [wish("a"), wish("b", { kind: "off" }), wish("c"), wish("e", { status: "rejected" })], D, false)) === J({ kind: "wish", n: 1 }));
check("dw(1-4) 休業の日は何も出さない（下書きが残っていても）", d.planDayConfirmOf([cell("a", "draft")], [wish("b")], D, true).kind === "none");
check("dw(1-5) 確定に入れる枠＝選んだ日だけ・日付の順・知らせる人は 1 人 1 回", J(d.planConfirmIdsForDaysOf([cell("a", "draft", { date: "2026-12-25", shiftId: "s2" }), cell("a", "draft", { shiftId: "s1" }), cell("b", "draft", { date: "2026-12-24", shiftId: "s9" })], new Set([D, "2026-12-25"]))) === J(["s1", "s2"])
  && d.planNotifyCountOf(["s1", "s2"], [{ id: "s1", cast_id: "a" }, { id: "s2", cast_id: "a" }, { id: "s3", cast_id: "b" }] as PlanShiftRow[]) === 1 && d.planNotifyTextOf(3) === "確定すると、3 人に知らせます。");
check("dw(1-6) 幅＝767 まで横送り・768 から横送りなし・箱 1250 からボタンは 1 行", d.planFitOf(767, 700) === "scroll" && d.planFitOf(768, 1300) === "wide" && d.planFitOf(768, 1249) === "dense" && d.planFitOf(1280, 1000) === "dense" && d.planDenseNameWOf(726) === 104 && d.planDenseNameWOf(1000) === 150);
check("dw(1-7) 札＝表では確認待ち・日の窓では下書き・空きは札なし", d.cellTagOf("proposed", false)?.word === "確認待ち" && d.cellTagOf("proposed", true)?.word === "下書き" && d.cellTagOf("excluded", true)?.word === "外した" && d.cellTagOf("fixed", true)?.word === "✓ 確定" && d.cellTagOf("empty", true) === null);
check("dw(1-8) 翌日の字と時刻の確かめ", d.nextDayNoteOf("26:00") === "26:00 は翌日の午前 2 時です。" && d.nextDayNoteOf("24:30") === "24:30 は翌日の午前 0 時 30 分です。" && d.nextDayNoteOf("37:00") === "37:00 は翌日の午後 1 時です。" && d.nextDayNoteOf("23:30") === null && d.spanErrOf("20:00", "20:00") === d.SPAN_ERR && d.spanErrOf("20:00", "19:00", true) === null && d.spanErrOf("20:00", "26:00") === null);
{ const nm = (id: string) => id; const rows = d.dayRowsOf([cell("b", "draft"), cell("a", "fixed"), cell("c", "excluded", { start: "19:00" }), cell("e", "empty"), cell("f", "ask", { start: "21:00" })], D, nm);
  check("dw(1-9) 日の窓の並び＝早い順（同じなら名前の順）・空きは出さない・頭の数に外した人を入れない・相談は下書き", J(rows.map((r) => r.castId)) === J(["c", "a", "b", "f"]) && J(d.dayCountsOf(rows)) === J({ have: 3, fixed: 1, draft: 2 }) && d.dayHeadTextOf(3, 5) === "3 / 5人" && d.dayHeadTextOf(3, null) === "3人"); }
{ const p = (castId: string, x: Partial<d.DayPick> = {}): d.DayPick => ({ castId, name: castId, wish: null, why: null, ask: false, span: { start: "19:00", end: "24:00" }, ...x });
  const l = [p("u", { why: "unavail" }), p("o", { why: "off" }), p("n"), p("q", { ask: true }), p("w", { wish: { start: "20:00", end: "25:00" } })];
  check("dw(1-10) 追加の候補＝希望 → ほか → 相談 → 休み希望・不可 → 出勤不可・名前で絞る", J(d.dayPicksSortOf(l).map((x) => x.castId)) === J(["w", "n", "q", "o", "u"]) && d.dayPicksSortOf(l, "o").length === 1);
  check("dw(1-11) 時刻＝1 人はその人・2 人以上は共通・赤い字は 2 人以上なら名前つき・ボタンの字", d.dayPickTimesOf([l[2]], { start: "20:00", end: "26:00" }).start === "19:00" && d.dayPickTimesOf(l, { start: "20:00", end: "26:00" }).start === "20:00" && d.dayPickWarnOf([l[1]]) === "休み希望の日です" && d.dayPickWarnOf([l[1], l[2]]) === "休み希望の日です（o）" && d.dayPickWarnOf([l[2]]) === null && d.dayAddButtonOf(2) === "2枠を下書きに追加");
  // ★時間帯別の［＋］（相談役 12/23 朝・朝の 2 の A と B）
  const cm = { start: "19:00", end: "25:00" }, w = p("w", { wish: { start: "21:30", end: "25:00" }, span: { start: "21:30", end: "25:00" } });
  check("dw(5-1) 時間帯の始まり＝店の始まりが中ならその時刻・外なら 20:00／21:00／22:00", J([d.dayBandOf("pre21", "19:00"), d.dayBandOf("pre21", "21:30"), d.dayBandOf("h21", "19:00"), d.dayBandOf("h21", "21:30"), d.dayBandOf("post22", "20:00"), d.dayBandOf("post22", "22:30")].map((x) => x.start)) === J(["19:00", "20:00", "21:00", "21:30", "22:00", "22:30"]));
  check("dw(5-2) 希望の始まりが同じ時間帯の 1 人＝希望の時刻・違う時間帯なら時間帯の始まり＋その人の終わり・2 人以上は時間帯の始まり＋店の終わり", J(d.dayPickTimesOf([w], cm, d.dayBandOf("h21", "19:00"))) === J({ start: "21:30", end: "25:00" }) && J(d.dayPickTimesOf([w], cm, d.dayBandOf("post22", "19:00"))) === J({ start: "22:00", end: "25:00" }) && J(d.dayPickTimesOf([w, l[2]], cm, d.dayBandOf("h21", "19:00"))) === J({ start: "21:00", end: "25:00" }) && J(d.dayPickTimesOf([l[2]], cm, d.dayBandOf("post22", "19:00"))) === J({ start: "22:00", end: "24:00" }));
  check("dw(5-3) その人の終わりが始まりより前＝店の終わり・時間帯が無い時は前のまま", J(d.dayPickTimesOf([p("e", { span: { start: "19:00", end: "22:00" } })], cm, d.dayBandOf("post22", "19:00"))) === J({ start: "22:00", end: "25:00" }) && J(d.dayPickTimesOf([w], cm)) === J(w.span));
  const o = { canEdit: true, inPeriod: true, closed: false, bizToday: "2026-12-23" };
  check("dw(5-4) ［＋］が出る日＝今日から先だけ・休み・期間の外・直せない人には出さない", d.bandAddOpenOf("2026-12-23", o) && d.bandAddOpenOf("2026-12-24", o) && !d.bandAddOpenOf("2026-12-22", o) && !d.bandAddOpenOf("2026-12-24", { ...o, closed: true }) && !d.bandAddOpenOf("2026-12-24", { ...o, inPeriod: false }) && !d.bandAddOpenOf("2026-12-24", { ...o, canEdit: false })); }

// ── (2) 書き込みの順（偽の client）──
type Call = [string, Record<string, unknown>];
const fake = (fail: (n: string, a: Record<string, unknown>, i: number) => string | null = () => null, rows: unknown[] = []) => {
  const calls: Call[] = [];
  const q: Record<string, unknown> = {}; for (const k of ["select", "eq", "in", "is", "order", "limit", "maybeSingle", "single"]) q[k] = () => q; q.then = (r: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(r);
  return { calls, sb: { rpc: async (n: string, a: Record<string, unknown>) => { const i = calls.push([n, a]) - 1; const e = fail(n, a, i); return { data: null, error: e ? { message: e } : null }; }, from: () => q, auth: { getSession: async () => ({ data: { session: null } }) } } as never };
};
const shiftCalls = (c: Call[]) => c.filter(([n]) => n.startsWith("shift_"));
const item = (c: Call) => (c[1].p_items as { mark: string | null }[])[0].mark;
(async () => {
  { const f = fake(); const e = await cutDraft(f.sb, cell("a", "draft")); const c = shiftCalls(f.calls); check("dw(2-1) 下書きを外す＝「外した」の印 → 消す", e === null && J(c.map((x) => x[0])) === J(["shift_plan_marks_set", "shift_remove"]) && item(c[0]) === "excluded"); }
  { const f = fake((n) => (n === "shift_remove" ? "x" : null)); const e = await cutDraft(f.sb, cell("a", "ask", { mark: { cast_id: "a", date: D, mark: "ask", origin: "pattern", start_hm: "20:00", end_hm: "25:00" } })); const c = shiftCalls(f.calls); check("dw(2-2) 消せない時は印を元（相談）に戻す", e !== null && c.length === 3 && item(c[2]) === "ask"); }
  { const f = fake(); const s = { shiftId: "s1", castId: "a", date: D, start: "20:00", end: "25:00", origin: "pattern" as const }; const r = await cutFixed(f.sb, s); const c = shiftCalls(f.calls); check("dw(2-3) 確定を外す＝消す → 印（先に印は 'confirmed day'）", r.err === null && !r.markLost && J(c.map((x) => x[0])) === J(["shift_remove", "shift_plan_marks_set"]) && item(c[1]) === "excluded");
    const g = fake((n) => (n === "shift_remove" ? "has punch" : null)); const r2 = await cutFixed(g.sb, s); check("dw(2-4) 打刻がある確定は外せない＝印も書かない", (r2.err ?? "").includes("出勤の打刻") && shiftCalls(g.calls).length === 1);
    const h = fake((n) => (n === "shift_plan_marks_set" ? "x" : null)); check("dw(2-5) 印だけ書けない時は、外れた事と印が無い事を分けて返す", J(await cutFixed(h.sb, s)) === J({ err: null, markLost: true })); }
  { const f = fake(); await putDraft(f.sb, cell("a", "excluded"), "20:00", "25:00"); await putDraft(f.sb, cell("b", "empty"), "20:00", "25:00"); const c = shiftCalls(f.calls); check("dw(2-6) 下書きに戻す＝planned で入れてから印を消す・空きは印を触らない", J(c.map((x) => x[0])) === J(["shift_set", "shift_plan_marks_set", "shift_set"]) && c[0][1].p_status === "planned" && item(c[1]) === null); }
  { const f = fake(); await saveSpan(f.sb, cell("a", "fixed"), "20:00", "25:00"); check("dw(2-7) 時刻が同じなら書かない・確定は確定のまま", shiftCalls(f.calls).length === 0); await saveSpan(f.sb, cell("a", "fixed"), "21:00", "25:00"); check("dw(2-8) 確定の時刻を直しても confirmed", shiftCalls(f.calls)[0][1].p_status === "confirmed"); }
  { const ids = Array.from({ length: 130 }, (_, i) => `i${i}`); let k = 0; const f = fake((n) => (n === "shift_plan_confirm" && ++k === 2 ? "marked rows: 1" : null)); const r = await confirmShifts(f.sb, ids, [], ["w1"]); const c = shiftCalls(f.calls); check("dw(2-9) 確定は 62 件ずつ・途中で止まったらできた数を返し、見送りは書かない", r.done === 62 && !!r.stop && c.length === 2 && !c.some(([n]) => n === "shift_wish_decide"), [r, c.length]);
    const g = fake(); const r2 = await confirmShifts(g.sb, ids, [], ["w1"]); check("dw(2-10) 全部できたら外した日の希望を見送り（p_accept false）", r2.done === 130 && r2.stop === null && shiftCalls(g.calls).at(-1)![0] === "shift_wish_decide" && shiftCalls(g.calls).at(-1)![1].p_accept === false); }
  { const f = fake(() => null, []); await clearCutMarks(f.sb, "a", [D]); const g = fake(() => null, [{ date: D }]); await clearCutMarks(g.sb, "a", [D]); check("dw(2-11) 入れ直した日の印を消す＝印の無い日は書かない", f.calls.length === 0 && g.calls.length === 1 && item(g.calls[0]) === null); }

  // ── (3) 画面の形 ──
  const M = "app/(manage)/shift/";
  const pb = src(M + "plan-board.tsx"), dw = src(M + "day-win.tsx"), dd = src(M + "day-draft-win.tsx"), pc = src(M + "plan-confirm-win.tsx"), sb = src(M + "shift-board.tsx"), sd = src("components/nox/shift-special-day.tsx");
  check("dw(3-1) 確かめの窓＝見送る希望も選んだ日だけに絞る", pc.includes("planRejectWishIdsOf(cells.filter((c) => daySet.has(c.date)), wishes)"));
  check("dw(3-2) 日の窓・表の書き込みは plan-ops の 1 本（窓に rpc を直に書かない）", !/\.rpc\(/.test(dw) && !/\.rpc\(/.test(dd) && !/\.rpc\(/.test(pc));
  check("dw(3-3) 閲覧だけの人には追加・編集・確定を出さない・過ぎた日の確定は編集を出さない", dw.includes("{canEdit && !past && <button type=\"button\" disabled={!data") && dw.includes("const past = date < bizToday;") && dw.includes("const editable = (r: DayRow) => !past && canEdit && !closedWord && (r.state !== \"fixed\" || placeFixedEditableOf(r.date, bizToday));") && dw.includes("{canEdit && v.kind !== \"none\" && ("));
  check("dw(3-4) 予想人件費は見てよい人だけ・式は forecastDay のまま", dw.includes("canSeeLabor && data && !closedWord") && dw.includes("forecastDay("));
  check("dw(3-5) 日の窓からの追加は下書き（putDraft）・確定シフトと今日の追加は前のまま（day-add-panel）", dd.includes("putDraft(sb") && sb.split("<DayAddPanel ").length === 4);
  check("dw(3-6) 臨時休業＝配置が残る日は押せない（先に外してもらう字）・0 人なら確かめてから", sd.includes("disabled={busy || shiftCount > 0}") && sd.includes("配置が残っている日は、先に各キャストの編集から配置を外してください。") && sd.includes("を臨時休業にしますか？`}"));
  check("dw(3-6b) 臨時休業の日の窓＝「臨時休業」の字は題の下の見出しの 1 つだけ（相談役 12/23 朝の 3）", sd.includes("{label && (!fold || special?.kind === \"open\")") && dw.includes("data-day-win-closed={closedWord}"));
  check("dw(3-6c) 定休日の日の窓も「定休日」の字は見出しの 1 つだけ・見出しの字は dayClosedWordOf の 1 本（相談役 12/23 朝の 4）", dw.includes("{closedWord}</p>") && (dw.match(/\{closedWord\}<\/p>/g) ?? []).length === 1 && !dw.includes(">定休日<") && !dw.includes(">臨時休業<"));
  check("dw(3-6d) 「この日の必要人数」の題は日の窓の畳みの見出しの 1 つだけ（箱の中には出さない・「この日だけ」の札は残す）", dw.includes("title={`この日の必要人数　${needText}`}") && !src(M + "day-need-panel.tsx").includes(">この日の必要人数") && src(M + "day-need-panel.tsx").includes("data-day-need-over="));
  check("dw(3-7) 日の窓で書いたら表も読み直す・確定シフトの日に入れ直したら外した印を消す", sb.includes("refreshKey={planTick}") && pb.includes("if (refreshKey) void reload();") && src(M + "day-add-panel.tsx").includes("await clearCutMarks(") && src(M + "shift-add-form.tsx").includes("await clearCutMarks("));
  check("dw(3-8) 「＋」はすぐ下書き・希望や出勤不可の登録がある空きは窓", pb.includes('if (c.state === "empty" && !c.wish && !unavailOf(c)) { await press(c); return; }'));
  check("dw(3-9) 360 の週の日付は［›］に触れない字の大きさ（12/22 夜の 4）・希望が未決定の字は 2 つの間だけで折れる", J(d.planDayWishTextOf(3)) === J(["希望 3 件が", "未決定"]) && J(d.planDayWishTextOf(12)) === J(["希望 12 件が", "未決定"]) && pc.includes("{a}</span><wbr />") && src("app/globals.css").includes(".nox-scal-nav > b { font-size: 16px; }"));
  check("dw(5-5) 時間帯別の［＋］＝札の下と空きのマス・日の窓と同じ窓・同じ人の一覧・下書きで入る", pb.includes("data-plan-band-add={b}") && pb.includes("<DayDraftWin date={bandAdd.date} band={bandAdd.band} picks={dayPicksOf(cells, bandAdd.date, castName, ctx)}") && dw.includes("dayPicksOf(cells, date, nameOf, ctx)") && pb.includes("枠を下書きに追加しました") && pb.indexOf("data-plan-band-chip") < pb.indexOf("data-plan-band-add"));
  // ★落とした物の 2・3・4（相談役 12/23 朝の 3・見本 v7b）
  const sa = src(M + "shift-add-form.tsx");
  check("dw(5-6) 月カレンダーで「不足の日」の日を押すと「人から」のその週へ・ほかの見方は見方を替えずに週だけ", pb.includes('setAnchor(s.date); if (isCal) setEntryView("table");') && pb.includes("if (isCal && !inPeriod(s.date)) { altViews?.openDay(s.date); return; }"));
  check("dw(5-7) 時間帯別の札に状態の字＝「人から」のマスと同じ部品（stateBadge）・札の頭・外したは時刻と同じく線を引かない字（札は inline-block）", pb.split("const stateBadge = (c: PlanCell)").length === 2 && pb.includes("const badge = stateBadge(c)") && pb.includes('{stateBadge(x)}<span style={{ display: "block", color: ink, marginTop: 2 }}>{castName(x.castId)}</span>') && pb.split("data-plan-badge={c.state}").length === 2 && J(PLAN_BADGE) === J({ draft: "下書き", fixed: "✓ 確定", excluded: "外した", ask: "相談", proposed: "確認待ち", empty: "" }));
  check("dw(5-8) 名前から入れる窓＝シフト作成からだけ下書きが初め（確定シフト・今日・勤怠からは確定）", sb.split('setAddStatus("planned")').length === 2 && sb.split('setAddStatus("confirmed")').length === 5 && /onPickCast=\{\(id\) => \{ [^\n]*?setAddStatus\("planned"\);/.test(sb) && sb.includes('const [addStatus, setAddStatus] = useState("confirmed");'));
  check("dw(5-9) 窓の中の字＝下書きは知らせが行かない・確定は知らせが行く（選びの下と保存のボタンの上）・動きも同じ（確定の時だけ notifyConfirmed・下書きは shift_bulk_set_daily）", sa.includes('planned: "下書きで入ります。本人に知らせは行きません。「確定」を選んで保存すると、本人に知らせが行きます。本人が希望を出している日は、確定するまで本人の画面で「審査中」のままです。"') && sa.includes('confirmed: "確定で入ります。保存すると、本人に知らせが行きます。本人が希望を出している日は「採用」になります。"') && sa.includes('e.src === "edit" && e.origStatus === "confirmed") ? ADD_STATUS_FOOT_MIX') && sa.includes("data-add-status-note={fStatus}") && sa.indexOf("data-add-status-foot={fStatus}") > sa.indexOf('data-bulk-add-foot="1"') && sa.indexOf("data-add-status-foot={fStatus}") < sa.indexOf("を保存して閉じる") && sa.includes('if (selCast && savedDays.length > 0 && fStatus === "confirmed") await notifyConfirmed(') && sa.includes('const asDraft = fStatus === "planned";') && sa.includes("if (putDays.length > 0 && asDraft) {") && sa.includes("for (const [d, e] of asDraft ? [] : wishDays) {") /* ★上の段の便 C の張り替え（相談役 12/23 夜・見本「同じ日を 1 行に」） */);
  // ★日付のチェックで確定（相談役 12/22 夜の 8・Agoora の決め＝見本 NOX-select）
  check("dw(4-1) 下のボタンの字＝1 日は日付・複数は「選んだ N 日」・表の上の 1 行", d.planPickedConfirmOf(1, 3, "12/21（月）") === "12/21（月）の下書き 3枠を確定" && d.planPickedConfirmOf(3, 12, "x") === "選んだ 3 日の下書き 12枠を確定" && d.PLAN_PICK_GUIDE === "日付にチェックすると、その日の下書きをまとめて確定できます。");
  check("dw(4-2) チェックはどの幅でも・下書きのある日だけ・日付のマス全体が押せる（48）・時間帯別も同じ頭", pb.includes('const dayHead = (d: string) => canEdit && dayConfOf(d).kind === "confirm" ?') && !pb.includes("canPick") && pb.includes('role="checkbox" aria-checked={on}') && /data-plan-pick=\{d\}\s+style=\{\{ width: "100%", minHeight: 48/.test(pb) && pb.split("{dayHead(d)}").length === 2);
  check("dw(4-3) 日ごとの［この日を確定］は表から外した・日の窓の下には残る・［選択解除］も無い", !pb.includes("data-plan-day-confirm") && !pb.includes("PlanDayConfirmBtn") && !pc.includes("data-plan-day-confirm") && dw.includes("data-plan-day-confirm={date}") && dw.includes("この日を確定 {v.n}枠") && !pb.includes("選択解除</button>") && !pb.includes("日ごとの確定</span>"));
  check("dw(4-4) チェックが消える時＝週・期間・見方を替えた時・確定した後・下書きが 0 になった日", pb.includes("useEffect(() => { setPicked(new Set()); }, [days[0], period, entryView]);") && pb.includes("onDone={async (text, warn) => { setPicked(new Set()); await after(text, warn); }}") && pb.includes("new Set([...o].filter((d) => planConfirmIdsForDaysOf(cells, new Set([d])).length > 0))"));
  check("dw(4-5) 希望だけ残る日＝赤い字（枠なし・押すと希望の一覧）", pb.includes("<PlanDayNote v={dayConfOf(d)} date={d} plain past={isPast(d)} onWish={wishList ? wishList.open : null} />") && pc.includes('minHeight: 44, border: 0, borderRadius: 0, background: "transparent", color: "var(--bad)"'));
  check("dw(4-6) ［希望の一覧を見る（N件）］＝1 件からは青の塗り・0 件は青の枠・2 つのボタンの上", pb.includes("...(wishList.n > 0 ? t.btnGold : t.btnGhost)") && pb.includes("希望の一覧を見る{wishList.n > 0 ? `（${wishList.n}件）` : \"\"} ›</button>") && pb.indexOf("data-plan-wish-list=") < pb.indexOf('data-plan-entry-tools="1"') /* 見本 NOX-select: 2 つのボタンの上 */);
  check("dw(4-8) 見本 NOX-select: 青い枠の列＝チェックした日・今日は日付の上の線だけ／2 段目＝左に切り替え・右に週の送りと［今週］", pb.includes('(pickedDays.includes(d) ? ["inset 2px 0 var(--primary)"') && pb.includes("(head && (d === bizToday || pickedDays.includes(d))") && pb.indexOf('data-plan-views="1"') > 0 && pb.indexOf('data-plan-views="1"') < pb.indexOf('<ShiftCalNav kind="week"') && pb.indexOf('<ShiftCalNav kind="week"') < pb.indexOf('data-plan-view-table="1"'));
  check("dw(4-7) 上の段＝左に作成期間と必要人数・右に希望の取り込み（〜767 は縦）", pb.indexOf('data-plan-head="1"') < pb.indexOf('data-plan-period="1"') && pb.indexOf('data-plan-period="1"') < pb.indexOf("{needsBtn}") && pb.indexOf("{needsBtn}") < pb.indexOf('data-plan-wishbox="1"') && sb.split('data-shift-needs-open="1"').length === 2 && sb.indexOf("needsBtn={") < sb.indexOf('data-shift-needs-open="1"') && pb.includes(".nox-p6-set { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px;"));
  // ★上の段の便 C（相談役 12/23 夜・見本 NOX-希望の一覧_同じ日を1行に）
  {
    const w = (id: string, cast_id: string, date: string, x: Record<string, unknown> = {}) => ({ id, cast_id, date, start_hm: "20:00", end_hm: "25:00", kind: "work", ...x });
    const sh = (id: string, cast_id: string, date: string, x: Record<string, unknown> = {}) => ({ id, cast_id, date, start_hm: "20:00", end_hm: "25:00", status: "planned", wish_id: null as string | null, ...x });
    const T = "2026-12-23", F = "2026-12-28", P = "2026-12-20";
    const pend = [w("w1", "a", F), w("w2", "b", F), w("w3", "c", F, { kind: "off", start_hm: "", end_hm: "" }), w("w4", "d", P), w("w5", "e", F, { kind: "off", start_hm: "", end_hm: "" })], done = w("w6", "f", F, { start_hm: "19:00" });
    const dr = [sh("s1", "a", F, { start_hm: "21:00" }), sh("s2", "c", F), sh("s3", "f", F, { wish_id: "w6" }), sh("s4", "g", P)];
    const rows = wl.wishListRowsOf(pend, dr, [...pend, done], T), by = (c: string) => rows.find((r) => r.castId === c)!;
    check("dw(6-1) 同じ人・同じ日の希望と下書きは 1 行・未処理は下書きの無い希望だけ", rows.length === 7 && new Set(rows.map((r) => r.castId)).size === 7 && J(wl.wishOnlyOf(pend, dr).map((x) => x.id)) === J(["w2", "w4", "w5"]) && by("a").kind === "both" && by("b").kind === "wish" && by("f").kind === "draft", rows.map((r) => [r.castId, r.kind]));
    check("dw(6-2) 時刻の欄＝違えば「本人希望 → 管理側」・同じなら本人希望だけ・休みの希望の日", J(wl.wishListTimeOf(by("a"))) === J({ own: "本人希望 20:00〜25:00", off: false, store: "21:00〜25:00" }) && wl.wishListTimeOf(wl.wishListRowsOf([w("x", "a", F)], [sh("y", "a", F)], [], T)[0]).store === null && wl.wishListTimeOf(by("c")).off && wl.wishListTimeOf(by("f")).own.startsWith("本人希望 19:00") && !wl.wishListTimeOf(by("g")).own.includes("本人希望"), [wl.wishListTimeOf(by("a")), wl.wishListTimeOf(by("g"))]);
    check("dw(6-3) 札 4 つ＝審査中／審査中（下書きあり）／下書き／下書き（休み希望の日）", J(["b", "a", "f", "c"].map((c) => wl.wishListTagOf(by(c)).word)) === J(["審査中", "審査中（下書きあり）", "下書き", "下書き（休み希望の日）"]), ["b", "a", "f", "c"].map((c) => wl.wishListTagOf(by(c)).word));
    check("dw(6-4) 一括採用に入るのは、希望だけ・出勤・今日から先の行だけ", J(rows.filter(wl.wishAdoptableOf).map((r) => r.wish!.id)) === J(["w2"]));
    const cut = wl.splitConfirmOf(["s1", "s2", "s3", "zz"], [dr[0], dr[1], { ...dr[2], status: "confirmed" }], [{ cast_id: "c", date: F }]);
    check("dw(6-5) まとめて確定の仕分け＝印の日は残す・確定済みと無くなった行は除く", J(cut.go.map((x) => x.id)) === J(["s1"]) && cut.marked === 1 && cut.moved === 2, cut);
    const one = (status: string | null) => fake(() => null, (status ? sh("s1", "a", F, { status }) : null) as never);
    { const f = one("planned"); const r = await confirmDraftOne(f.sb, "s1", null); check("dw(6-6) 1 行の確定＝shift_plan_confirm だけ（shift_confirm_bulk を通さない）", r.err === null && J(shiftCalls(f.calls)) === J([["shift_plan_confirm", { p_shift_ids: ["s1"] }]]), f.calls); }
    { const f = one("planned"); const r = await confirmDraftOne(f.sb, "s1", { start: "21:00", end: "25:00" }); const c = shiftCalls(f.calls); check("dw(6-7) 調整して確定＝下書きのまま shift_set → shift_plan_confirm", r.err === null && r.timeSaved && J(c.map((x) => x[0])) === J(["shift_set", "shift_plan_confirm"]) && c[0][1].p_status === "planned" && c[0][1].p_start_hm === "21:00", c); }
    { const f = one("planned"); const r = await confirmDraftOne(f.sb, "s1", "same"); const c = shiftCalls(f.calls); check("dw(6-8) ［今日］の確定も shift_set を省かない（時刻はそのまま）", r.err === null && !r.timeSaved && J(c.map((x) => x[0])) === J(["shift_set", "shift_plan_confirm"]) && c[0][1].p_start_hm === "20:00"); }
    { const a = one("confirmed"), b = one(null); const x = await confirmDraftOne(a.sb, "s1", null), y = await readOpenShift(b.sb, "s1"); check("dw(6-9) 書く前の読み直し＝もう確定・もう無い時は書かずに断る", x.err === wl.ALREADY_FIXED_JA && a.calls.length === 0 && "err" in y && y.err === wl.DRAFT_GONE_JA && b.calls.length === 0); }
    { const f = fake((n) => (n === "shift_plan_confirm" ? "marked rows: 1" : null), sh("s1", "a", F) as never); const r = await confirmDraftOne(f.sb, "s1", null); check("dw(6-10) 印の日の断りの字・知らせは送らない", r.err === wl.WISH_LIST_MARKED_JA && !f.calls.some(([n]) => n.startsWith("notif")) && confirmErrJa("bad rows: 1").includes("競合")); }
    { const f = fake(() => null, [dr[0]]); const r = await readConfirmTargets(f.sb, ["s1"]); check("dw(6-11) まとめて確定の読み直しは書かない・採用の前の読み直しは下書きがあれば断る", "go" in r && f.calls.length === 0 && (await wishDayTaken(f.sb, "a", F)) === wl.DRAFT_EXISTS_JA && (await wishDayTaken(fake().sb, "a", F)) === null); }
    const sb2 = src("app/(manage)/shift/shift-board.tsx"), wv = src("app/(manage)/shift/wish-list-view.tsx"), saf = src("app/(manage)/shift/shift-add-form.tsx"), pcw = src("app/(manage)/shift/plan-cell-win.tsx");
    check("dw(6-12) 下書きを shift_confirm_bulk で確定する道が残っていない（［希望どおり採用］と［希望どおり一括採用］の後の 2 本だけ）", sb2.split('rpc("shift_confirm_bulk"').length === 3 && sb2.indexOf('rpc("shift_confirm_bulk"') > sb2.indexOf("async function decide(") && sb2.lastIndexOf('rpc("shift_confirm_bulk"') < sb2.indexOf("async function confirmShift("));
    check("dw(6-13) タブの赤い数・［希望の一覧を見る］・一覧の未処理が同じ数", sb2.includes('<span className="nox-tabcnt num">{openWishes.length}</span>') && sb2.includes("{ n: openWishes.length, open: openWishList }") && sb2.includes("nums={{ pending: openWishes.length, drafts: waitShifts.length,"));
    check("dw(6-14) 名前から入れる窓＝下書きは希望の日も shift_bulk_set_daily・過ぎた日の希望は入れない・理由が渡る・マスの窓も読み直す", saf.includes('entries.filter(([, e]) => e.src !== "edit").filter(([d, e]) => e.src === "new" || !(bizToday && d < bizToday)) : newDays;') && saf.includes("p_items: putDays.map(([d, e]) => ({") && saf.includes("wishEnd: w.end_hm, override };") && saf.includes("clearCutMarks(supabase, selCast.id, putDays.map(") && pcw.includes("const now = await readOpenShift(sb, id);"));
    { const css = src("app/globals.css"), at = css.indexOf("@container (min-width: 880px)"); check("dw(6-16) 一覧の表の形は箱の幅 880 から（768 では名前と札が割れるためカードの形）・列は行ごとにずれない幅", css.includes(".nox-wl { container-type: inline-size; }") && at > 0 && css.indexOf(".nox-wl-head, .nox-wl-row { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.5fr) 184px 300px;") > at); }
    check("dw(6-15) 青い塗りは［希望どおり一括採用］と選んだ切り替えだけ・断りの字は一覧の中にも・行のボタンは 3 つ 1 段", wv.split('className="fill"').length === 2 && wv.includes('data-wish-list-err="1"') && wv.includes('<div className="btns b3" data-wish-ops="draft">'));
  }
  if (fails.length) { console.error(`verify:nox-day-win FAIL ${fails.length} / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
  console.log(`verify:nox-day-win OK (${pass} checks)`);
})();
