"use client";
// ★0274 の画面（裁定573-2＝裁定510 の月の形・B13 の 8／9）: 月を 1 つずつ送って選ぶ部品（◀ 「2026 年 12 月分から」 ▶）。値は 'YYYY-MM'。
//   select ではなくボタン（教訓27）・字は折り返さない・min／max の外へは送れない。日付（日）は選ばせない＝送る日付は月の 1 日（呼ぶ側が `${ym}-01` にする）。
import * as t from "@/lib/nox/ui/theme";
import { ymAddOf, planMonthLabelOf, PLAN_MONTH_LOCKED_JA } from "@/lib/nox/cast/plan-switch";

export default function MonthStep({ value, onChange, min, max, disabled, ariaLabel, label = planMonthLabelOf, lockedMin }: {
  value: string; onChange: (ym: string) => void; min?: string | null; max?: string | null; disabled?: boolean; ariaLabel?: string; label?: (ym: string) => string;
  lockedMin?: string | null; // ★0316（食い違い 9）: 給与を確定した月の境（planLockedMinMonthOf）。前の月がこれより前＝◀ を押せない形にして訳の字を出す
}) {
  const prev = ymAddOf(value, -1), next = ymAddOf(value, 1);
  const canPrev = !disabled && (!min || prev >= min), canNext = !disabled && (!max || next <= max);
  const btn = { ...t.btnGhost, ...t.btnSm, minWidth: 40, whiteSpace: "nowrap" as const };
  const prevLocked = !!lockedMin && prev < lockedMin; // ★0316: 前の月は給与を確定済み
  return (
    <span role="group" aria-label={ariaLabel} data-month-step={value} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <button type="button" style={{ ...btn, opacity: canPrev ? 1 : 0.4 }} disabled={!canPrev} onClick={() => onChange(prev)} aria-label="前の月" title={prevLocked ? PLAN_MONTH_LOCKED_JA : undefined}>◀</button>
      <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: "nowrap", minWidth: "9.5em", textAlign: "center" }} data-month-step-label="1">{label(value)}</span>
      <button type="button" style={{ ...btn, opacity: canNext ? 1 : 0.4 }} disabled={!canNext} onClick={() => onChange(next)} aria-label="次の月">▶</button>
      {prevLocked && <span data-month-locked="1" style={{ fontSize: 11, color: "var(--sub)", whiteSpace: "normal" }}>（{ymAddOf(lockedMin as string, -1).replace("-", " 年 ").replace(/ 年 0?(\d+)$/, " 年 $1 月")}まで）{PLAN_MONTH_LOCKED_JA}</span>}
    </span>
  );
}
