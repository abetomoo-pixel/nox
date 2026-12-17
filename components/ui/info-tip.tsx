"use client";

// ★2026-11-16（B6・店舗設定の作り直し＝試作 index6.html の「i」）: 項目の横の ⓘ＝押すと補足が開く（もう一度押すと閉じる）。
//   補足は最小限にして項目の横に置く（画面の文字を減らす）。キーボードでも開ける（button）・読み上げは aria-expanded。
import { useId, useState, type ReactNode } from "react";
import HelpIcon from "@/components/nox/help/help-icon";

// ★紙 A（相談役 12/17 15:33 の 2）: gold＝項目のヘルプと同じ金の「ⓘ＋言葉」（HelpQ の鍵に問の番号が無い所・CSS は HelpQ が置く .nox-helpq）。gold でない所（店舗設定の ⓘ など）は前のまま。
export default function InfoTip({ children, label = "説明", gold = false, word = null }: { children: ReactNode; label?: string; gold?: boolean; word?: string | null }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      {gold ? (<button type="button" className={word ? "nox-helpq" : "nox-helpq only"} aria-expanded={open} aria-controls={id} aria-label={label} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((v) => !v); }} data-infotip="1" data-help-word={word ?? ""}><HelpIcon />{word}</button>) : (
      <button type="button" className="nox-infotip" aria-expanded={open} aria-controls={id} aria-label={label} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((v) => !v); }} data-infotip="1">i</button>)}
      {open && <span id={id} className="nox-infotip-body" role="note">{children}</span>}
    </>
  );
}
