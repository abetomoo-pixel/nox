// ★レジの便 5（相談役 12/22・Agoora が見本 v11 に OK）: 会計履歴の期間・時刻・数の札・合計の内訳の純関数（DB を知らない）。
//   数の札は日報（report-board.tsx の aggregate）と同じ数え方＝会計済み（status 'closed'）の伝票だけ・伝票は started_at で営業日に帰属・
//   売上＝payments の和（現金・カード・売掛・その他）・割引＝check_lines の kind 'discount' の額。お金の式は足さない（内訳は dueBreakdownOf をそのまま呼ぶ）。
import { addDays, bizDateRange } from "@/lib/nox/biz-date";
import { dueBreakdownOf, type CheckDueSettings, type DueBreakdown, type DueLine } from "@/lib/nox/check-calc";

const p2 = (n: number) => String(n).padStart(2, "0");
const DOW = ["日", "月", "火", "水", "木", "金", "土"] as const;
const dowOf = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
/** "12/21（月）" */
export const histDateLabelOf = (ymd: string): string => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}（${DOW[dowOf(ymd)]}）`;

// ── 期間 ──
export type HistKind = "day" | "week" | "month";
export type HistRange = { kind: HistKind; from: string; to: string };
export type HistPreset = "today" | "yesterday" | "week" | "lastweek" | "month" | "lastmonth";
export const HIST_PRESETS: readonly { key: HistPreset; label: string }[] = [
  { key: "today", label: "今日" }, { key: "yesterday", label: "昨日" }, { key: "week", label: "今週" },
  { key: "lastweek", label: "先週" }, { key: "month", label: "今月" }, { key: "lastmonth", label: "先月" },
];
const cap = (ymd: string, today: string) => (ymd > today ? today : ymd);
const monthEndOf = (ymd: string) => { const [y, m] = ymd.split("-").map(Number); return `${ymd.slice(0, 7)}-${p2(new Date(Date.UTC(y, m, 0)).getUTCDate())}`; };
/** その日を含む期間（週は月曜から・終わりは今日の営業日まで） */
export function histRangeOf(kind: HistKind, day: string, today: string): HistRange {
  const d = cap(day, today);
  if (kind === "day") return { kind, from: d, to: d };
  if (kind === "week") { const from = addDays(d, -((dowOf(d) + 6) % 7)); return { kind, from, to: cap(addDays(from, 6), today) }; }
  return { kind, from: `${d.slice(0, 7)}-01`, to: cap(monthEndOf(d), today) };
}
export function histPresetRangeOf(k: HistPreset, today: string): HistRange {
  switch (k) {
    case "today": return histRangeOf("day", today, today);
    case "yesterday": return histRangeOf("day", addDays(today, -1), today);
    case "week": return histRangeOf("week", today, today);
    case "lastweek": return histRangeOf("week", addDays(today, -7), today);
    case "month": return histRangeOf("month", today, today);
    case "lastmonth": return histRangeOf("month", addDays(`${today.slice(0, 7)}-01`, -1), today);
  }
}
/** ‹ ›＝同じ長さの前・次。今日より先へは送れない（null） */
export function histShiftOf(r: HistRange, dir: -1 | 1, today: string): HistRange | null {
  const day = dir < 0 ? addDays(r.from, -1) : r.kind === "month" ? addDays(monthEndOf(r.from), 1) : addDays(r.from, r.kind === "week" ? 7 : 1);
  return day > today ? null : histRangeOf(r.kind, day, today);
}
/** いま選んでいる札（どれでもなければ null） */
export const histPresetNowOf = (r: HistRange, today: string): HistPreset | null =>
  HIST_PRESETS.find((p) => { const x = histPresetRangeOf(p.key, today); return x.kind === r.kind && x.from === r.from; })?.key ?? null;
export const histRangeLabelOf = (r: Pick<HistRange, "from" | "to">): string => (r.from === r.to ? histDateLabelOf(r.from) : `${histDateLabelOf(r.from)}〜${histDateLabelOf(r.to)}`);
/** 読む区間 [始め, 終わり)＝日報と同じ（bizDateRange） */
export const histBoundsOf = (r: Pick<HistRange, "from" | "to">, cutoffHm: string) => ({ startIso: bizDateRange(r.from, cutoffHm).startIso, endIso: bizDateRange(r.to, cutoffHm).endIso });

/** 時刻（D-4）: 営業日 bizDay の切り替えまでは 25:00 の形・それより後は「翌 11:34」・2 日より後は日付つき */
export function histTimeOf(iso: string | null | undefined, bizDay: string, cutoffHm: string): string {
  if (!iso) return "—";
  const min = Math.floor((new Date(iso).getTime() - new Date(`${bizDay}T00:00:00+09:00`).getTime()) / 60000);
  const [ch, cm] = cutoffHm.split(":").map(Number);
  if (min >= 0 && min < 1440 + (ch || 0) * 60 + (cm || 0)) return `${p2(Math.floor(min / 60))}:${p2(min % 60)}`;
  const day = Math.floor(min / 1440), m = min - day * 1440, hm = `${p2(Math.floor(m / 60))}:${p2(m % 60)}`;
  return day === 1 ? `翌 ${hm}` : `${histDateLabelOf(addDays(bizDay, day))} ${hm}`;
}

// ── 数の札 ──
export type HistMethod = "cash" | "card" | "ar" | "other";
export const HIST_METHODS: readonly { key: HistMethod; label: string }[] = [{ key: "cash", label: "現金" }, { key: "card", label: "カード" }, { key: "ar", label: "売掛" }, { key: "other", label: "その他" }];
export type HistSums = { count: number; sales: number; methods: Record<HistMethod, number>; discount: number; discountCount: number };
export type HistSumRow = { id: string; payments: readonly { method: string; amount: number }[]; check_lines: readonly { kind: string; line_total: number }[] };
export function histSumsOf(rows: readonly HistSumRow[]): HistSums {
  const s: HistSums = { count: rows.length, sales: 0, methods: { cash: 0, card: 0, ar: 0, other: 0 }, discount: 0, discountCount: 0 };
  for (const r of rows) {
    for (const p of r.payments) { const k: HistMethod = p.method === "cash" || p.method === "card" || p.method === "ar" ? p.method : "other"; s.methods[k] += p.amount; s.sales += p.amount; }
    for (const l of r.check_lines) if (l.kind === "discount") { s.discount += Math.abs(l.line_total); s.discountCount += 1; }
  }
  return s;
}
/** 支払い方法の割合（0 円は出さない・足すと 100＝端数は大きい順に 1 ずつ） */
export function histMethodSharesOf(s: Pick<HistSums, "methods">): { key: HistMethod; label: string; amount: number; pct: number }[] {
  const rows = HIST_METHODS.map((m) => ({ ...m, amount: s.methods[m.key] })).filter((m) => m.amount > 0);
  const sum = rows.reduce((a, r) => a + r.amount, 0);
  const raw = rows.map((r) => (r.amount * 100) / sum); const pct = raw.map(Math.floor);
  const order = raw.map((v, i) => ({ i, f: v - pct[i] })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (let k = 0, left = rows.length ? 100 - pct.reduce((a, b) => a + b, 0) : 0; k < left; k++) pct[order[k].i] += 1;
  return rows.map((r, i) => ({ ...r, pct: pct[i] }));
}
/** 1 回に読む件数（サーバの上限 1,000 より小さく） */
export const HIST_PAGE = 500;
/** 最後まで読んで足す。途中で 1 回でも読めなければ null（途中の数を出さない） */
export async function histReadAllOf<T>(page: (from: number, to: number) => Promise<T[] | null>, size = HIST_PAGE): Promise<T[] | null> {
  const all: T[] = [];
  for (let from = 0; ; from += size) {
    const rows = await page(from, from + size - 1);
    if (!rows) return null;
    all.push(...rows);
    if (rows.length < size) return all;
  }
}

/** 見出しの横の字「12/21（月）の営業日・3 件（うち取消 1 件）」。絞り込み中＝絞った件数と額（取消を除く） */
export function histHeadTextOf(a: { range: Pick<HistRange, "from" | "to">; shown: readonly { status: string; total: number }[]; filtered: boolean; voidShown: boolean; over: boolean }): string {
  const v = a.shown.filter((r) => r.status === "void").length;
  const sum = a.shown.reduce((x, r) => x + (r.status === "void" ? 0 : r.total), 0);
  return `${histRangeLabelOf(a.range)}の営業日・${a.shown.length} 件${a.filtered ? `・¥${sum.toLocaleString()}` : ""}${a.voidShown && v > 0 ? `（うち取消 ${v} 件）` : ""}${a.over ? "（300 件で切れています）" : ""}`;
}
export const HIST_FILTER_NOTE = "絞り込み前の数です";
export const HIST_CLOSED_NOTE = "日報は締めた時の数です";
export const HIST_READ_NG = "読めませんでした";

// ── 合計の内訳（C-4・D-1）──
export type HistBreakdownRow = { key: "net" | "service" | "tax" | "allin" | "post" | "rounding"; label: string; amount: number };
export type HistBreakdown = { rows: HistBreakdownRow[]; taxIn: number };
export type HistBreakdownLine = DueLine & { pay_group: string };
/** 伝票に固めた決まりから dueBreakdownOf（会計と同じ式）で計算し直し、残っている合計と 1 円も違わない時だけ内訳を返す。違えば null（今の注を出す）。
 *  外税＝小計（税抜）・サービス料・消費税・端数調整／内税＝小計・サービス料・端数調整＋「うち消費税」。行の額を足すと必ず合計。 */
export function histBreakdownOf(lines: readonly HistBreakdownLine[], s: CheckDueSettings, referralCustomer: number, total: number): HistBreakdown | null {
  const groups = Array.from(new Set(lines.map((l) => l.pay_group))).sort();
  if (groups.length === 0) return null;
  const bds: DueBreakdown[] = groups.map((g) => dueBreakdownOf(lines.filter((l) => l.pay_group === g), s, g === "A" ? referralCustomer : 0));
  const sum = (f: (b: DueBreakdown) => number) => bds.reduce((a, b) => a + f(b), 0);
  if (sum((b) => b.due) !== total) return null;
  const ex = bds[0].excluded;
  const rows: HistBreakdownRow[] = [
    { key: "net", label: ex ? "小計（税抜）" : "小計", amount: sum((b) => b.net) },
    { key: "service", label: `サービス料（${s.service_rate}%）`, amount: sum((b) => b.service) },
  ];
  if (ex) rows.push({ key: "tax", label: lines.some((l) => l.tax_category === "taxable_8") ? "消費税" : "消費税（10%）", amount: sum((b) => b.tax) });
  const allIn = sum((b) => b.allIn ?? 0), post = sum((b) => b.postDiscount);
  if (allIn > 0) rows.push({ key: "allin", label: "料金（税・サービス料込）", amount: allIn });
  if (post > 0) rows.push({ key: "post", label: "割引（合計から）", amount: -post });
  const rounding = total - rows.reduce((a, r) => a + r.amount, 0);
  if (rounding !== 0) rows.push({ key: "rounding", label: "端数調整", amount: rounding });
  return { rows, taxIn: ex ? 0 : sum((b) => b.tax) };
}

// ── レジの頭の切り替え（A-1・A-9）──
export type RegTab = "floor" | "reserve" | "history" | "keep";
/** 役ごとに出す物（今の柵のまま）。残りがフロアだけなら切り替えを出さない（[]） */
export function regTabsOf(a: { showReserve: boolean; showHistory: boolean; showKeep: boolean }): RegTab[] {
  const ts: RegTab[] = ["floor", ...(a.showReserve ? ["reserve" as const] : []), ...(a.showHistory ? ["history" as const] : []), ...(a.showKeep ? ["keep" as const] : [])];
  return ts.length > 1 ? ts : [];
}
/** A-5: 伝票を開いていない時のフロアの下の点線の箱 */
export const REG_FLOOR_HINT = "卓の札を押すと、伝票が開きます";
