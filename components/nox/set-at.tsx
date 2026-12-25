"use client";
// ★設定の入口の便（相談役 12/25 15:30・紙の 5「場所へ着く作り」）: ?at=<場所> の枠まで、そっと送って、枠を青く 2 秒だけ光らせる。
//   印＝<AtMark id>（すぐ後ろの枠）か、今ある id。畳んだ中なら開く。遅れて出る枠のために 6 秒まで探し、無ければ何もしない。
//   表示だけ＝設定の値・保存・権限には触れない。
import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const WAIT_MS = 6000;
const ON_MS = 2000;
export const SET_AT_CSS = `
.nox-at-on { outline: 2px solid var(--primary) !important; outline-offset: 2px; border-radius: 10px; }
`;

/** 場所の印 → 光らせる枠（まだ出ていない・枠が無い＝null） */
export function setAtTargetOf(root: Document, at: string): HTMLElement | null {
  if (!/^[A-Za-z][A-Za-z0-9-]{0,40}$/.test(at)) return null;
  const mark = root.querySelector<HTMLElement>(`[data-at="${at}"]`);
  if (!mark) return root.getElementById(at);
  const next = mark.nextElementSibling as HTMLElement | null;
  return next && !next.hasAttribute("data-at") ? next : null;
}

export default function SetAt() {
  const pathname = usePathname();
  const at = useSearchParams()?.get("at") ?? "";
  useEffect(() => {
    if (!at) return;
    const t0 = Date.now();
    let off: ReturnType<typeof setTimeout> | undefined;
    let el: HTMLElement | null = null;
    const look = () => {
      el = setAtTargetOf(document, at);
      if (!el) { if (Date.now() - t0 > WAIT_MS) clearInterval(iv); return; }
      clearInterval(iv);
      for (let p: HTMLElement | null = el; p; p = p.parentElement) if (p instanceof HTMLDetailsElement) p.open = true;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.style.scrollMarginTop = "88px";
      el.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
      el.classList.add("nox-at-on");
      off = setTimeout(() => el?.classList.remove("nox-at-on"), ON_MS);
    };
    const iv = setInterval(look, 150);
    look();
    return () => { clearInterval(iv); if (off) clearTimeout(off); el?.classList.remove("nox-at-on"); };
  }, [pathname, at]);
  return at ? <style dangerouslySetInnerHTML={{ __html: SET_AT_CSS }} /> : null;
}
