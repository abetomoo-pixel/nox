// ★シフトの組み方の便（Agoora 12/17・相談役 12/17 13:31 の 3・当てる形_シフトの組み方_1217.md）: 多めに入れて紙で○×・画面で選んで確定／外す。DB を知らない純関数。
//   マスの中身＝下（下書き planned）・本（本人の確認待ち proposed）・確（確定 confirmed）・希（希望 pending の出勤）。休み希望は印だけ（○×の枠なし）。
//   ○×を付けられるのは 下・本・希 だけ（確は押せない＝今の 1 件ずつの道のまま）。押すたびに 空→○→×→空。
//   ○：下・本＝shift_confirm_bulk・希＝shift_wish_decide（採用）→shift_confirm_bulk（裁定380「採用＝即確定」のまま・相談役 13:31 の問 g-1）。
//   ×：下・本＝shift_remove（採用から来た行は、消すと希望が pending に戻る＝続けて shift_wish_decide の見送り）・希＝shift_wish_decide の見送り（rejected で残す・問 g-2）。
//   紙の○×は NOX に残さない（列を作らない）。mig なし。
import { closedEffOf, needDowOf, type ShiftSpecialDay } from "@/lib/nox/shift/special-day";
import { monthLastDayOf } from "@/lib/nox/month";

export type MarkShiftRow = { id: string; cast_id: string; date: string; start_hm: string; end_hm: string; status: string; wish_id?: string | null };
export type MarkWishRow = { id: string; cast_id: string; date: string; start_hm: string | null; end_hm: string | null; status: string; kind?: string | null };
export type MarkKind = "draft" | "ask" | "fixed" | "wish" | "off";
export type MarkItem = { key: string; kind: MarkKind; id: string; castId: string; date: string; startHm: string; endHm: string; wishId: string | null };
export type Mark = "" | "o" | "x";

/** マスの言葉（紙も画面も同じ） */
// ★便 11（相談役 12/17 17:49 の 1）: 略した字をやめ、マスの上に言葉（凡例の行は消す・紙も同じ言葉）
export const MARK_KIND_WORD: Readonly<Record<MarkKind, string>> = { draft: "下書き", ask: "確認待ち", fixed: "確定", wish: "希望", off: "休み希望" };
// ★便 11（相談役 12/17 17:50 の 2）: 段の名は「紙の○×を入力」（URL・関数・鍵の名前は変えない）
export const MARK_STEP_TITLE = "紙の○×を入力";
export const MARK_PRINT_TITLE = "○×の紙を印刷";
/** ★便 11（相談役 12/17 17:47 の 1）: 印刷の頁の題名＝保存のファイル名（店の名前_シフト_12-17〜12-31・ファイル名に使えない字は抜く） */
export const markPrintDocTitleOf = (storeName: string, from: string, to: string): string => `${(storeName || "店").replace(/[\\/:*?"<>|]/g, "").trim() || "店"}_シフト_${from.slice(5)}〜${to.slice(5)}`;

/** ○×を付けられるか（確と休み希望は付けない） */
export const markableOf = (kind: MarkKind): boolean => kind === "draft" || kind === "ask" || kind === "wish";
/** 押すたびに 空→○→×→空 */
export const nextMarkOf = (m: Mark): Mark => (m === "" ? "o" : m === "o" ? "x" : "");

const kindOfShift = (status: string): MarkKind | null => (status === "planned" ? "draft" : status === "proposed" ? "ask" : status === "confirmed" ? "fixed" : null);

/** 期間の中の行をマスの中身にする（希望は pending だけ・取消などの状態の行は出さない）。並び＝日→開始の時刻 */
export function markItemsOf(shifts: readonly MarkShiftRow[], wishes: readonly MarkWishRow[], from: string, to: string, opts: { withFixed: boolean; withWishes: boolean }): MarkItem[] {
  const inRange = (d: string) => d >= from && d <= to;
  const out: MarkItem[] = [];
  for (const s of shifts) {
    const k = kindOfShift(s.status);
    if (!k || !inRange(s.date) || (k === "fixed" && !opts.withFixed)) continue;
    out.push({ key: "s:" + s.id, kind: k, id: s.id, castId: s.cast_id, date: s.date, startHm: s.start_hm, endHm: s.end_hm, wishId: s.wish_id ?? null });
  }
  if (opts.withWishes) for (const w of wishes) {
    if (w.status !== "pending" || !inRange(w.date)) continue;
    out.push({ key: "w:" + w.id, kind: (w.kind ?? "work") === "off" ? "off" : "wish", id: w.id, castId: w.cast_id, date: w.date, startHm: w.start_hm ?? "", endHm: w.end_hm ?? "", wishId: w.id }); // 休み希望は時刻が null（shift_wish_submit の off）
  }
  return out.sort((a, b) => (a.date === b.date ? a.startHm.localeCompare(b.startHm) : a.date.localeCompare(b.date)));
}

const ymdAdd = (ymd: string, n: number): string => { const [y, m, d] = ymd.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return t.toISOString().slice(0, 10); };
const dowOf = (ymd: string): number => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };

/** 週（月曜から 7 日）に分ける。期間の外の日は null（表の空の列） */
export function weeksOf(from: string, to: string): (string | null)[][] {
  if (!from || !to || from > to) return [];
  let mon = ymdAdd(from, -((dowOf(from) + 6) % 7));
  const out: (string | null)[][] = [];
  while (mon <= to && out.length < 20) {
    out.push(Array.from({ length: 7 }, (_, i) => { const d = ymdAdd(mon, i); return d >= from && d <= to ? d : null; }));
    mon = ymdAdd(mon, 7);
  }
  return out;
}

/** 表に出す人（期間に中身がある人だけ・並びは渡した casts の順） */
export function markCastsOf<C extends { id: string }>(casts: readonly C[], items: readonly MarkItem[]): C[] {
  const has = new Set(items.map((x) => x.castId));
  return casts.filter((c) => has.has(c.id));
}

/** 人の週の日数（確＋下＋本・希と休は数えない） */
export function weekDaysOf(items: readonly MarkItem[], castId: string, days: readonly (string | null)[]): number {
  const set = new Set(days.filter((d): d is string => !!d));
  return new Set(items.filter((x) => x.castId === castId && set.has(x.date) && (x.kind === "fixed" || x.kind === "draft" || x.kind === "ask")).map((x) => x.date)).size;
}

/** 日ごとの「確定＋下書き（本も含む）／要る人数」。要る人数＝その曜日の時間帯の一番多い数（0351 は当てない＝曜日の基本だけ）・定休は null */
export function dayCountOf(items: readonly MarkItem[], date: string, needs: readonly { dow: number; required: number }[], closedDows: ReadonlySet<number>, specials: readonly ShiftSpecialDay[]): { have: number; need: number | null; closed: boolean } {
  const closed = closedEffOf(date, closedDows, specials);
  const have = new Set(items.filter((x) => x.date === date && (x.kind === "fixed" || x.kind === "draft" || x.kind === "ask")).map((x) => x.castId)).size;
  if (closed) return { have, need: null, closed };
  const dow = needDowOf(date, specials);
  const rs = needs.filter((n) => n.dow === dow).map((n) => n.required);
  return { have, need: rs.length ? Math.max(...rs) : null, closed };
}

export type MarkPlan = {
  confirmShiftIds: string[]; // ○ の下・本
  acceptWishes: MarkItem[]; // ○ の希（採用→確定）
  removeShifts: MarkItem[]; // × の下・本（wishId があれば続けて見送り）
  rejectWishIds: string[]; // × の希
  o: { draft: number; ask: number; wish: number; total: number };
  x: { draft: number; ask: number; wish: number; total: number };
};
/** 付けた○×を押す物に分ける（確・休み希望・期間の外の印は数えない） */
export function markPlanOf(items: readonly MarkItem[], marks: Readonly<Record<string, Mark>>): MarkPlan {
  const p: MarkPlan = { confirmShiftIds: [], acceptWishes: [], removeShifts: [], rejectWishIds: [], o: { draft: 0, ask: 0, wish: 0, total: 0 }, x: { draft: 0, ask: 0, wish: 0, total: 0 } };
  for (const it of items) {
    const m = marks[it.key] ?? "";
    if (!m || !markableOf(it.kind)) continue;
    const k = it.kind as "draft" | "ask" | "wish";
    if (m === "o") { p.o[k] += 1; p.o.total += 1; if (k === "wish") p.acceptWishes.push(it); else p.confirmShiftIds.push(it.id); }
    else { p.x[k] += 1; p.x.total += 1; if (k === "wish") p.rejectWishIds.push(it.id); else p.removeShifts.push(it); }
  }
  return p;
}

/** 下の帯の数の字 */
export const markCountTextOf = (p: MarkPlan): string =>
  `○ ${p.o.total} 件（下書き ${p.o.draft}・本人確認待ち ${p.o.ask}・希望 ${p.o.wish}）・× ${p.x.total} 件（下書き ${p.x.draft}・本人確認待ち ${p.x.ask}・希望 ${p.x.wish}）`;
/** 確かめの窓の字（短く・濃く大きく＝相談役 13:31 の決め） */
export const markConfirmTitleOf = (p: MarkPlan, which: "o" | "x"): string => (which === "o" ? `○ ${p.o.total} 件を確定` : `× ${p.x.total} 件を外す`);
/** 途中で止まった時の字（紙の案のまま） */
export const markStoppedTextOf = (total: number, done: number): string => `${total} 件のうち ${done} 件まで済みました。表を読み直しました`;

/** 印刷の頁と反映の段の URL（期間は YYYY-MM-DD） */
export const markPrintHrefOf = (from: string, to: string, withFixed: boolean, withWishes: boolean): string => `/shift/print?from=${from}&to=${to}${withFixed ? "" : "&fixed=0"}${withWishes ? "" : "&wish=0"}`;
export const markBoardHrefOf = (from: string, to: string): string => `/shift?tab=make&step=mark&from=${from}&to=${to}`;
/** 既定の期間＝表示中の月の、今日（営業日）から月末まで（今日が月より後なら月の初めから） */
export function markRangeOf(month: string, bizToday: string): { from: string; to: string } {
  const first = `${month}-01`;
  const last = monthLastDayOf(month); // ★x13h(1-2): 月の末日は lib/nox/month に寄せる
  const from = bizToday > first && bizToday <= last ? bizToday : first;
  return { from, to: last };
}
/** URL の期間を読む（無い・壊れた・62 日を超える時は既定） */
export function markRangeFromSearch(sp: URLSearchParams, month: string, bizToday: string): { from: string; to: string } {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  const f = sp.get("from") ?? "", t = sp.get("to") ?? "";
  if (re.test(f) && re.test(t) && f <= t && ymdAdd(f, 62) >= t) return { from: f, to: t };
  return markRangeOf(month, bizToday);
}

/** ★相談役 12/17 15:33 の 1 b: 一番下の行の見出しと字（画面と印刷で同じ）。必要が決まっていない日は数だけ（例「2 人」） */
export const MARK_TOTAL_LABEL = "入る人数／必要";
export const markTotalTextOf = (have: number, need: number | null, closed: boolean): string => (closed ? "定休" : need === null ? `${have} 人` : `${have}／${need} 人`);
