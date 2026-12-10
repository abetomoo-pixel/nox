"use client";
// ★ヘルプのページの作り直し（相談役 12/10 17:45・下書き）: タブレット縦（761〜1023px）の「メニュー」＝左のメニューを引き出す（見本 v2 の tablet-toggle）。
//   ほかの幅では CSS で隠れる（殻の HELP_CSS）。開くと body に印・幕を押す・Esc・メニューの中の道を押すと閉じる。
import { useEffect, useState } from "react";

export default function HelpDrawer() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    document.body.classList.toggle("nox-help-nav-open", open);
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const onClick = (e: MouseEvent) => { const el = e.target as HTMLElement | null; if (el?.closest("[data-help-scrim], .nox-help-rail a")) close(); };
    document.addEventListener("keydown", onKey); document.addEventListener("click", onClick);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("click", onClick); document.body.classList.remove("nox-help-nav-open"); };
  }, [open]);
  return (
    <button type="button" className="nox-help-toggle" aria-controls="nox-help-rail" aria-expanded={open} onClick={() => setOpen((v) => !v)} data-help-toggle="1">
      <span aria-hidden="true">☰</span>メニュー
    </button>
  );
}
