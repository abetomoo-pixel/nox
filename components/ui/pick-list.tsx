"use client";

// ★レジの便 5（B-5）: 絞り込みの「卓：すべて ▾」＝押すと候補の一覧が開く部品。小窓は日付の部品（date-picker.tsx）と同じ形＝一番近い .nox-dark の直下へ出し、画面の中に収める。
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { lockPageScroll } from "@/lib/nox/ui/page-lock";
import { timePopPlaceOf } from "@/lib/nox/time/hhmm-input";

export default function PickList({ label, value, options, onChange, disabled, allLabel = "すべて", dataName }: {
  label: string; value: string; options: readonly { id: string; name: string }[]; onChange: (id: string) => void;
  disabled?: boolean; allLabel?: string;
  /** 検査と絵の目印（data-<dataName>="1"） */
  dataName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useEffect(() => (open ? lockPageScroll() : undefined), [open]);
  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      const r = btn.current?.getBoundingClientRect(); if (!r) return;
      const h = pop.current?.offsetHeight || 0, below = window.innerHeight - r.bottom, above = r.top;
      setPos(timePopPlaceOf(r, pop.current?.offsetWidth ?? 240, window.innerWidth, window.innerHeight, below < h + 12 && above > below, h || undefined));
    };
    place(); window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, host]);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { const n = e.target as Node; if (!btn.current?.contains(n) && !pop.current?.contains(n)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); btn.current?.focus(); } };
    document.addEventListener("mousedown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  const now = options.find((o) => o.id === value)?.name ?? allLabel;
  const pick = (id: string) => { onChange(id); setOpen(false); };
  return (
    <>
      <button ref={btn} type="button" className={value ? "nox-pl-btn on" : "nox-pl-btn"} disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}で絞る`}
        {...(dataName ? { [`data-${dataName}`]: "1" } : {})}
        onClick={() => { setHost((btn.current?.closest(".nox-dark") as HTMLElement | null) ?? document.body); setOpen((v) => !v); }}>
        <span className="tx">{label}：{now}</span><span aria-hidden="true">▾</span>
      </button>
      {open && host && createPortal(
        <div ref={pop} className="nox-pl-pop" role="listbox" aria-label={label} style={pos ? { left: pos.left, top: pos.top ?? "auto", bottom: pos.bottom ?? "auto" } : { left: 0, top: 0, visibility: "hidden" }}>
          {[{ id: "", name: allLabel }, ...options].map((o) => (
            <button key={o.id || "all"} type="button" role="option" aria-selected={o.id === value} className={o.id === value ? "on" : undefined} onClick={() => pick(o.id)}>{o.name}</button>
          ))}
        </div>, host)}
    </>
  );
}
