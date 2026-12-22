// ★まとめて入れて外す（相談役 12/17 18:11 の 3・紙 A＝S2/当てる形_まとめて入れて外す_1217.md と足し 1〜5・見本＝S2/見本_まとめて入れて外す_1217/）
//   シフト配置の表（1 週 1 画面）の純関数。DB を知らない。画面は app/(manage)/shift/plan-board.tsx。
//   マスは上下 2 段：上＝本人の希望（出勤の希望の時刻か「休み」）・下＝店の配置（下書き／確定／× シフトなし／相談／本人の確認待ち／空）。
//   印（0355 の shift_plan_marks）：excluded＝外した跡（時刻を残す）・ask＝相談のまま（確定しない）・ask_in＝相談から出勤にした（確定に入る）。
//   入口の 2 つ：休み希望以外を全部入れる（休み希望を出した人と、基本の働き方が入っている人）／希望した日を全部入れる（出勤の希望を出した人）。
//   入れない日：定休日・休み希望の日・基本の働き方で「不可」の曜日・出勤不可の登録の日・もう行がある日（紙 A の 1-a・1-e）。
//   時刻の順：その日の出勤の希望 → 基本の働き方のその曜日 → ランクの既定 → その日の営業時間（紙 A の 1-d＝initialSpanOf と同じ順）。
import { closedEffOf, type ShiftSpecialDay } from "@/lib/nox/shift/special-day";
import { initialSpanOf, type AvailTime } from "@/lib/nox/shift/half-hour";
import { needMaxForDayOf, type NeedOverrideRow } from "@/lib/nox/shift/need-day"; // ★シフトの便 1

export type PlanShiftRow = { id: string; cast_id: string; date: string; start_hm: string; end_hm: string; status: string; wish_id?: string | null };
export type PlanWishRow = { id: string; cast_id: string; date: string; start_hm: string | null; end_hm: string | null; status: string; kind?: string | null };
export type PlanMarkKind = "excluded" | "ask" | "ask_in";
export type PlanOrigin = "off_based" | "wish_based" | "pattern";
export type PlanMarkRow = { cast_id: string; date: string; mark: PlanMarkKind; origin: PlanOrigin; start_hm: string | null; end_hm: string | null };
export type PlanAvail = "ok" | "ng" | "ask";

/** 店の配置の状態（下の段） */
export type PlaceState = "draft" | "fixed" | "excluded" | "ask" | "proposed" | "empty";
/** 画面の言葉（略字は使わない・紙 A 足し3 の 3 節の表） */
export const PLACE_WORD: Readonly<Record<PlaceState, string>> = {
  draft: "出勤（下書き）",
  fixed: "出勤（確定）",
  excluded: "× シフトなし",
  ask: "相談",
  proposed: "確認待ち", // ★B-4（相談役 12/17 20:36）: 前は「本人の確認待ち」＝マスの中で 2 行に折れた
  empty: "＋",
};
/** 押せるか（確定は押せない・定休日は画面の側で押せない） */
export const placePressableOf = (s: PlaceState): boolean => s !== "fixed";
/** ［直す］を出すか（下書き・相談・確認待ち） */
export const placeEditableOf = (s: PlaceState): boolean => s === "draft" || s === "ask" || s === "proposed";
/** ★V（相談役 12/18 15:16・15:22）: 確定のマスにも［直す］を出すか＝今日（営業日）から先だけ（過ぎた日は今のまま出さない） */
export const placeFixedEditableOf = (date: string, bizToday: string): boolean => date >= bizToday;
/** ★V: ［直す］の窓の保存で送る状態＝今の状態のまま（確定は確定のまま時刻だけ変わる・下書きに落とさない） */
export const planEditStatusOf = (s: PlaceState): "planned" | "proposed" | "confirmed" => (s === "fixed" ? "confirmed" : s === "proposed" ? "proposed" : "planned");
/** ★V（15:22 の決め 2）: 勤怠の記録がある日は［シフトから外す］を出さず、この 1 行を出す */
export const FIXED_NO_REMOVE_ATT = "勤怠の記録（遅刻・欠勤の連絡など）があるので外せません。";
/** ★V（15:22 の決め 1）: 出勤の打刻がある日（0356 の 'has punch' と同じ字） */
export const FIXED_NO_REMOVE_PUNCH = "出勤の打刻があるので外せません。終わりの時刻は直せます。";
/** ★V: 確定の窓で［シフトから外す］を出せない訳（null＝出す）。勤怠の記録が先 */
export const fixedRemoveBlockOf = (hasAttendance: boolean, hasPunchIn: boolean): string | null => (hasAttendance ? FIXED_NO_REMOVE_ATT : hasPunchIn ? FIXED_NO_REMOVE_PUNCH : null);
/** ★V: 外す時の確かめの字 */
export const fixedRemoveConfirmOf = (name: string, ymd: string): string => `${name} さんの ${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))} のシフトを外します。本人に知らせます。`;

export type PlanCell = {
  castId: string;
  date: string;
  /** 上の段：本人の希望（出勤は時刻・休みは "off"・無ければ null） */
  wish: { kind: "work"; start: string; end: string; id: string } | { kind: "off"; id: string } | null;
  state: PlaceState;
  shiftId: string | null;
  /** 店の配置の時刻（空は null・× シフトなしは外した時の時刻） */
  start: string | null;
  end: string | null;
  mark: PlanMarkRow | null;
};

export const hm5 = (s: string | null | undefined): string => (s ?? "").slice(0, 5);
export const planTimeOf = (start: string | null, end: string | null): string => (start && end ? `${hm5(start)}〜${hm5(end)}` : "");

/** 本人の希望の上の段の字 */
export const wishTextOf = (w: PlanCell["wish"]): string => (!w ? "" : w.kind === "off" ? "本人希望 休み" : `本人希望 ${hm5(w.start)}〜${hm5(w.end)}`);

const liveWish = (w: PlanWishRow): boolean => w.status === "pending" || w.status === "accepted";

/** 人×日のマス */
export function planCellOf(castId: string, date: string, shifts: readonly PlanShiftRow[], wishes: readonly PlanWishRow[], marks: readonly PlanMarkRow[]): PlanCell {
  const ws = wishes.filter((w) => w.cast_id === castId && w.date === date && liveWish(w));
  const off = ws.find((w) => (w.kind ?? "work") === "off");
  const work = ws.find((w) => (w.kind ?? "work") !== "off" && w.start_hm && w.end_hm);
  const wish: PlanCell["wish"] = off ? { kind: "off", id: off.id } : work ? { kind: "work", start: hm5(work.start_hm), end: hm5(work.end_hm), id: work.id } : null;
  const s = shifts.find((x) => x.cast_id === castId && x.date === date && (x.status === "planned" || x.status === "proposed" || x.status === "confirmed"));
  const mark = marks.find((m) => m.cast_id === castId && m.date === date) ?? null;
  if (s) {
    const state: PlaceState = s.status === "confirmed" ? "fixed" : s.status === "proposed" ? "proposed" : mark?.mark === "ask" ? "ask" : "draft";
    return { castId, date, wish, state, shiftId: s.id, start: hm5(s.start_hm), end: hm5(s.end_hm), mark };
  }
  if (mark?.mark === "excluded") return { castId, date, wish, state: "excluded", shiftId: null, start: mark.start_hm ? hm5(mark.start_hm) : null, end: mark.end_hm ? hm5(mark.end_hm) : null, mark };
  return { castId, date, wish, state: "empty", shiftId: null, start: null, end: null, mark };
}

/** その日の人数（下書き・相談・確認待ち・確定＝外した人は数えない）と必要（staffing_needs のその曜日の最大）と定休 */
export function planDayCountOf(cells: readonly PlanCell[], date: string, needs: readonly { dow: number; required: number }[], closedDows: ReadonlySet<number>, specials: readonly ShiftSpecialDay[], overrides: readonly NeedOverrideRow[] = [] /* ★シフトの便 1: 0351 の日ごとの上書き（無ければ今と同じ） */): { have: number; need: number | null; closed: boolean } {
  const have = new Set(cells.filter((c) => c.date === date && (c.state === "draft" || c.state === "ask" || c.state === "proposed" || c.state === "fixed")).map((c) => c.castId)).size;
  const closed = closedEffOf(date, closedDows, specials);
  if (closed) return { have, need: null, closed };
  return { have, need: needMaxForDayOf(date, needs, overrides, specials), closed }; // ★シフトの便 1: 曜日の行か日ごとの上書きか＝needRowsForDayOf
}
/** 日付の下の 2 行目：「あと N 人」（赤）／「充足」（緑）／必要を決めていない日は空 */
export function planShortOf(have: number, need: number | null): { text: string; tone: "bad" | "ok" | "none" } {
  if (need === null) return { text: "", tone: "none" };
  return have >= need ? { text: "充足", tone: "ok" } : { text: `あと ${need - have} 人`, tone: "bad" };
}
export const planHaveTextOf = (have: number, need: number | null, closed: boolean): string => (closed ? "定休" : need === null ? `${have} 人` : `${have}／${need} 人`);

/** 確定に入れる行（下書きのうち、相談のままでない物＝ask_in と印なし）。本人の確認待ちは本人の答えを待つ＝入れない */
export function planConfirmIdsOf(cells: readonly PlanCell[]): string[] {
  return cells.filter((c) => c.state === "draft" && c.shiftId).map((c) => c.shiftId as string);
}
/** 確定の後に見送りにする希望（外した日の、まだ決めていない出勤の希望） */
export function planRejectWishIdsOf(cells: readonly PlanCell[], wishes: readonly PlanWishRow[]): string[] {
  const out: string[] = [];
  for (const c of cells) {
    if (c.state !== "excluded") continue;
    for (const w of wishes) if (w.cast_id === c.castId && w.date === c.date && w.status === "pending" && (w.kind ?? "work") !== "off") out.push(w.id);
  }
  return out;
}

// ═══ 入口の 2 つ ═══
export type PlanEntry = "all_but_off" | "wish_days";
export const PLAN_ENTRY_WORD: Readonly<Record<PlanEntry, string>> = { all_but_off: "休み希望以外を下書きに入れる", wish_days: "希望した日を下書きに入れる" };
export type PlanEntryItem = { date: string; start_hm: string; end_hm: string; ask: boolean; origin: PlanOrigin };
export type PlanEntryCtx = {
  days: readonly string[];
  shifts: readonly PlanShiftRow[];
  wishes: readonly PlanWishRow[];
  marks: readonly PlanMarkRow[];
  /** 基本の働き方（人 → 曜日 → 可否）。行の無い曜日は「可」 */
  availByCast: Readonly<Record<string, Partial<Record<number, PlanAvail>>>>;
  availTimeByCast: Readonly<Record<string, Partial<Record<number, AvailTime>>>>;
  rankTimeByCast: Readonly<Record<string, AvailTime>>;
  /** 出勤不可の登録（人 → 日の集合） */
  unavailByCast: Readonly<Record<string, ReadonlySet<string>>>;
  closedDows: ReadonlySet<number>;
  specials: readonly ShiftSpecialDay[];
  /** その日の営業時間（[開店, 閉店]＝24 時を超える形）。引けなければ null */
  hoursOf: (date: string) => readonly [string, string] | null;
  fallback: readonly [string, string];
};
const dowOfYmd = (ymd: string): number => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };

/** 入口の対象の人（休み希望以外＝休み希望を出した人か基本の働き方が入っている人・希望した日＝出勤の希望を出した人） */
export function planEntryCastIdsOf(kind: PlanEntry, castIds: readonly string[], ctx: PlanEntryCtx): string[] {
  const inDays = new Set(ctx.days);
  const ws = ctx.wishes.filter((w) => inDays.has(w.date) && w.status === "pending");
  return castIds.filter((id) => kind === "all_but_off"
    ? ws.some((w) => w.cast_id === id && (w.kind ?? "work") === "off") || Object.keys(ctx.availByCast[id] ?? {}).length > 0
    : ws.some((w) => w.cast_id === id && (w.kind ?? "work") !== "off" && !!w.start_hm && !!w.end_hm));
}

/** 1 人分の入れる日（入れない日を除いた後・時刻つき） */
export function planEntryItemsOf(kind: PlanEntry, castId: string, ctx: PlanEntryCtx): PlanEntryItem[] {
  const out: PlanEntryItem[] = [];
  const hasAvail = Object.keys(ctx.availByCast[castId] ?? {}).length > 0;
  const hasOff = ctx.wishes.some((w) => w.cast_id === castId && w.status === "pending" && (w.kind ?? "work") === "off" && ctx.days.includes(w.date));
  for (const d of ctx.days) {
    if (closedEffOf(d, ctx.closedDows, ctx.specials)) continue;
    if (ctx.shifts.some((s) => s.cast_id === castId && s.date === d && s.status !== "cancelled")) continue; // もう行がある日（下書き・確認待ち・確定）は上書きしない
    if (ctx.marks.some((m) => m.cast_id === castId && m.date === d && m.mark === "excluded")) continue; // 外した日は入れ直さない（戻すのはマスを押す）
    if (ctx.unavailByCast[castId]?.has(d)) continue;
    const ws = ctx.wishes.filter((w) => w.cast_id === castId && w.date === d && w.status === "pending");
    if (ws.some((w) => (w.kind ?? "work") === "off")) continue;
    const work = ws.find((w) => (w.kind ?? "work") !== "off" && !!w.start_hm && !!w.end_hm);
    const dow = dowOfYmd(d);
    const av = ctx.availByCast[castId]?.[dow] ?? null;
    if (kind === "wish_days") {
      if (!work) continue;
    } else {
      if (av === "ng") continue;
      if (!hasOff && !hasAvail) continue;
    }
    const span = initialSpanOf(work ? { start_hm: work.start_hm as string, end_hm: work.end_hm as string } : null, ctx.availTimeByCast[castId]?.[dow] ?? null, ctx.hoursOf(d), ctx.fallback, ctx.rankTimeByCast[castId] ?? null);
    out.push({ date: d, start_hm: span.start, end_hm: span.end, ask: !work && av === "ask", origin: kind === "wish_days" ? "wish_based" : hasOff ? "off_based" : "pattern" });
  }
  return out;
}

/** ［＋］の時刻（その人のその日・入れる日と同じ順） */
export function planAddSpanOf(castId: string, date: string, ctx: PlanEntryCtx): { start: string; end: string } {
  const work = ctx.wishes.find((w) => w.cast_id === castId && w.date === date && (w.status === "pending" || w.status === "accepted") && (w.kind ?? "work") !== "off" && !!w.start_hm && !!w.end_hm);
  const dow = dowOfYmd(date);
  return initialSpanOf(work ? { start_hm: work.start_hm as string, end_hm: work.end_hm as string } : null, ctx.availTimeByCast[castId]?.[dow] ?? null, ctx.hoursOf(date), ctx.fallback, ctx.rankTimeByCast[castId] ?? null);
}

// ═══ 週 ═══
const ymdAdd = (ymd: string, n: number): string => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
/** その日を含む週（月〜日）の 7 日 */
export function planWeekOf(ymd: string): string[] {
  const mon = ymdAdd(ymd, -((dowOfYmd(ymd) + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => ymdAdd(mon, i));
}
export const planWeekShiftOf = (mon: string, n: number): string => ymdAdd(mon, 7 * n);
const DOW_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;
export const planDayLabelOf = (ymd: string): string => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}（${DOW_JA[dowOfYmd(ymd)]}）`;
export const planWeekLabelOf = (days: readonly string[]): string => (days.length ? `${planDayLabelOf(days[0])} 〜 ${planDayLabelOf(days[days.length - 1])}` : "");

/** 下の帯の字 */
export const planDraftCountTextOf = (n: number): string => `下書き：出勤 ${n} 件`;
export const planConfirmButtonOf = (n: number): string => `出勤 ${n} 件を確定`;
export const PLAN_CONFIRM_NOTE = "確定すると本人に通知されます";
export const planStoppedTextOf = (total: number, done: number, unit: string): string => `${total} ${unit}のうち ${done} ${unit}まで済みました。表を読み直しました`;

/** 4 つの手順（今どこか＝まだ下書きが無い週は 2・下書きがあれば 3） */
export const PLAN_STEPS = ["希望を見る", "まとめて入れる", "余分を外す", "確定"] as const;
export function planStepNowOf(cells: readonly PlanCell[]): number {
  const placed = cells.some((c) => c.state === "draft" || c.state === "ask" || c.state === "excluded");
  return placed ? 3 : 2;
}
