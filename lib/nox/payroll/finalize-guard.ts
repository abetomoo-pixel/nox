// ★裁定316（2026-09-29・便 X-8-13）: 給与確定は「期間終了の翌営業日から」。period_end < 今日の営業日 のときだけ確定できる。
//   純関数＝DB を知らない。API（app/api/payroll/finalize）と給与画面（確定ボタンの無効化・文言）が同じ判定を使う。
//   DB 側（payroll_finalize）のガードは mig 0158。プレビュー・内容確認は期間の途中でも可（本関数は確定だけを止める）。
export const PERIOD_NOT_ENDED = "period not ended";
// ★2026-11-29（相談役 02:40・起票183）: 確定の関数 payroll_finalize が計算期間の柵（'bad calc period'＝入店日がその月より後の人の計算期間が月の外）で断ったときの、画面に出す文。
//   判定と止まる動きは変えない（route が関数の英字の文をこの文に替えて返すだけ・状態 500 のまま）。
export const BAD_CALC_PERIOD = "bad calc period";
export const BAD_CALC_PERIOD_NOTE = "入店日より前の打刻があるキャストがいるため、この月を確定できません。キャストの入店日か、打刻を確かめてください。";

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
