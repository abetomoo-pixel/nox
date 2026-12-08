// ★便 AU2（2026-09-24・週末バックログ 2）: 計画期間（shift_periods.status）の進行段＝純関数（DB を知らない）。
//   status の実値＝draft／open／closed／published（0101 の CHECK・遷移は shift_period_set の p_status＝自由・planbar は draft⇄published の 2 ボタン）。
//   語は 4 語固定（裁定274 の 3 タブ語「今日／作る／確定」と衝突しない）: 作成中／募集中／配置中／公開済み（★裁定406 で closed＝「仮シフト調整」→「配置中」）。
import { mdOf } from "./period";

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

// ★裁定589（12/7 夜・R2a）: 期間ごとのセルの地色（PERIOD_TONES・periodToneOf）と、本人に未公開の日の判定（isUnpublishedDay・CAST_SEES_CONFIRMED_AHEAD_DAYS）は外した＝確定はいつの分でも本人に見える（0277 の shift_day_visible_to_cast）。
//   店の画面は期間を読まなくなった。この file の残り（段の語・実効段）は cron の shift-periods-close の注と検査だけが読む＝R3（期間の関数を消す段）で一緒に消す。
