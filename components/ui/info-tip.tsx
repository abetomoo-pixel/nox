"use client";

// ★2026-11-16（B6・店舗設定の作り直し＝試作 index6.html の「i」）: 項目の横の ⓘ＝押すと補足が開く（もう一度押すと閉じる）。
//   補足は最小限にして項目の横に置く（画面の文字を減らす）。キーボードでも開ける（button）・読み上げは aria-expanded。
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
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

/** ★言葉の便（相談役 12/22 夕の 13）: 「行の下に開く」形＝題（left）とボタンの行は動かさず、説明は行のすぐ下に箱の幅いっぱいで出す。
 *   開いている間はボタンの字が「閉じる」。もう一度押す・外を押す・Esc で閉じる。ボタンの幅は 2 つの字の広い方で決める＝開いてもボタンが動かない。
 *   使う所＝横並びで折り返さない行（シフト作成の［使い方］・日報の 2 つ・キャスト管理と顧客管理の赤い帯）。文の中の［？］は上の InfoTip のまま。 */
export type InfoRow = { left?: ReactNode; style?: CSSProperties };
export const INFO_CLOSE_WORD = "閉じる";
export function InfoTipRow({ children, label = "説明", word, row }: { children: ReactNode; label?: string; word: string; row: InfoRow }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", out); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", key); };
  }, [open]);
  const w = (s: string, on: boolean) => <span aria-hidden={on ? undefined : true} style={{ gridArea: "1 / 1", visibility: on ? "visible" : "hidden" }}>{s}</span>;
  return (
    <div ref={box} className="nox-inforow" data-inforow={open ? "open" : "closed"}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, ...row.style }} data-inforow-head="1">
        {row.left}
        <button type="button" className="nox-helpq" aria-expanded={open} aria-controls={id} aria-label={open ? `${label}を${INFO_CLOSE_WORD}` : label} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((v) => !v); }} data-infotip="1" data-help-word={open ? INFO_CLOSE_WORD : word}>
          <HelpIcon /><span style={{ display: "inline-grid", justifyItems: "center" }}>{w(word, !open)}{w(INFO_CLOSE_WORD, open)}</span>
        </button>
      </div>
      {open && <div id={id} className="nox-infotip-body nox-inforow-body" role="note">{children}</div>}
    </div>
  );
}
