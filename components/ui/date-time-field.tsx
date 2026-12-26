"use client";

// ★日付の欄の便（12/26）: 日付と時刻の欄＝DatePicker と TimeInput を並べる。値はブラウザの「日付と時刻」の欄と同じ形 "YYYY-MM-DDTHH:MM"（空＝未入力）。
//   片方だけ選んだ間は "" を返す（ブラウザの欄と同じ＝半分の値は渡さない）。選んだ片方は部品の中で覚える。
import { useEffect, useRef, useState } from "react";
import DatePicker from "./date-picker";
import TimeInput from "./time-input";

/** "YYYY-MM-DDTHH:MM" → 日付と時刻（形が違えば両方とも空） */
export function dateTimePartsOf(v: string): { d: string; h: string } {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(v ?? "");
  return m ? { d: m[1], h: m[2] } : { d: "", h: "" };
}
/** 両方そろった時だけ値になる */
export const dateTimeValueOf = (d: string, h: string): string => (d && h ? `${d}T${h}` : "");

export default function DateTimeField({ value, onChange, ariaLabel, clearable, disabled, testId }: {
  value: string; onChange: (v: string) => void; ariaLabel: string; clearable?: boolean; disabled?: boolean; testId?: string;
}) {
  const p = dateTimePartsOf(value);
  const [half, setHalf] = useState<{ d: string; h: string }>(p); // 値が "" の間に選んだ片方
  const last = useRef(value); // 自分が最後に返した値。外から替わった時（窓を開き直した・消した）は、覚えた片方も合わせる
  useEffect(() => { if (value !== last.current) { last.current = value; setHalf(dateTimePartsOf(value)); } }, [value]);
  const cur = value ? p : half;
  const set = (n: { d: string; h: string }) => { const v = dateTimeValueOf(n.d, n.h); setHalf(n); last.current = v; onChange(v); };
  return (
    <span className="nox-datetime" role="group" aria-label={ariaLabel} data-date-time={testId ?? "1"}>
      <DatePicker value={cur.d} onChange={(d) => set(d ? { ...cur, d } : { d: "", h: "" })} ariaLabel={`${ariaLabel}（日付）`} clearable={clearable} disabled={disabled} width={164} />
      <TimeInput value={cur.h} onChange={(h) => set({ ...cur, h })} maxHour={23} nextDayMark={false} width={124} ariaLabel={`${ariaLabel}（時刻）`} disabled={disabled} />
    </span>
  );
}
