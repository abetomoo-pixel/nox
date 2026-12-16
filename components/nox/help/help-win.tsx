"use client";
// ★字の便 1（Agoora 12/14・判定 6）: ヘルプの窓の枠（箇所ごとの［？］の答えの窓・問い合わせの窓に使う）。店の画面のどこからでも開く。
//   見た目は探す欄の窓（help-search.tsx の HELP_SEARCH_CSS の .nox-help-rd-*）と同じ。帯や Modal（z 50）の上に出す（z 995）。
//   .nox-dark の中へ portal（帯の backdrop-filter が fixed の基準になるのを避ける＝help-entry の前の形と同じ）。× ・Esc・窓の外で閉じる・Tab は窓の中・開いている間は後ろを動かさない。
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { HELP_SEARCH_CSS } from "@/components/nox/help/help-search";
import { lockPageScroll } from "@/lib/nox/ui/page-lock";

const FOCUSABLE = 'a[href], button:not([disabled]), textarea, input:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const HELP_WIN_CSS = `
.nox-help-win-scrim { z-index: 995; }
.nox-help-win .nox-help-rd-head h2 { color: var(--ink); }
@media (max-width: 760px) {
  .nox-help-win-scrim { align-items: flex-end; padding: 0; overflow: hidden; }
  .nox-help-win { width: 100%; height: 90vh; max-height: 90vh; height: 90dvh; max-height: calc(100dvh - env(safe-area-inset-top, 0px)); overflow-y: auto; overscroll-behavior: contain; border-radius: 16px 16px 0 0; border-bottom: 0; padding: 14px 14px 20px; }
}
`;
// ★ヘルプの窓 段 1（相談役 12/14 夜）: 760 以下は下からのシート（高さ 90%・上の角だけ丸い・中は縦に送る）。この枠を使う窓（箇所の［？］・問い合わせ・画面のヘルプの窓）は同じ出方

// ★便 5（Agoora 12/16 15:29 の iPhone の (a)）: 90vh は iPhone の Safari では「上下の帯を引っ込めた時の高さ」＝帯が出ている時は窓の上が画面の外に出て、いちばん上の項目まで戻れなかった。
//   後ろに 90dvh（今の見えている高さ）と上限 100dvh−safe-area を重ねる（dvh を知らない古いブラウザは 90vh のまま）。overscroll-behavior: contain＝窓の端で後ろの画面へ送らない（帯の出入りを起こさない）。
export default function HelpWin({ title, onClose, onBack, children, kind }: { title: string; onClose: () => void; onBack?: (() => void) | null; children: ReactNode; kind: string }) {
  const titleId = `nox-help-win-${useId().replace(/:/g, "")}`;
  const ref = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<Element | null>(null);
  useEffect(() => { setHost(document.querySelector(".nox-dark") ?? document.body); }, []);
  useEffect(() => {
    if (!host) return;
    const unlock = lockPageScroll(); // ★12/16 夜: html と body の両方（後ろの画面を動かさない）
    const back = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>(".nox-help-rd-x")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); return; }
      if (e.key !== "Tab" || !ref.current) return;
      const els = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)]; if (els.length === 0) return;
      const i = els.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); els[els.length - 1].focus(); } else if (!e.shiftKey && i === els.length - 1) { e.preventDefault(); els[0].focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("keydown", onKey, true); unlock(); back?.focus?.(); };
  }, [host, onClose]);
  if (!host) return null;
  return createPortal(
    <>
      <style dangerouslySetInnerHTML={{ __html: HELP_SEARCH_CSS + HELP_WIN_CSS }} />
      <div className="nox-help-rd-scrim nox-help-win-scrim" data-help-win-scrim="1" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div className="nox-help-rd nox-help-win" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref} data-help-win={kind}>
          <div className="nox-help-rd-head">
            {onBack && <button type="button" className="nox-help-rd-back" onClick={onBack} data-help-win-back="1">‹ 戻る</button>}
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="nox-help-rd-x" aria-label="閉じる" onClick={onClose} data-help-win-close="1">×</button>
          </div>
          {children}
        </div>
      </div>
    </>, host);
}
