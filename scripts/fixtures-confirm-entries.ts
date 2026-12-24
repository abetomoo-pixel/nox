/**
 * fixtures-confirm-entries（上の段の便・相談役 12/23 夜「赤 3 本の張り替え」）: 店の画面でシフトを確定する入口を、1 つずつ本物のコードで動かし、本人への知らせの数を数える部品。
 *   偽の読み書き（DB・通信なし）。知らせ＝cast_notification_create（kind 'shift_added'）の呼び出し。知らせの部品（notifyConfirmed）は本物。
 */
import { evalSrc, fnTextOf, srcText } from "./fixtures-fn-src";
import * as ops from "../app/(manage)/shift/plan-ops";
import { notifyConfirmed, notifyCast, lineFailedNoteOf } from "../lib/nox/people/notify";
import { shiftProposedBody, shiftChangedBody, notifRefOf } from "../lib/nox/people/notify-text";
import { chunkOf } from "../lib/nox/shift/gap";
import { markedAskTextOf, markedLeftTextOf, splitMarkedOf } from "../lib/nox/shift/wish-list";
import { normalizeHHMM } from "../lib/nox/time/hhmm";

const S = "app/(manage)/shift/";
export const BOARD = S + "shift-board.tsx", OPS = S + "plan-ops.ts", CELL = S + "plan-cell-win.tsx", DAY = S + "day-add-panel.tsx", FORM = S + "shift-add-form.tsx";
type Row = Record<string, unknown>;
export type Notice = { cast: string; kind: string; body: string };
export type Run = { notices: Notice[]; rpcs: string[]; writes: string[]; msg: string; asked: string[]; adopted: string[] };
const D = "2026-12-29", D2 = "2026-12-30";
const sh = (id: string, cast: string, date: string): Row => ({ id, cast_id: cast, date, start_hm: "20:00", end_hm: "25:00", status: "planned", wish_id: null });
const wi = (id: string, cast: string, date: string): Row => ({ id, cast_id: cast, date, start_hm: "20:00", end_hm: "25:00", status: "pending", kind: "work" });

function db(tables: Record<string, Row[]>, failOn: string | null, markedLate: string | null = null) {
  const calls: { n: string; a: Row }[] = []; let made = 0;
  const from = (t: string) => {
    let rows = [...(tables[t] ?? [])], single = false; const q: Record<string, unknown> = {};
    for (const k of ["select", "order", "limit"]) q[k] = () => q;
    q.eq = (c: string, v: unknown) => { rows = rows.filter((r) => r[c] === v); return q; };
    q.in = (c: string, v: unknown[]) => { rows = rows.filter((r) => v.includes(r[c])); return q; };
    q.maybeSingle = () => { single = true; return q; };
    q.then = (ok: (v: unknown) => unknown, ng: (e: unknown) => unknown) => Promise.resolve({ data: single ? rows[0] ?? null : rows, error: null }).then(ok, ng);
    return q;
  };
  const rpc = async (n: string, a: Row) => {
    calls.push({ n, a });
    if (n === "shift_wish_decide" && a.p_wish_id === markedLate) return { data: null, error: { message: "marked day" } };
    if (n === failOn) return { data: null, error: { message: "concurrent change" } };
    if (n === "shift_confirm_bulk") return { data: (a.p_shift_ids as string[]).length, error: null };
    return { data: n === "shift_wish_decide" || (n === "shift_set" && a.p_id === null) ? `new${++made}` : n === "cast_notification_create" ? "n1" : null, error: null };
  };
  return { calls, sb: { from, rpc } };
}
const settle = async () => { for (let i = 0; i < 30; i++) await new Promise<void>((r) => setImmediate(r)); };

/** 前の 7 か所と、ほかの入口。name＝画面の字の名前・file／fn＝入口の関数・via＝知らせを呼ぶ所・commit＝確定を決める書込 */
export type Entry = { key: string; name: string; file: string; fn: string; via: "そのまま" | "まとめた部品の中"; commit: string; people: string[]; go: (f: (...a: never[]) => unknown) => unknown };
const go = (...a: unknown[]) => (f: (...x: never[]) => unknown) => f(...(a as never[]));
export const ENTRIES: readonly Entry[] = [
  { key: "adopt", name: "希望どおり採用", file: BOARD, fn: "decide", via: "そのまま", commit: "shift_confirm_bulk", people: ["a"], go: go(wi("w1", "a", D), true) },
  { key: "adoptAll", name: "希望どおり一括採用", file: BOARD, fn: "approveAllWishes", via: "そのまま", commit: "shift_confirm_bulk", people: ["a", "b"], go: go([wi("w1", "a", D), wi("w2", "a", D2), wi("w3", "b", D)]) },
  { key: "today", name: "［今日］の確定（代行確定）", file: BOARD, fn: "confirmShift", via: "まとめた部品の中", commit: "shift_plan_confirm", people: ["c"], go: go(sh("s1", "c", D)) },
  { key: "adjust", name: "下書きを調整して確定", file: BOARD, fn: "adjustShift", via: "まとめた部品の中", commit: "shift_plan_confirm", people: ["c"], go: go("confirm") },
  { key: "adjustWish", name: "希望を調整して確定", file: BOARD, fn: "adjustWish", via: "そのまま", commit: "shift_set", people: ["a"], go: go(false) },
  { key: "bulk", name: "下書き N 件を確定", file: BOARD, fn: "confirmBulkShifts", via: "そのまま", commit: "shift_plan_confirm", people: ["c", "d"], go: go(["s1", "s2", "s3"]) },
  { key: "row", name: "一覧の行の［確定］", file: BOARD, fn: "confirmOne", via: "まとめた部品の中", commit: "shift_plan_confirm", people: ["c"], go: go("s1") },
  { key: "cell", name: "マスの窓の［確定］", file: CELL, fn: "confirmOne", via: "そのまま", commit: "shift_plan_confirm", people: ["c"], go: go() },
  { key: "planWin", name: "シフト作成の下の確定（確かめの窓）", file: OPS, fn: "confirmShifts", via: "そのまま", commit: "shift_plan_confirm", people: ["c", "d"], go: (f) => f(null as never, ["s1", "s2", "s3"] as never, [] as never, [] as never) },
  { key: "day", name: "日の窓の割り当て（採用・確定）", file: DAY, fn: "save", via: "そのまま", commit: "shift_set", people: ["a", "b"], go: go() },
  { key: "form", name: "名前から入れる窓の確定", file: FORM, fn: "save", via: "そのまま", commit: "shift_set", people: ["a"], go: go(false) },
];

/** 入口を 1 つ動かす。failOn＝その書込だけ失敗させる・cut＝知らせの行を抜いた字で動かす（検査が本当に見ているかの確かめ）・marks＝「相談」「外した」の印・markedLate＝読んだ後に印が付いて手続きが断る希望・full＝画面の一覧が 1 回に読める上限（1,000 行）まで他の希望で埋まり、押した希望が入っていない店 */
export async function runEntry(e: Entry, o: { failOn?: string; cut?: "入口" | "部品"; full?: boolean; marks?: { cast_id: string; date: string; mark: string }[]; markedLate?: string } = {}): Promise<Run> {
  const t = { shifts: [sh("s1", "c", D), sh("s2", "c", D2), sh("s3", "d", D)], shift_plan_marks: (o.marks ?? []) as Row[], casts: ["a", "b", "c", "d"].map((id) => ({ id, store_id: "st" })), stores: [{ id: "st", settings_json: {} }] };
  const { calls, sb } = db(t, o.failOn ?? null, o.markedLate ?? null);
  const asked: string[] = [], noop = () => undefined, msgs: string[] = [], setMsg = (m: unknown) => { if (typeof m === "string") msgs.push(m); };
  const text = (p: string, cut: boolean) => { const s = srcText(p); return cut ? s.replace(/\bnotifyConfirmed\(/g, "noNotice(") : s; };
  const noNotice = async () => ({ sent: 0, failed: [], lineFailed: 0 }), opened = { status: "open" }, ja = (m: string | undefined) => m ?? "";
  const opsScope: Record<string, unknown> = { ...ops, notifyConfirmed, noNotice, chunkOf, planErrJa: ja, hm5: (x: string | null) => (x ?? "").slice(0, 5) };
  const confirmDraftOne = evalSrc<(...a: unknown[]) => unknown>(fnTextOf(text(OPS, o.cut === "部品"), "confirmDraftOne"), opsScope);
  const wishes = [wi("w1", "a", D), wi("w2", "a", D2), wi("w3", "b", D)], lists = o.full ? Array.from({ length: 1000 }, (_, i) => wi(`x${i}`, "d", D2)) : wishes, cell = { castId: "c", date: D, state: "draft", shiftId: "s1", start: "20:00", end: "25:00", mark: null };
  const common = { ...ops, supabase: sb, createClient: () => sb, notifyConfirmed, noNotice, notifyCast, confirmDraftOne, lineFailedNoteOf, chunkOf, normalizeHHMM, shiftProposedBody, shiftChangedBody, notifRefOf, setMsg, rpcErrJa: ja, planErrJa: ja, bulkErrJa: ja, confirm: (q: string) => { asked.push(q); return true; }, markedLeftTextOf, markedAskTextOf, splitMarkedOf, setBusy: noop, busy: false, PROXY_CONFIRM_LABEL: "確定", HM_FORMAT_ERR: "時刻の形", bhRows: [], shiftHoursStatus: () => opened };
  const byFile: Record<string, Record<string, unknown>> = {
    [BOARD]: { wishes: lists, wishAll: lists, load: async () => undefined, setPlanTick: noop, adjTarget: sh("s1", "c", D), aStart: "21:00", aEnd: "25:00", setAdjTarget: noop, adjWish: wishes[0], wBusy: false, setWBusy: noop, wStart: "21:00", wEnd: "25:00", setAdjWish: noop },
    [CELL]: { cell, span: () => ({ st: "20:00", en: "25:00" }), run: async (f: () => Promise<{ text?: string; err?: string }>) => { const r = await f(); setMsg(r.text ?? r.err); return true; }, name: "c", day: D },
    [OPS]: opsScope,
    [DAY]: { rows: [{ castId: "a", start: "20:00", end: "25:00", needReason: false, reason: "" }, { castId: "b", start: "21:00", end: "25:00", needReason: false, reason: "" }], blocked: false, date: D, setRows: noop, onSaved: async () => undefined, setListOpen: noop },
    [FORM]: { selCast: { id: "a" }, selCount: 2, conflicts: [], hmBad: false, setToast: noop, sel: { [D]: { src: "new", start: "20:00", end: "25:00" }, [D2]: { src: "wish", wishId: "w2", wishStart: "20:00", wishEnd: "25:00", start: "20:00", end: "25:00" } }, bizToday: "2026-12-23", pastWishDays: [], pastWishSkipJa: ja, fStatus: "confirmed", SKIP_JA: {}, fmtNext: ja, existOf: () => undefined, onSaved: noop, setSel: noop, setFocusDay: noop, loadCastMonth: async () => undefined, monthStr: "2026-12", onClose: noop },
  };
  const fn = evalSrc<(...a: never[]) => unknown>(fnTextOf(text(e.file, o.cut === "入口"), e.fn), { ...common, ...byFile[e.file] });
  await e.go(e.key === "planWin" ? ((_: never, ids: never, __: never, rej: never) => (fn as (...a: unknown[]) => unknown)(sb, ids, t.shifts, rej)) as never : fn);
  await settle();
  return { notices: calls.filter((c) => c.n === "cast_notification_create").map((c) => ({ cast: String(c.a.p_cast_id), kind: String(c.a.p_kind), body: String(c.a.p_body) })), rpcs: calls.map((c) => c.n), writes: calls.filter((c) => c.n.startsWith("shift_")).map((c) => c.n), msg: msgs.at(-1) ?? "", asked, adopted: calls.filter((c) => c.n === "shift_wish_decide").map((c) => String(c.a.p_wish_id)) };
}
/** 1 人 1 通・種類は確定の知らせ・確定の書込の後 */
export const oneEach = (r: Run, people: readonly string[], commit: string): boolean =>
  JSON.stringify(r.notices.map((n) => n.cast).sort()) === JSON.stringify([...people].sort()) && r.notices.every((n) => n.kind === "shift_added") && r.rpcs.lastIndexOf(commit) >= 0 && r.rpcs.lastIndexOf(commit) < r.rpcs.indexOf("cast_notification_create");
