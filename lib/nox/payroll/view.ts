// ★夜間便 N3（2026-09-24・週末バックログ 4＝給与の表示・文言）: /payroll 系の表示だけの純関数（DB を知らない・金額の再計算をしない）。
//   AV-1 日付は M/D・期は YYYY/M／AV-4 退勤の記録が無い勤務の警告文／AV-2 確定済み run は凍結値（payslips）をそのまま行にする。
import type { PayrollCsvPay } from "./csv";
import { readFrozenAdjustments, totalDeductionsOf, dailyPaidOf, withholdingTotalOf } from "./adjust"; // ★251: 日払い済みは控除計の外（dailyPaidOf）

/** 'YYYY-MM' → 'YYYY/M'（期の表示・形が違えばそのまま） */
export function fmtPeriodYM(period: string | null | undefined): string {
  if (!period) return "—";
  const m = /^(\d{4})-(\d{2})$/.exec(period);
  return m ? `${m[1]}/${Number(m[2])}` : period;
}

/** 'YYYY-MM-DD' → 'M/D'（日付の表示・形が違えばそのまま。年は title 等で補う） */
export function fmtMD(ymd: string | null | undefined): string {
  if (!ymd) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  return m ? `${Number(m[2])}/${Number(m[3])}` : ymd;
}

/** 退勤の記録が無い勤務（in はあるが out が無い営業日）の集計＝警告文と一覧（キャスト名・M/D）。0 件なら null */
export function missingOutSummaryOf(rows: readonly { castName: string; missingOutDates?: readonly string[] }[]): { count: number; text: string; items: { castName: string; date: string; md: string }[] } | null {
  const items: { castName: string; date: string; md: string }[] = [];
  for (const r of rows) for (const d of r.missingOutDates ?? []) items.push({ castName: r.castName, date: d, md: fmtMD(d) });
  if (items.length === 0) return null;
  items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.castName.localeCompare(b.castName, "ja")));
  return { count: items.length, text: `退勤の記録が無い勤務が ${items.length} 件`, items };
}

/** ★便 M-10（Agoora 確定 10/26 ⑧）: シフト無し出勤＝「シフト無し出勤 n 日（時給なし）」＋行（名前・日付・当日追加配置へのリンク） */
export function noShiftSummaryOf(rows: readonly { castId: string; castName: string; noShiftDates?: readonly string[]; taxMode?: string | null }[]): { count: number; text: string; items: { castId: string; castName: string; date: string; md: string; href: string; paid: boolean }[] } | null {
  const items: { castId: string; castName: string; date: string; md: string; href: string; paid: boolean }[] = [];
  for (const r of rows) for (const d of r.noShiftDates ?? []) items.push({ castId: r.castId, castName: r.castName, date: d, md: fmtMD(d), href: noShiftAddHrefOf(d, r.castId), paid: true }); // ★裁定501-8: 委託も時給を付ける
  if (items.length === 0) return null;
  items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.castName.localeCompare(b.castName, "ja")));
  // ★裁定431 ⑥（Agoora 確定 10/26）: 雇用＝打刻の時間で時給を付ける（確認のみ）／委託＝時給なし・当日追加配置で後追い
  // ★裁定501-8（2026-11-16）: 委託も雇用も、確定シフトが無い日は打刻の出勤〜退勤の時間で時給を付ける（退勤の打刻が無い日は時間なし）
  return { count: items.length, text: `シフト無し出勤 ${items.length} 日（打刻の出勤〜退勤の時間で時給を付けています・退勤の打刻が無い日は時間なし）`, items };
}
/** 当日追加配置へ＝シフト板の今日タブをその日で開き、追加モーダルをそのキャストで開く */
export const noShiftAddHrefOf = (date: string, castId: string): string => `/shift?tab=today&date=${date}&add=1&cast=${castId}`;
/** 給与→勤怠「この月のシフトを開く」＝★裁定589（12/7 夜・R2a）: その月に確定のシフトが 1 件でもあれば確定シフト・無ければ シフト作成→シフト配置（同月・step は 2 段の 2）。旧＝公開済みの期間がある月 */
export const shiftMonthHrefOf = (period: string, hasConfirmed: boolean): string => (hasConfirmed ? `/shift?tab=fixed&ym=${period}` : `/shift?tab=make&step=2&ym=${period}`);

export type FrozenSlip = { cast_id: string; net: number; breakdown_json: { pay: PayrollCsvPay; extras?: { amount: number }[]; cast_name?: string } & Record<string, unknown> };
export type FrozenRow = {
  castId: string; castName: string; net: number; taxMode: string; anomalyCount: number;
  arDeductTotal?: number; advDeductTotal?: number; okuriDeductTotal?: number;
  adjustmentsShown?: { reason: string; amount: number; before_withholding: boolean }[]; adjustmentsHiddenTotal?: number;
  breakdown: { pay: PayrollCsvPay; extras: { amount: number }[]; prior_months?: unknown[] }; // ★0239（裁定511-8a）: 前の月の分（凍結にあるときだけ）
  frozen: true;
};

/** 確定済み run の payslips（凍結値）→ 明細表の行。再計算なし＝pay／extras／net をそのまま写す。
 *  凍結名（cast_name）が 1 行でも欠ける（B5 以前の旧 payslip）なら null＝従来どおりプレビューで表示（現在名の取得＝fetch を増やさない）。 */
export function frozenRowsOf(slips: readonly FrozenSlip[]): FrozenRow[] | null {
  if (slips.length === 0) return null;
  if (slips.some((s) => !s.breakdown_json?.cast_name)) return null;
  return slips.map((s) => {
    const pay = s.breakdown_json.pay;
    const adj = readFrozenAdjustments(s.breakdown_json);
    return {
      castId: s.cast_id, castName: s.breakdown_json.cast_name as string, net: s.net, taxMode: (pay as { taxMode?: string }).taxMode ?? "", anomalyCount: 0, // taxMode＝凍結 PayResult のキー（0075 と同じ読み口）
      arDeductTotal: pay.arDeduct, advDeductTotal: pay.advanceDeduct, okuriDeductTotal: pay.okuriDeduct,
      adjustmentsShown: [...adj.before, ...adj.after], adjustmentsHiddenTotal: adj.hiddenTotal,
      breakdown: { pay, extras: s.breakdown_json.extras ?? [], ...(Array.isArray(s.breakdown_json.prior_months) && s.breakdown_json.prior_months.length ? { prior_months: s.breakdown_json.prior_months as unknown[] } : {}) }, // ★0239（裁定511-8a）
      frozen: true,
    };
  });
}

/** ★裁定303 追補1（2026-09-25）: 確定済み run の合計サマリ＝凍結値の Σ のみ。総支給＝Σpay.gross（extras は gross 内在＝裁定26・足さない）。
 *  欠落キーは 0 扱い（payroll_finalize は実績ゼロの cast に {"net":0} を書く）。率計算も丸め直しも net との整合補正もしない。 */
export function runSummaryOf(slips: readonly { net: number; breakdown_json: { pay: Partial<PayrollCsvPay> } }[]): { gross: number; ded: number; wh: number; net: number; n: number; /** ★251: 日払い済みの和（控除計 ded には入れない） */ daily: number } {
  const z = (v: number | undefined) => v ?? 0;
  let gross = 0, ded = 0, wh = 0, net = 0, daily = 0;
  for (const sl of slips) {
    const pay = sl.breakdown_json.pay as PayrollCsvPay;
    gross += z(pay.gross);
    ded += totalDeductionsOf(pay);
    wh += withholdingTotalOf(pay); // ★裁定571: 前半分の源泉 W1 も足す（無い人は withholding のまま）
    net += z(sl.net);
    daily += dailyPaidOf(pay); // ★251（Agoora 2026-11-29・案 B）: 凍結値の和（控除計とは別・無い人は 0）
  }
  return { gross, ded, wh, net, n: slips.length, daily };
}

/** 表示用: 凍結行の控除計（adjust.ts の 1 本の式＝再計算ではなく凍結値の Σ） */
export const frozenDeductionOf = (pay: PayrollCsvPay): number => totalDeductionsOf(pay);

/** ★0214（起票158 の 2・相談役 11/25 の D5）: 閉じていない休憩のまま退勤がある日（休憩開始から退勤までを休憩にした）＝要対応の 1 行。無ければ null */
export function openBreakSummaryOf(rows: readonly { castName: string; openBreakDates?: readonly string[] }[]): { count: number; text: string } | null {
  const items: string[] = [];
  for (const r of rows) for (const d of r.openBreakDates ?? []) items.push(`${r.castName} ${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`);
  return items.length ? { count: items.length, text: `休憩の終了の打刻が無い日が ${items.length} 件あります（休憩の開始から退勤までを休憩にしました・勤怠の表で直せます）: ${items.join("・")}` } : null;
}
