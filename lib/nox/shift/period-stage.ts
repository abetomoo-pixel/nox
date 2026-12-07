// ★便 AU2（2026-09-24・週末バックログ 2）: 計画期間（shift_periods.status）の進行段＝純関数（DB を知らない）。
//   status の実値＝draft／open／closed／published（0101 の CHECK・遷移は shift_period_set の p_status＝自由・planbar は draft⇄published の 2 ボタン）。
//   語は 4 語固定（裁定274 の 3 タブ語「今日／作る／確定」と衝突しない）: 作成中／募集中／配置中／公開済み（★裁定406 で closed＝「仮シフト調整」→「配置中」）。
import { mdOf } from "./period";
import { addDays } from "../biz-date";

export const PERIOD_STAGES = ["draft", "open", "closed", "published"] as const;
export type PeriodStatus = (typeof PERIOD_STAGES)[number];
export const PERIOD_STAGE_LABEL: Record<PeriodStatus, string> = { draft: "作成中", open: "募集中", closed: "配置中", published: "公開済み" }; // ★裁定406（便 SH-UI-b）: closed＝「配置中」
/** ★裁定406: 実効の段＝募集中でも希望の締切を過ぎていれば「配置中」として扱う（表示の自動移行・DB の status は変えない＝締切での遷移 RPC／cron は 0176 行き） */
export function effectiveStageOf(p: { status: string; wish_deadline: string | null }, today: string): PeriodStatus {
  if (p.status === "open" && p.wish_deadline && p.wish_deadline < today) return "closed";
  return (PERIOD_STAGES as readonly string[]).includes(p.status) ? (p.status as PeriodStatus) : "draft";
}

/** status → 進行段の語（未知の値は「作成中」＝最初の段に倒す） */
export function periodStageOf(status: string | null | undefined): string {
  return PERIOD_STAGE_LABEL[(status ?? "draft") as PeriodStatus] ?? PERIOD_STAGE_LABEL.draft;
}
/** status → 段の番号 0〜3（未知は 0） */
export function stageIndexOf(status: string | null | undefined): number {
  const i = PERIOD_STAGES.indexOf((status ?? "draft") as PeriodStatus);
  return i < 0 ? 0 : i;
}

export type PeriodLike = { id: string; start_date: string; end_date: string; wish_deadline: string | null; status: string; first_published_at?: string | null }; // ★裁定569: 一度公開した日時（0275・null＝一度も公開していない）

/** ★裁定569: 一度公開したか＝first_published_at（0275）。列を読まない呼び方は status で代える（published は戻せない＝同じ値） */
export function everPublishedOf(p: { status: string; first_published_at?: string | null }): boolean {
  return !!p.first_published_at || p.status === "published";
}
/** ★裁定569-3: 公開済みのまま追加の希望を受け付けているか＝published で締切が today 以後（締切なしは受け付けない・shift_wish_submit と同じ式） */
export function publishedAcceptingOf(p: { status: string; wish_deadline: string | null }, today: string): boolean {
  return p.status === "published" && !!p.wish_deadline && p.wish_deadline >= today;
}

/** 帯の文字列「M/D〜M/D・締切 M/D」（締切なしは「締切 —」） */
export function periodBandText(p: PeriodLike): string {
  return `${mdOf(p.start_date)}〜${mdOf(p.end_date)}・締切 ${p.wish_deadline ? mdOf(p.wish_deadline) : "—"}`;
}

/** 日付を含む期間の番号（periods の並び順・両端含む）。無ければ -1 */
export function periodIndexOfDate(periods: readonly PeriodLike[], ymd: string): number {
  return periods.findIndex((p) => p.start_date <= ymd && ymd <= p.end_date);
}

/** 期間ごとのセル背景（既存トークンのみ・4 色を循環・新トークン 0） */
export const PERIOD_TONES = ["var(--goldface2)", "var(--primary-soft)", "var(--warning-soft)", "var(--card2)"] as const;
export const periodToneOf = (index: number): string | null => (index < 0 ? null : PERIOD_TONES[index % PERIOD_TONES.length]);

/** 確定シフトの「未確定」印: その日を含む期間があり、かつ一度も公開していないとき true（期間の無い日は印なし＝表示を変えない側）。
 *  ★裁定569-7-c: today（営業日）を渡すと、今日より前の日は false＝本人に見える日（RLS の shift_day_visible_to_cast と同じ式・0275）。
 *  ★裁定577 B（束 H・仮 0276）: status に 'confirmed' を渡すと、今日と明日（営業日）の確定も false＝公開していなくても本人に見える（RLS の shift_day_visible_to_cast(store, date, status) と同じ式）。
 *    店の仮（planned）は今のまま今日以後を隠す・確認待ち（proposed）は呼び出し側が先に通す（RLS と同じ）。 */
export function isUnpublishedDay(periods: readonly PeriodLike[], ymd: string, today?: string, status?: string): boolean {
  const i = periodIndexOfDate(periods, ymd);
  if (i < 0 || everPublishedOf(periods[i])) return false;
  if (today === undefined) return true;
  return status === "confirmed" ? ymd > addDays(today, CAST_SEES_CONFIRMED_AHEAD_DAYS) : ymd >= today;
}
/** ★裁定577 B: 公開していなくても本人に見える確定の範囲＝今日から何日先まで（1＝今日と明日・営業日で数える） */
export const CAST_SEES_CONFIRMED_AHEAD_DAYS = 1;
