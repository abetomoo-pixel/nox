// ★日の窓の便（相談役 12/22 夕の 5〜9・形の正＝S2/参考_日の窓_1222/ の v2・S2/参考_シフト確定_1222/ の v12 と v13）: 日の窓・マスの窓・日ごとの確定の純関数（DB を知らない）。
//   画面＝app/(manage)/shift/ の day-win.tsx（日の窓）・day-draft-win.tsx（追加）・plan-cell-win.tsx（マスの窓）・plan-confirm-win.tsx（確かめの窓）・plan-board.tsx（表）。
import { closedEffOf, type ShiftSpecialDay } from "@/lib/nox/shift/special-day";
import { hm5, planConfirmIdsOf, planTimeOf, type PlaceState, type PlanCell, type PlanShiftRow, type PlanWishRow } from "@/lib/nox/shift/plan";

const minOf = (hm: string): number => { const [h, m] = hm.split(":").map(Number); return (h || 0) * 60 + (m || 0); };

// ═══ 日ごとの確定 ═══
/** その日の［この日を確定］の出し方。confirm＝下書きがある／wish＝下書きは無く、出勤の希望だけが未決定で残る／done＝その日は全部確定した／none＝何も出さない（だれもいない日・相談や確認待ちが残る日・休業の日） */
export type PlanDayConfirm = { kind: "confirm"; n: number } | { kind: "wish"; n: number } | { kind: "done" } | { kind: "none" };
/** まだ決めていない出勤の希望の数（その日に枠が無い人だけ＝枠がある人の希望は、その枠を確定した時に採用になる） */
export function planDayOpenWishesOf(cells: readonly PlanCell[], wishes: readonly PlanWishRow[], date: string): number {
  const free = new Set(cells.filter((c) => c.date === date && (c.state === "empty" || c.state === "excluded")).map((c) => c.castId));
  return new Set(wishes.filter((w) => w.date === date && free.has(w.cast_id) && w.status === "pending" && (w.kind ?? "work") !== "off").map((w) => w.cast_id)).size;
}
export function planDayConfirmOf(cells: readonly PlanCell[], wishes: readonly PlanWishRow[], date: string, closed: boolean): PlanDayConfirm {
  if (closed) return { kind: "none" };
  const day = cells.filter((c) => c.date === date);
  const n = planConfirmIdsOf(day).length;
  if (n > 0) return { kind: "confirm", n };
  if (day.some((c) => c.state === "ask" || c.state === "proposed")) return { kind: "none" };
  const w = planDayOpenWishesOf(cells, wishes, date);
  if (w > 0) return { kind: "wish", n: w };
  return day.some((c) => c.state === "fixed") ? { kind: "done" } : { kind: "none" };
}
/** ボタンの字（狭い列では 2 行に分ける） */
export const planDayConfirmTextOf = (n: number): readonly [string, string] => ["この日を", `確定 ${n}枠`];
export const PLAN_DAY_DONE = "✓ 確定済み";
export const planDayWishTextOf = (n: number): readonly [string, string] => n >= 10 ? [`希望 ${n} 件`, "が未決定"] : [`希望 ${n} 件が`, "未決定"]; // ★相談役 12/22 夜の 4: 2 けたは 360 の列に入らない＝折る所だけ変える（続けて読む字は同じ）

/** 選んだ日の下のボタン */
export const planPickedConfirmOf = (days: number, n: number): string => `選択した ${days} 日・${n} 枠を確定`;
export const PLAN_WEEK_DONE = "✓ この週の下書きはすべて確定済みです";
export const PLAN_PICK_GUIDE = "日付を押すと、複数の日を選んで確定できます。";

/** 確定に入れる枠（選んだ日だけ・日付の順＝62 件ずつ送って途中で止まった時に「何日まで」と言える） */
export function planConfirmIdsForDaysOf(cells: readonly PlanCell[], days: ReadonlySet<string>): string[] {
  return planConfirmIdsOf(cells.filter((c) => days.has(c.date)).sort((a, b) => a.date.localeCompare(b.date)));
}
/** 確定で知らせが届く人の数（1 回の確定で 1 人 1 通） */
export const planNotifyCountOf = (ids: readonly string[], shifts: readonly PlanShiftRow[]): number => { const s = new Set(ids); return new Set(shifts.filter((x) => s.has(x.id)).map((x) => x.cast_id)).size; };
export const planNotifyTextOf = (n: number): string => `確定すると、${n} 人に知らせます。`;

// ═══ 表の幅（7 日を横に送らずに入れるか） ═══
/** scroll＝〜767（7 日の表を横に送る・3 日が見える）／dense＝768〜で箱が狭い（名前の列を細く・ボタンは 2 行）／wide＝箱が広い（ボタンは 1 行） */
export type PlanFit = "scroll" | "dense" | "wide";
export const PLAN_WIDE_BOX = 1250; // 名前 236＋1 日 144（「この日を確定 12枠」が 1 行に入る）
export const planFitOf = (screenW: number, boxW: number): PlanFit => (screenW < 768 ? "scroll" : boxW >= PLAN_WIDE_BOX ? "wide" : "dense");
/** dense の時の名前の列（箱 726 で 1 日の列 88） */
export const planDenseNameWOf = (boxW: number): number => (boxW >= 1100 ? 200 : boxW >= 900 ? 150 : boxW >= 820 ? 120 : 104);

// ═══ マスの窓 ═══
/** 札の色の組と字（見本 v13）。確認待ちは、表では「確認待ち」・日の窓では「下書き」（相談役の決め 7） */
export const cellTagOf = (s: PlaceState, proposedAsDraft: boolean): { word: string; tone: "d" | "k" | "x" | "w" } | null =>
  s === "draft" ? { word: "下書き", tone: "d" } : s === "fixed" ? { word: "✓ 確定", tone: "k" } : s === "excluded" ? { word: "外した", tone: "x" }
    : s === "ask" ? { word: "相談", tone: "d" } : s === "proposed" ? (proposedAsDraft ? { word: "下書き", tone: "d" } : { word: "確認待ち", tone: "w" }) : null;
export const CELL_REST_NOTE = "本人は、この日を休みで出しています。";
export const CELL_CUT_NOTE = "この日は、配置から外してあります。「希望の取り込み」でも入りません。";
export const CELL_FIXED_NOTE = "確定した枠です。時刻を直す・外すと、本人に知らせます。";
export const CELL_FIXED_NOTE_NO_REMOVE = "時刻を直すと、本人に知らせます。";
/** 24 時を過ぎる終わりの注（「26:00 は翌日の午前 2 時です。」）。24 時より前なら null */
export function nextDayNoteOf(end: string | null | undefined): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(end ?? ""); if (!m) return null;
  const h = Number(m[1]); if (h < 24) return null;
  const mm = Number(m[2]);
  return `${m[1]}:${m[2]} は翌日の${h >= 36 ? "午後" : "午前"} ${h >= 36 ? h - 36 : h - 24} 時${mm ? ` ${mm} 分` : ""}です。`;
}
/** 時刻の確かめ（null＝よい）。前からの行をそのまま保存する時は断らない（unchanged） */
export const SPAN_ERR = "終了は開始より後にしてください。";
export const spanErrOf = (st: string, en: string, unchanged = false): string | null => (unchanged || minOf(en) > minOf(st) ? null : SPAN_ERR);

// ═══ 日の窓 ═══
export type DayRow = PlanCell & { state: Exclude<PlaceState, "empty"> };
/** 一覧の行（枠のある人と外した人・始まりの早い順・同じなら名前の順） */
export function dayRowsOf(cells: readonly PlanCell[], date: string, nameOf: (id: string) => string): DayRow[] {
  return cells.filter((c): c is DayRow => c.date === date && c.state !== "empty")
    .sort((a, b) => minOf(a.start ?? "47:59") - minOf(b.start ?? "47:59") || nameOf(a.castId).localeCompare(nameOf(b.castId), "ja"));
}
/** 頭の数（外した人は数えない・相談と確認待ちは下書きに入れる） */
export function dayCountsOf(rows: readonly DayRow[]): { have: number; fixed: number; draft: number } {
  const live = rows.filter((r) => r.state !== "excluded");
  const fixed = live.filter((r) => r.state === "fixed").length;
  return { have: live.length, fixed, draft: live.length - fixed };
}
export const dayHeadTextOf = (have: number, need: number | null): string => (need === null || need === 0 ? `${have}人` : `${have} / ${need}人`);
export const dayTimeTextOf = (r: PlanCell): string => planTimeOf(r.start, r.end);
/** 休みの日の字（臨時休業／定休日／null＝営業） */
export function dayClosedWordOf(date: string, closedDows: ReadonlySet<number>, specials: readonly ShiftSpecialDay[]): string | null {
  if (!closedEffOf(date, closedDows, specials)) return null;
  return specials.some((x) => x.day === date && x.kind === "closed") ? "臨時休業" : "定休日";
}

// ═══ 追加の窓（日の窓から・下書き） ═══
export type DayPickWhy = "off" | "ng" | "unavail" | null;
/** 追加の候補 1 人。why＝赤い字を出す訳（off＝休み希望／ng＝基本の働き方で不可の曜日／unavail＝出勤不可の登録＝理由が要る） */
export type DayPick = { castId: string; name: string; wish: { start: string; end: string } | null; why: DayPickWhy; ask: boolean; span: { start: string; end: string } };
const PICK_ORDER = (p: DayPick): number => (p.why === "unavail" ? 4 : p.why ? 3 : p.wish ? 0 : p.ask ? 2 : 1);
/** 並び＝希望のある人 → ほか → 相談 → 休み希望・不可（同じ組は名前の順）。名前の一部で絞る */
export const dayPicksSortOf = (ps: readonly DayPick[], q = ""): DayPick[] => ps.filter((p) => q.trim() === "" || p.name.includes(q.trim())).sort((a, b) => PICK_ORDER(a) - PICK_ORDER(b) || a.name.localeCompare(b.name, "ja"));
/** 赤い字の 1 行（選んだ人の中の、休み希望・不可の人） */
export function dayPickWarnOf(picked: readonly DayPick[]): string | null {
  const one = picked.length === 1;
  const parts: string[] = [];
  const names = (w: DayPickWhy) => picked.filter((p) => p.why === w).map((p) => p.name);
  const off = names("off"), ng = names("ng"), un = names("unavail");
  if (off.length) parts.push(one ? "休み希望の日です" : `休み希望の日です（${off.join("・")}）`);
  if (ng.length) parts.push(one ? "基本の働き方で「不可」の曜日です" : `基本の働き方で「不可」の曜日です（${ng.join("・")}）`);
  if (un.length) parts.push(one ? "出勤不可の登録がある日です" : `出勤不可の登録がある日です（${un.join("・")}）`);
  return parts.length ? parts.join("／") : null;
}
/** 時刻の欄に入れる時刻（見本 v2）: 1 人だけ選ぶとその人の時刻（希望 → 基本の働き方 → ランク → 営業時間）・2 人以上は共通の時刻（手で直したらその時刻） */
export function dayPickTimesOf(picked: readonly DayPick[], common: { start: string; end: string }): { start: string; end: string } {
  return picked.length === 1 ? picked[0].span : common;
}
export const dayAddButtonOf = (n: number): string => (n > 0 ? `${n}枠を下書きに追加` : "下書きに追加");
export { hm5 };
