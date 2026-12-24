// ★便 6（相談役 12/22・決め 1〜4）: 日報・月報・分析の数え方をそろえる純関数（DB を知らない）と、締めていない日の読み（1 つだけ）。
//   指名＝名簿の 1 人＝1 本（その人の種別）。同じ伝票に同じ人が 2 行あっても 1 本＝get_cast_sales（cast_sales_aggregate の counts_by_day）と同じ数え方。
//   月報と分析の指名・キャスト別売上は、返った行を「締めた日（日報の行がある営業日）」で絞る。関数は変えない＝給与の数は変わらない。
import type { createClient } from "@/lib/supabase/client";
import { addDays, bizDateOf, bizDateRange } from "@/lib/nox/biz-date";

export type NomCounts = { hon: number; jonai: number; dohan: number };
export type RosterRow = { check_id: string; cast_id: string; nom_kind: string | null; is_dohan: boolean | null };

/** 名簿の行 → 本指名・場内・同伴の本数（伝票 × 人で 1 本・同伴は別に数える） */
export function rosterNomOf(rows: readonly RosterRow[]): NomCounts {
  const hon = new Set<string>(), jonai = new Set<string>(), dohan = new Set<string>();
  for (const r of rows) {
    const k = `${r.check_id}:${r.cast_id}`;
    if (r.nom_kind === "hon") hon.add(k);
    if (r.nom_kind === "jonai") jonai.add(k);
    if (r.is_dohan) dohan.add(k);
  }
  return { hon: hon.size, jonai: jonai.size, dohan: dohan.size };
}

/** 締めた日の行だけ */
export const closedOnlyOf = <T extends { biz_date: string }>(rows: readonly T[], closed: ReadonlySet<string>): T[] => rows.filter((r) => closed.has(r.biz_date));

/** 日ごと・人ごとの行（get_cast_sales）→ 本数の合計 */
export const nomSumOf = (rows: readonly NomCounts[]): NomCounts => rows.reduce<NomCounts>((a, r) => ({ hon: a.hon + r.hon, jonai: a.jonai + r.jonai, dohan: a.dohan + r.dohan }), { hon: 0, jonai: 0, dohan: 0 });

/** リピート率（%・小数 1 桁）＝リピート ÷（新規＋リピート）。登録のある来客が 0 人なら null（「—」） */
export const repeatRateOf = (newN: number, repeatN: number): number | null => (newN + repeatN > 0 ? Math.round((repeatN / (newN + repeatN)) * 1000) / 10 : null);

/** 前年同月比の相手：途中の月は前年の最初の n 営業日・終わった月は月全体。前年の日報が無ければ null */
export function yearBaseOf(prev: readonly { biz_date: string; sales: number }[], n: number, finished: boolean): { sales: number; days: number } | null {
  const rows = [...prev].sort((a, b) => a.biz_date.localeCompare(b.biz_date)).slice(0, finished ? undefined : n);
  return rows.length ? { sales: rows.reduce((a, r) => a + r.sales, 0), days: rows.length } : null;
}

/** 締めた日を除いた続きの範囲（[始め, 終わり] の並び・日付は営業日） */
export function gapsOf(from: string, to: string, closed: ReadonlySet<string>): [string, string][] {
  const out: [string, string][] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (closed.has(d)) continue;
    const last = out[out.length - 1];
    if (last && addDays(last[1], 1) === d) last[1] = d; else out.push([d, d]);
  }
  return out;
}

/** 会計済みの伝票があるのに日報の行が無い営業日（営業中の今日は入れない）。読めなかったら null */
export async function loadUnclosedDays(supabase: ReturnType<typeof createClient>, a: { storeId: string; cutoff: string; from: string; to: string; today: string; closed: ReadonlySet<string> }): Promise<string[] | null> {
  const last = a.to < a.today ? a.to : addDays(a.today, -1);
  const res = await Promise.all(gapsOf(a.from, last, a.closed).map(([f, t]) => supabase.from("checks").select("started_at")
    .eq("store_id", a.storeId).eq("status", "closed").gte("started_at", bizDateRange(f, a.cutoff).startIso).lt("started_at", bizDateRange(t, a.cutoff).endIso).limit(1000)));
  if (res.some((r) => r.error)) return null;
  return [...new Set(res.flatMap((r) => ((r.data ?? []) as { started_at: string }[]).map((c) => bizDateOf(c.started_at, a.cutoff))))].sort();
}

/** 「締めていない日が 2 日あります（12/3・12/9）。…」 */
export const unclosedNoteOf = (days: readonly string[] | null): string | null =>
  days && days.length ? `締めていない日が ${days.length}日あります（${days.map((d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`).join("・")}）。日報を締めると、ここの数に入ります。` : null;

/** mig 0362 の行（締めた営業日ごと 1 行）→ 前期・後期・通期 */
export type NewRepeatRow = { biz_date: string; new_people: number; repeat_people: number; unregistered_guests: number };
export type NewRepeatSum = { newN: number; repeatN: number; unreg: number };
export function newRepeatSumOf(rows: readonly NewRepeatRow[], half: "all" | "h1" | "h2"): NewRepeatSum {
  return rows.filter((r) => half === "all" || (Number(r.biz_date.slice(8, 10)) <= 15) === (half === "h1"))
    .reduce<NewRepeatSum>((a, r) => ({ newN: a.newN + r.new_people, repeatN: a.repeatN + r.repeat_people, unreg: a.unreg + r.unregistered_guests }), { newN: 0, repeatN: 0, unreg: 0 });
}

// ★締めた日の数の小さい便（相談役 12/24 18:25 の C）: 締め済みで解除中でない日の帯とレジ締めの箱は、日報の行（締めた時の値）を出す。式は締めの関数と同じ（計算は変えない・読んで並べるだけ）。
export type ReopenMark = { reopened_at?: string | null; reclosed_at?: string | null };
/** 解除中＝解除した印があり、再締めの印が無い（日報の画面と同じ決まり） */
export const isReopenedDay = (r: ReopenMark): boolean => !!r.reopened_at && !r.reclosed_at;
export type FixRow = ReopenMark & { cash: number; card_gross: number; uri: number; other: number; slips: number; guests: number; ar_collected?: number | null; referral_cash_payout?: number | null; cash_float?: number | null; expense?: number | null; cash_payout?: number | null };
export type ClosedFix = { sales: number; cash: number; slips: number; guests: number; perSlip: number | null; perGuest: number | null; arCash: number; refCash: number; expected: number };
/** 締めた時の値。締めていない日・解除中の日は null（＝今の伝票の数を出す） */
export function closedFixOf(r: FixRow | null | undefined): ClosedFix | null {
  if (!r || isReopenedDay(r)) return null;
  const sales = r.cash + r.card_gross + r.uri + r.other, arCash = r.ar_collected ?? 0, refCash = r.referral_cash_payout ?? 0;
  return { sales, cash: r.cash, slips: r.slips, guests: r.guests, perSlip: r.slips > 0 ? Math.round(sales / r.slips) : null, perGuest: r.guests > 0 ? Math.round(sales / r.guests) : null,
    arCash, refCash, expected: (r.cash_float ?? 0) + r.cash + arCash - (r.expense ?? 0) - (r.cash_payout ?? 0) - refCash };
}
/** 締めた後に伝票の数が動いたか（売上が違う＝sales・売上は同じで現金か組数か来客数が違う＝other・同じ＝null） */
export function closedMovedOf(fix: ClosedFix | null, live: { sales: number; cash: number; slips: number; guests: number }): "sales" | "other" | null {
  if (!fix) return null;
  if (fix.sales !== live.sales) return "sales";
  return fix.cash !== live.cash || fix.slips !== live.slips || fix.guests !== live.guests ? "other" : null;
}
export const CLOSED_MOVED_OTHER = "締めた後の変更で、現金売上・組数・来客数のどれかが違います";
export const CLOSED_LIVE_NOTE = "ここは今の伝票の数です";
/** 「締めを解除中の日が 1日あります（12/5）。再締めするまで、…には入りません。」 */
export function reopenedNoteOf(rows: readonly (ReopenMark & { biz_date: string })[], where: "ana" | "month"): string | null {
  const days = rows.filter(isReopenedDay).map((r) => r.biz_date).sort();
  return days.length ? `締めを解除中の日が ${days.length}日あります（${days.map((d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`).join("・")}）。再締めするまで、${where === "ana" ? "時間帯別・伝票明細など" : "新規客・リピート客"}には入りません。` : null;
}
