// ★0321（案 2・Agoora 12/15「作る」）: 給与を確定（finalized）・支払い済み（paid）にした期の窓に入る日は、キャストの勤怠とシフトを直さない（確定を解除してから）。
//   DB の側＝cast_pay_locked_on（0321・内部専用）と同じ線：run の期の窓＝凍結の period_start／period_end、無ければ period（'YYYY-MM'）の月の初日〜末日（period_bounds と同じ）。
//   画面の側はこの純関数で「追加」「削除」を出さない（確定シフトの日の窓）。本当の防御は RPC の断り（'cast pay finalized'）。
//   DB と通信を持たない。

/** RPC の断りの語（0321 の 11 本が同じ語で断る。'period finalized' はほかの 8 本の mig が別の字で使う＝分けた） */
export const CAST_PAY_LOCKED_ERR = "cast pay finalized";
/** 断りの字（相談役 12/15 の足し 1：ボタンの字「確定を解除」にそろえる） */
export const CAST_PAY_LOCKED_MSG = "給与を確定した月です。直す時は、給与で確定を解除してください";
/** シフトの画面の状態の字（字は増やさない＝状態だけ） */
export const CAST_PAY_LOCKED_STATE = "確定済みの月";

export type PayRunWindowRow = { period?: string | null; period_start?: string | null; period_end?: string | null; status?: string | null };
export type PayLockWindow = { start: string; end: string };

const YM = /^\d{4}-(0[1-9]|1[0-2])$/;
const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** 'YYYY-MM' の月の初日と末日（period_bounds と同じ・形が違えば null） */
export function monthBoundsOf(period: string | null | undefined): PayLockWindow | null {
  if (!period || !YM.test(period)) return null;
  const [y, m] = period.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${period}-01`, end: `${period}-${String(last).padStart(2, "0")}` };
}

/** 確定・支払い済みの run の行 → 期の窓（凍結の窓が先・無ければ月の窓。status が分かる行は finalized／paid だけ） */
export function payLockWindowsOf(rows: readonly PayRunWindowRow[] | null | undefined): PayLockWindow[] {
  const out: PayLockWindow[] = [];
  for (const r of rows ?? []) {
    if (r.status != null && r.status !== "finalized" && r.status !== "paid") continue;
    const mb = monthBoundsOf(r.period ?? null);
    const start = r.period_start && YMD.test(r.period_start) ? r.period_start : mb?.start;
    const end = r.period_end && YMD.test(r.period_end) ? r.period_end : mb?.end;
    if (start && end && start <= end) out.push({ start, end });
  }
  return out;
}

/** その日（'YYYY-MM-DD'）が確定した期の窓に入るか */
export function payLockedOn(date: string | null | undefined, wins: readonly PayLockWindow[]): boolean {
  if (!date || !YMD.test(date)) return false;
  return wins.some((w) => date >= w.start && date <= w.end);
}
