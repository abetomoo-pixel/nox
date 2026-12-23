"use client";
// ★上の段の便（相談役 12/23 午後・見本 NOX-calendar）: シフト作成の月の行と週の行＝同じ形。
//   左「‹ 11月」（‹ 前週）・中央「2026年12月」（12/21 〜 12/27）・右「今月」「1月 ›」（今週・次週 ›）。枠なしの青い字・押せる高さ 44。
//   ほかの画面の月の行（components/nox/month-nav.tsx）は変えない＝シフト作成だけの形。
import { ymLabelOf, ymShift } from "@/lib/nox/ui/month-nav";

export default function ShiftCalNav({ kind, label, prev, now, next, onPrev, onNow, onNext, offPrev = false, offNow = false, offNext = false }: {
  kind: "month" | "week"; label: string; prev: string; now: string; next: string;
  onPrev: () => void; onNow: () => void; onNext: () => void; offPrev?: boolean; offNow?: boolean; offNext?: boolean;
}) {
  const unit = kind === "month" ? "月" : "週";
  return (
    <div className="nox-scal-nav" data-scal-nav={kind}>
      <button type="button" disabled={offPrev} onClick={onPrev} aria-label={`前の${unit}`} data-scal-prev="1" data-plan-prev={kind === "week" ? "1" : undefined}>‹ {prev}</button>
      <b className="num" data-scal-label="1" data-plan-wlabel={kind === "week" ? "1" : undefined}>{label}</b>
      <span>
        <button type="button" disabled={offNow} onClick={onNow} data-scal-now="1" data-plan-thisweek-n={kind === "week" ? "1" : undefined}>{now}</button>
        <button type="button" disabled={offNext} onClick={onNext} aria-label={`次の${unit}`} data-scal-next="1" data-plan-next={kind === "week" ? "1" : undefined}>{next} ›</button>
      </span>
    </div>
  );
}

/** 月の行（シフト作成の月カレンダー） */
export function ShiftMonthRow({ ym, today, disabled, onChange }: { ym: string; today: string; disabled: boolean; onChange: (ym: string) => void }) {
  const m = (d: number) => `${Number(ymShift(ym, d).slice(5, 7))}月`;
  return <ShiftCalNav kind="month" label={ymLabelOf(ym)} prev={m(-1)} now="今月" next={m(1)} offPrev={disabled} offNow={disabled} offNext={disabled}
    onPrev={() => onChange(ymShift(ym, -1))} onNow={() => onChange(today.slice(0, 7))} onNext={() => onChange(ymShift(ym, 1))} />;
}
