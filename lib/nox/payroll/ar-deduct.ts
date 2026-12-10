// ★売掛の束（食い違い 238・239・PLAN_AR_1208・Agoora 12/8「全部推奨で」）: 売掛の給与天引きの純関数（DB を知らない）。
//   collect.ts（どの売掛を読むか・残り）と core.ts（売掛に回す予算）から呼ぶ。お金は整数（円）。
/** 239: 天引きできる残り＝額 − 天引き済み − 回収済み（payroll_finalize の上限 amount − collected と同じ式）。 */
export function arRemainingOf(r: { amount: number; deductedAmount: number; collectedAmount: number }): number {
  return r.amount - r.deductedAmount - r.collectedAmount;
}

/** 238（Q2＝A の安全網）: 引く月（deduct_period、空なら伝票の営業日の月）がその期と同じか前なら、その期の給与で読む。
 *  前の月のまま残った売掛（引く月の給与が先に確定した・印だけで月が空の古い行）を次の給与が拾う＝どの月にも載らない売掛を作らない。
 *  引く月が分からない行（伝票も月も無い）は今と同じく読まない。先の月は読まない。 */
export function arBelongsTo(effPeriod: string | null, period: string): boolean {
  return effPeriod != null && effPeriod <= period;
}

/** Q3＝B: 店の設定 settings_json.ar_deduct_cap_quarter（雇用のキャストは源泉の後の額の 1/4 まで・既定 OFF＝鍵なし。書くのは 0298 の set_store_receivable_policy だけ）。 */
export function arCapQuarterOf(settings: Record<string, unknown> | null | undefined): boolean {
  return settings?.ar_deduct_cap_quarter === true;
}

/** 売掛に回す予算：送り・前借りの後の残り。上限が ON で雇用なら floor(源泉の後の額 / 4) を超えない（社労士 S2・委託と区分なしは上限なし）。 */
export function arBudgetOf(a: { remAfterAdv: number; net0: number; employment: "委託" | "雇用" | null; capQuarter: boolean }): number {
  if (!a.capQuarter || a.employment !== "雇用") return a.remAfterAdv;
  return Math.max(0, Math.min(a.remAfterAdv, Math.floor(Math.max(0, a.net0) / 4)));
}

/** 239: payroll_finalize の 'bad receivable'（下書きの後に売掛へ回収・取り消しが入った・残りを超える額）の画面の字。確定は 1 件も入っていない。 */
export const AR_BAD_RECEIVABLE_TEXT = "売掛の天引きの額が、今の売掛の残りと合いません（下書きの後に回収や印の取り消しが入った時に起きます）。確定はしていません。もう一度「確定」を押すと、今の残りで計算し直します。";
