// ★裁定316（2026-09-29・便 X-8-13）: 給与確定は「期間終了の翌営業日から」。period_end < 今日の営業日 のときだけ確定できる。
//   純関数＝DB を知らない。API（app/api/payroll/finalize）と給与画面（確定ボタンの無効化・文言）が同じ判定を使う。
//   DB 側（payroll_finalize）のガードは mig 0158。プレビュー・内容確認は期間の途中でも可（本関数は確定だけを止める）。
export const PERIOD_NOT_ENDED = "period not ended";
// ★2026-11-29（相談役 02:40・起票183）: 確定の関数 payroll_finalize が計算期間の柵（'bad calc period'＝入店日がその月より後の人の計算期間が月の外）で断ったときの、画面に出す文。
//   判定と止まる動きは変えない（route が関数の英字の文をこの文に替えて返すだけ・状態 500 のまま）。
export const BAD_CALC_PERIOD = "bad calc period";
export const BAD_CALC_PERIOD_NOTE = "入店日より前の打刻があるキャストがいるため、この月を確定できません。キャストの入店日か、打刻を確かめてください。";
// ★起票255（決め ウ・Agoora 2026-11-30 19:07）: 入店日より前に、その月の出勤（in の打刻）がある人がいる月は確定しない。
//   DB の柵＝payroll_finalize の 'work before joined'（docs/tmp/k255_1201/mig）。断られた時の和文は BAD_CALC_PERIOD_NOTE と同じ 1 文。
//   画面は下書きの行の beforeJoinedDates（collect が beforeJoinedDatesOf で作る）から要対応の赤の 1 行（beforeJoinedSummaryOf）を出し、確定のボタンを止める。
export const WORK_BEFORE_JOINED = "work before joined";

/** 入店日より前の出勤の日：in の打刻の営業日のうち「期の初日以上・期の末日以下・計算期間の始まり（＝入店日が期の初日より後なら入店日）より前」。
 *  入店日の当日は数えない・入店日が期の初日以前の人（calcStart＝期の初日）は無し。日付は 'YYYY-MM-DD'（文字列比較＝暦順）・重複なし・昇順 */
export function beforeJoinedDatesOf(inDates: readonly string[], win: { periodStart: string; periodEnd: string }, calcStart: string | null | undefined): string[] {
  if (!calcStart || calcStart <= win.periodStart) return [];
  return [...new Set(inDates)].filter((d) => d >= win.periodStart && d <= win.periodEnd && d < calcStart).sort();
}

/** 要対応の赤の 1 行（その月に 1 人でもいれば）。人は名前の順・日は M/D。無ければ null */
export function beforeJoinedSummaryOf(rows: readonly { castName: string; beforeJoinedDates?: readonly string[] }[]): { count: number; text: string; short: string } | null {
  const hit = rows.filter((r) => (r.beforeJoinedDates?.length ?? 0) > 0).slice().sort((a, b) => a.castName.localeCompare(b.castName, "ja"));
  if (hit.length === 0) return null;
  const who = hit.map((r) => `${r.castName}（${[...r.beforeJoinedDates!].sort().map(mdLabelOf).join("・")}）`).join("、");
  return {
    count: hit.length,
    text: `入店日より前の出勤がある人がいるため、この月は確定できません：${who}。キャストの入店日か打刻を直してください`,
    short: `入店日より前の出勤がある人が ${hit.length} 人いるため確定できません`,
  };
}

/** 'YYYY-MM-DD' → 'M/D'（先頭 0 なし） */
export const mdLabelOf = (ymd: string): string => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;

/** 確定できない理由の文言（ボタンの非活性の注記・API の 400・DB の 'period not ended' で同文） */
export const notEndedMessageOf = (periodEnd: string): string => `期間終了（${mdLabelOf(periodEnd)}）の翌日から確定できます`;

export type FinalizeGuard = { ok: true } | { ok: false; code: typeof PERIOD_NOT_ENDED; message: string };

/** periodEnd・bizToday は 'YYYY-MM-DD'（文字列比較＝暦順）。periodEnd < bizToday のときだけ ok */
export function finalizeGuardOf(periodEnd: string, bizToday: string): FinalizeGuard {
  if (periodEnd < bizToday) return { ok: true };
  return { ok: false, code: PERIOD_NOT_ENDED, message: notEndedMessageOf(periodEnd) };
}
