// ★便 AX（裁定290・2026-09-24）: キャスト側 希望シフトのカレンダー化＝純関数（DB を知らない）。
//   活性日＝今日（営業日）〜来月の末日（lib/nox/mine/wish-deadline）で、定休日でも提出済み（pending／accepted）でもない日（休みの希望は締切と確定の日も外す＝blocked）。
//   ★裁定589-d（0277・R2b・2026-12-07）: 期間の柵（shift_open_periods_mine・isDateSelectable・initialMonthOf）は外した。
//   時間＝一括既定（店の営業時間は cast から読めない＝RLS パターン2・未設定なら 20:00〜26:00）＋日別の上書き。提出＝選択日を昇順に逐次 shift_wish_submit（非原子）。
import { inWishRange } from "./wish-deadline";
import { WISH_STATE_LABEL } from "../shift/wish-state"; // ★裁定345: 4 段の語
import { daysInMonthOf } from "../month"; // ★便 X13-H H-9: 暦月の日付は 1 か所で

export const DEFAULT_START = "20:00";
export const DEFAULT_END = "26:00";
export type WishStatus = "pending" | "accepted" | "rejected" | "withdrawn";
export type WishLike = { id: string; date: string; start_hm: string; end_hm: string; status: string };
export type Times = { start: string; end: string };
/** 選択＝日付→日別上書き（null＝一括既定を使う） */
export type Selection = Record<string, Times | null>;

/** 'YYYY-MM' の月グリッド（先頭は日曜・空きは null） */
export function monthCellsOf(month: string): (string | null)[] {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const n = daysInMonthOf(month);
  const cells: (string | null)[] = Array.from({ length: first.getUTCDay() }, () => null);
  for (let d = 1; d <= n; d++) cells.push(`${month}-${String(d).padStart(2, "0")}`);
  return cells;
}
export function monthAfterOf(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** 生きている希望（1 日 1 枠＝DB の部分 unique と同じ範囲） */
export const isLiveWish = (status: string): boolean => status === "pending" || status === "accepted";

/** 提出済みの印: 審査中／採用／見送り（取下げは印なし）＝★裁定345: 語は lib/nox/shift/wish-state.ts の 4 段と同じ（カレンダーは shifts を持たないため「採用」まで） */
export function wishMarkOf(status: string | null | undefined): string | null {
  if (status === "pending") return WISH_STATE_LABEL.pending;
  if (status === "accepted") return "採用";
  if (status === "rejected") return WISH_STATE_LABEL.rejected;
  return null;
}

/** 活性日: today（営業日）〜lastDay（来月の末日）∧ 定休日でない ∧ 生きている希望が無い ∧ blocked（休みの締切・確定の日）に無い */
export function activeDaysOf(input: { cells: readonly (string | null)[]; wishes: readonly WishLike[]; closedDates: ReadonlySet<string>; today: string; lastDay: string; blocked?: { has(k: string): boolean } }): Set<string> {
  const out = new Set<string>();
  const live = new Set(input.wishes.filter((w) => isLiveWish(w.status)).map((w) => w.date));
  for (const ymd of input.cells) {
    if (!ymd || !inWishRange(ymd, input.today, input.lastDay)) continue;
    if (input.blocked?.has(ymd)) continue;
    if (input.closedDates.has(ymd) || live.has(ymd)) continue;
    out.add(ymd);
  }
  return out;
}

/** タップ＝選択／解除（上書きは解除で捨てる）。
 *  ★便 AY2（2026-09-24・裁定290-1）: active（活性日＝activeDaysOf）を渡すと、活性でない日（提出済み pending／accepted・定休日・過去日・来月より先・休みの締切／確定の日）は選択しない（解除は常に可）。 */
export function toggleDay(sel: Selection, ymd: string, active?: ReadonlySet<string>): Selection {
  const next: Selection = { ...sel };
  if (ymd in next) { delete next[ymd]; return next; }
  if (active && !active.has(ymd)) return sel;
  next[ymd] = null;
  return next;
}

/** 日別の上書きを置く（null＝一括に戻す） */
export function setOverride(sel: Selection, ymd: string, times: Times | null): Selection {
  if (!(ymd in sel)) return sel;
  return { ...sel, [ymd]: times };
}

/** 提出する行＝選択日を昇順に・時間は日別上書き > 一括既定 */
export function composeSubmissions(sel: Selection, defaults: Times): { date: string; start_hm: string; end_hm: string }[] {
  return Object.keys(sel).sort().map((date) => {
    const o = sel[date];
    return { date, start_hm: o?.start || defaults.start, end_hm: o?.end || defaults.end };
  });
}

/** 時刻の形式（RPC の 'bad time' と同じ射程＝開始 00:00〜23:59・終了 00:00〜47:59） */
export const HM_START = /^([01]\d|2[0-3]):[0-5]\d$/;
export const HM_END = /^([0-3]\d|4[0-7]):[0-5]\d$/;
export const timesValid = (t: Times): boolean => HM_START.test(t.start) && HM_END.test(t.end);

export type SubmitResult = { date: string; ok: true } | { date: string; ok: false; err: string };
/** 集計「n/m 件を提出しました」・失敗日 */
export function summarizeResults(results: readonly SubmitResult[]): { ok: number; total: number; failed: { date: string; err: string }[]; text: string; kind: "success" | "warn" | "error" } {
  const ok = results.filter((r) => r.ok).length;
  const failed = results.filter((r): r is { date: string; ok: false; err: string } => !r.ok).map((r) => ({ date: r.date, err: r.err }));
  const total = results.length;
  const text = failed.length === 0 ? `${ok}/${total} 件を提出しました` : `${ok}/${total} 件を提出しました（${failed.length} 件は提出できませんでした・赤い日を確認して再提出できます）`;
  return { ok, total, failed, text, kind: failed.length === 0 ? "success" : ok > 0 ? "warn" : "error" };
}

/** 提出後の選択＝成功日を外し失敗日を残す */
export function selectionAfterSubmit(sel: Selection, results: readonly SubmitResult[]): Selection {
  const next: Selection = { ...sel };
  for (const r of results) if (r.ok) delete next[r.date];
  return next;
}
