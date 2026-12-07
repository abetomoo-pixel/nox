// ★裁定577（束 H・公開の押し忘れの 1 段目・2026-12-07 Agoora の決め）: 一度も公開していない期間の、赤い帯・3 日前からの警告・確定の時に聞く窓・セルの印（純関数・DB を知らない）。
//   本人に見えるかは isUnpublishedDay（period-stage.ts・RLS の shift_day_visible_to_cast と同じ式）。字はここに集める（AGOORA_Q の決めで替える）。
import { addDays } from "../biz-date";
import { everPublishedOf, isUnpublishedDay, type PeriodLike } from "./period-stage";

/** 警告を出し始める日＝期間が始まる何日前から（営業日で数える・今日を含む＝始まる日の 3 日前の日から） */
export const PUBLISH_WARN_DAYS = 3;

export const PUBLISH_BAND_GO = "④ 公開シフトへ";
export const PUBLISH_ASK_TITLE = "この期間は、まだキャストに公開していません";
export const PUBLISH_ASK_NOW = "今すぐ公開する";
export const PUBLISH_ASK_LATER = "あとで";
export const CELL_UNPUB_LABEL = "本人に未公開";

type ShiftLike = { date: string; status: string };
const md = (ymd: string): string => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;
/** 日の差（b − a・暦日＝営業日の日付どうし） */
const daysBetween = (a: string, b: string): number => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86400000);

export type PublishRemind = {
  period: PeriodLike;
  /** 期間が始まるまでの日数（0＝今日から・負＝もう始まっている） */
  daysToStart: number;
  /** 3 日前からの警告（点滅など）を出すか */
  warn: boolean;
  /** その期間の確定（confirmed）と確認待ち（proposed）の数 */
  confirmed: number;
  proposed: number;
};

/** 帯と警告を出す期間＝一度も公開していない・終わっていない（終了日が今日以後）・確定か確認待ちが 1 件以上（相談役の推奨・AGOORA_Q の 3）。始まる順。 */
export function publishRemindsOf(periods: readonly PeriodLike[], shifts: readonly ShiftLike[], today: string): PublishRemind[] {
  const out: PublishRemind[] = [];
  for (const p of periods) {
    if (everPublishedOf(p) || p.end_date < today) continue;
    const inP = shifts.filter((s) => s.date >= p.start_date && s.date <= p.end_date);
    const confirmed = inP.filter((s) => s.status === "confirmed").length, proposed = inP.filter((s) => s.status === "proposed").length;
    if (confirmed + proposed === 0) continue;
    const daysToStart = daysBetween(today, p.start_date);
    out.push({ period: p, daysToStart, warn: daysToStart <= PUBLISH_WARN_DAYS, confirmed, proposed });
  }
  return out.sort((a, b) => (a.period.start_date < b.period.start_date ? -1 : 1));
}

/** 赤い帯の字（裁定577 の逐語）＋警告の時の 1 句 */
export function publishBandTextOf(r: PublishRemind): string {
  return `${md(r.period.start_date)}〜の期間は、まだキャストに公開していません`;
}
export function publishWarnTextOf(r: PublishRemind): string {
  if (!r.warn) return "";
  return r.daysToStart > 0 ? `始まるまであと ${r.daysToStart} 日です` : r.daysToStart === 0 ? "今日から始まります" : "もう始まっています";
}

/** 確定の時に聞く窓の本文（未公開の期間だけ・今日と明日の確定は見える事も言う） */
export function publishAskBodyOf(p: PeriodLike): string {
  return `${md(p.start_date)}〜${md(p.end_date)} の確定は、公開するまで本人のマイページに出ません（今日と明日の確定だけは見えます）。公開は一度だけで、元に戻せません。`;
}

/** 確定した日のうち、本人にまだ見えない日を含む期間（窓で聞く期間）＝最初の 1 つ。無ければ null */
export function publishAskPeriodOf(periods: readonly PeriodLike[], dates: readonly string[], today: string): PeriodLike | null {
  for (const d of [...dates].sort()) {
    if (!isUnpublishedDay(periods, d, today, "confirmed")) continue;
    const p = periods.find((x) => d >= x.start_date && d <= x.end_date && !everPublishedOf(x));
    if (p) return p;
  }
  return null;
}

/** セルの印：その日に確定があり、本人にまだ見えない日（＝一度も公開していない期間の、明後日以後）。warn はその期間が警告中か */
export function cellUnpubOf(periods: readonly PeriodLike[], ymd: string, today: string, confirmedOnDay: number, reminds: readonly PublishRemind[]): "" | "mark" | "warn" {
  if (confirmedOnDay <= 0 || !isUnpublishedDay(periods, ymd, today, "confirmed")) return "";
  return reminds.some((r) => r.warn && ymd >= r.period.start_date && ymd <= r.period.end_date) ? "warn" : "mark";
}

/** 今日から n 日（見本・検査用） */
export const ymdAfter = (today: string, n: number): string => addDays(today, n);
