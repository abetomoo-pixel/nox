// ★裁定324-1／324-2（0159 client 前倒し・便 L-2-3・2026-09-30）: 勤務時間の計算基準（店設定・2 択）の解決＝純関数（DB を知らない）。
//   stores.settings_json: pay_time_basis（'punch'＝実打刻・既定／'shift'＝確定シフトどおり）・pay_time_basis_next・pay_time_basis_next_from（'YYYY-MM-DD'）。
//   run の計算期間の初日（periodStart）≥ next_from なら next を採用・未満なら現行値。欠損・不正は 'punch'（既存店・golden 不変）。settings_json は書き換えない（昇格はここで吸収）。
// ★起票272（2026-11-29）: 切替の履歴 pay_time_basis_hist（[{ from: 'YYYY-MM-DD', value: 'punch'｜'shift' }]）。もう切り替わった予約を次の予約で上書きするとき、set_store_pay_time_basis が「いつから・どの基準」をここへ残す。
//   引き方＝履歴と今の予約のうち、from が期の初日以前で一番新しいもの。1 つも無ければ pay_time_basis（＝履歴より前の月の基準）。履歴が無い店は前と同じ答え。
export type PayTimeBasis = "punch" | "shift";
export const PAY_TIME_BASIS_DEFAULT: PayTimeBasis = "punch";

const asBasis = (v: unknown): PayTimeBasis | null => (v === "punch" || v === "shift" ? v : null);
const YMD = /^\d{4}-\d{2}-\d{2}$/;
type BasisSwitch = { from: string; value: PayTimeBasis };
/** ★起票272: 履歴（形が合う行だけ・from の古い順）。配列でない・行の形が違う物は無い物として扱う */
function histOf(settings: Record<string, unknown> | null | undefined): BasisSwitch[] {
  const raw = settings?.pay_time_basis_hist;
  const out: BasisSwitch[] = [];
  if (Array.isArray(raw)) for (const e of raw as unknown[]) {
    const o = (e && typeof e === "object" ? e : {}) as { from?: unknown; value?: unknown };
    const v = asBasis(o.value);
    if (v && typeof o.from === "string" && YMD.test(o.from)) out.push({ from: o.from, value: v });
  }
  return out.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
}

export function payTimeBasisOf(settings: Record<string, unknown> | null | undefined, periodStart: string): PayTimeBasis {
  const cur = asBasis(settings?.pay_time_basis) ?? PAY_TIME_BASIS_DEFAULT;
  if (!YMD.test(periodStart)) return cur;
  const next = asBasis(settings?.pay_time_basis_next);
  const from = settings?.pay_time_basis_next_from;
  // 履歴（古い順）の後ろに今の予約を置き、from が期の初日以前で一番新しいものを採る（同じ日なら後ろ＝予約が勝つ）
  const switches = histOf(settings);
  if (next && typeof from === "string" && YMD.test(from)) switches.push({ from, value: next });
  let hit: BasisSwitch | null = null;
  for (const s of switches) if (s.from <= periodStart && (!hit || s.from >= hit.from)) hit = s;
  return hit ? hit.value : cur;
}

// ── 表示用（便 C-1／C-2／C-3・2026-09-30）──
export const PAY_TIME_BASIS_LABEL: Record<PayTimeBasis, string> = { punch: "実打刻", shift: "確定シフトどおり" };
/** 期ヘッダー用の 1 語（C-3）: 実打刻／確定シフト */
export const PAY_TIME_BASIS_SHORT: Record<PayTimeBasis, string> = { punch: "実打刻", shift: "確定シフト" };

export type PayTimeBasisView = { current: PayTimeBasis; next: PayTimeBasis | null; nextFrom: string | null };
/** settings_json → 現在値・予約値・適用日（不正・欠損は既定 'punch'／null）。予約が現在値と同じ・適用日が不正なら予約なし扱い
 *  ★起票272: 現在値＝今の予約の手前で効いている基準（予約の適用日より前の履歴があれば一番新しい履歴・無ければ pay_time_basis）。履歴が無い店は前と同じ */
export function payTimeBasisViewOf(settings: Record<string, unknown> | null | undefined): PayTimeBasisView {
  const next = asBasis(settings?.pay_time_basis_next);
  const from = settings?.pay_time_basis_next_from;
  const ok = !!next && typeof from === "string" && YMD.test(from);
  const before = histOf(settings).filter((e) => !ok || e.from < (from as string));
  const cur = before.length ? before[before.length - 1].value : (asBasis(settings?.pay_time_basis) ?? PAY_TIME_BASIS_DEFAULT);
  return { current: cur, next: ok ? next : null, nextFrom: ok ? (from as string) : null };
}
/** 'YYYY-MM-DD' → 'YYYY/M/D'（★12/02 相談役: 年をまたぐ予約で「1/1」がいつの 1/1 か分からない＝年を出す） */
const ymdOf = (ymd: string) => `${Number(ymd.slice(0, 4))}/${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;
/** 予約の注記「YYYY/M/1 から適用（現在: 実打刻）」。予約なしは null。すでに到来している（today ≥ nextFrom）予約は「YYYY/M/1 から適用中」 */
export function payTimeBasisApplyNoteOf(view: PayTimeBasisView, today?: string): string | null {
  if (!view.next || !view.nextFrom) return null;
  const arrived = typeof today === "string" && today >= view.nextFrom;
  return arrived ? `${ymdOf(view.nextFrom)} から適用中（${PAY_TIME_BASIS_LABEL[view.next]}）` : `${ymdOf(view.nextFrom)} から適用（現在: ${PAY_TIME_BASIS_LABEL[view.current]}）`;
}
/** 保存時の apply: 当店に payroll_runs が 1 行以上あれば 'next'（次の暦月の 1 日から）・0 行なら 'now'（即時＝ウィザード STEP 3 と同じ） */
export const payTimeBasisApplyOf = (runCount: number): "next" | "now" => (runCount > 0 ? "next" : "now");
