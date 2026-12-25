"use client";
// ★ヘルプの窓 段 1（相談役 12/14 夜）: 画面ごとのヘルプの入口＝頁の見出し（h1）の横のボタン「［？］◯◯で分からない時はこちら」（◯◯＝メニューの名前・字の便 1b の形）。
//   押すと、その画面の上に窓（help-screen-win.tsx）＝別のタブは開かない。
//   出さない時：その画面の「選ぶ」が無い（/help/screen-qa の表の「選ぶ」＝build の screen_map.json だけ・★段 2 で仮の表は外した）・名前を引けない（screen-name.ts が null）・店の端末（/kiosk の下・本人セッション）。
//   ★段 2（相談役 12/15）: 問のある 35 画面と /login に置く（PageHead の helpBtn・MasterPageHead・給与の見出し・レジの床・/mine・報酬設定・初期設定・ログイン）。
//   variant＝"block" は 1 行の幅（/mine の名前のカードの下・/login のフォームの下）。/login は記録を書かない（helpScreenAnonOf）。
//   見た目：濃い（金の地に黒の字・太字）・小さくしない（高さ 40px・14px）。頭に［？］の印。
//   ★紙 A（相談役 12/17 15:33 の 2・決め 1）: 金の枠・金の字・頭に本の絵・終わりに ›（高さ 40・14px は前のまま）。
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { helpEntryHrefOf, helpScreenPicksOf, type HelpPick } from "@/lib/nox/help/entry";
import { helpScreenAnonOf, helpScreenBtnLabelOf, helpScreenNameOf } from "@/lib/nox/help/screen-name";
import { fetchHelpScreenQa } from "@/components/nox/help/help-session";
import HelpScreenWin from "@/components/nox/help/help-screen-win";

export const HELP_SCREEN_BTN_CSS = `
.nox-help-screen-btn { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 14px 0 12px; border-radius: 999px;
  background: var(--primary-soft, rgba(47,127,231,.15)); color: var(--primary, #2f7fe7); font-size: 14px; font-weight: 800; text-decoration: none; white-space: nowrap; border: 1.5px solid var(--primary, #2f7fe7); cursor: pointer; font-family: inherit; box-sizing: border-box; }
.nox-help-screen-btn:hover { background: rgba(47, 127, 231, .25); } /* ★便 C の n（12/19 17:39）: 金 → 青（押せる物の色・金は題だけ） */
.nox-help-screen-btn:focus-visible { outline: 2px solid var(--ink, #fff); outline-offset: 2px; }
.nox-help-screen-btn .bk { width: 18px; height: 18px; flex-shrink: 0; }
.nox-help-screen-btn .gt { font-weight: 900; margin-left: -2px; }
.nox-help-screen-slot { display: inline-flex; }
.nox-help-screen-slot.block { display: flex; width: 100%; }
.nox-help-screen-slot.block:has(button) { margin: 0 0 12px; }
.nox-help-screen-slot.block .nox-help-screen-btn { width: 100%; justify-content: center; min-height: 48px; font-size: 15px; }
.nox-help-screen-btn .hl, .nox-help-screen-btn .hs { display: none; }
/* ★見やすさ 2 の O（相談役 12/18 12:04・13:32）: 頁の頭（PageHead・MasterPageHead・レジ）の題の行では、題の右の端に枠の無い金の字「（本の印）使い方・よくある質問 ›」・押せる高さ 44。
   390 で題が 6 字以上（data-title-long）の時は「使い方 ›」に短くする。字の中身（画面の名前の入った字）は aria-label に残す */
.nox-pagehead-titlerow .nox-help-screen-slot, .nox-pthead .title .nox-help-screen-slot { margin-left: auto; flex: 0 0 auto; }
.nox-pagehead-titlerow .nox-help-screen-btn, .nox-pthead .title .nox-help-screen-btn { border-color: transparent; min-height: 44px; padding: 0 2px 0 6px; }
.nox-pagehead-titlerow .nox-help-screen-btn .lb, .nox-pthead .title .nox-help-screen-btn .lb { display: none; }
.nox-pagehead-titlerow .nox-help-screen-btn .hl, .nox-pthead .title .nox-help-screen-btn .hl { display: inline; }
@media (max-width: 600px) {
  [data-title-long="1"] .nox-help-screen-btn .hl { display: none !important; }
  [data-title-long="1"] .nox-help-screen-btn .hs { display: inline !important; }
}
`;

const kioskNow = (el: Element | null) => window.location.pathname.startsWith("/kiosk") || !!el?.closest('[data-kiosk-person="1"]');
/** 今の画面（道＋?tab= など・店の中の道の形だけ）。合わない時は null */
const fromNow = (path: string): string | null => { const h = helpEntryHrefOf(path, window.location.search); return h.startsWith("/help?from=") ? decodeURIComponent(h.slice("/help?from=".length)) : null; };

export default function HelpScreenBtn({ variant = "inline", word }: { variant?: "inline" | "block"; /** ★設定の入口の便: 題の行の字を替える（動きは同じ） */ word?: string } = {}) {
  const path = usePathname() ?? "/";
  const ref = useRef<HTMLSpanElement>(null);
  const [st, setSt] = useState<{ label: string; menu: string; picks: HelpPick[] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [hash, setHash] = useState(""); // ★夜便の足し 3 の 1（相談役 12/17 18:22）: /master/system は # で名前が変わる（#secrets＝権限・情報管理）
  useEffect(() => { const on = () => setHash(window.location.hash); on(); window.addEventListener("hashchange", on); window.addEventListener("nox-help-hash", on); return () => { window.removeEventListener("hashchange", on); window.removeEventListener("nox-help-hash", on); }; }, [path]);
  useEffect(() => {
    let alive = true;
    const from = fromNow(path);
    const name = helpScreenNameOf(from, hash);
    if (!from || !name || kioskNow(ref.current)) { setSt(null); return; }
    fetchHelpScreenQa().then((m) => { if (!alive) return; const picks = helpScreenPicksOf(m, from); setSt(picks.length > 0 ? { label: helpScreenBtnLabelOf(name.menu, from), menu: name.menu, picks } : null); });
    return () => { alive = false; };
  }, [path, hash]);
  return (
    <span ref={ref} className={"nox-help-screen-slot" + (variant === "block" ? " block" : "")} data-help-screen-slot={variant}>
      <style dangerouslySetInnerHTML={{ __html: HELP_SCREEN_BTN_CSS }} />
      {st && (
        <button type="button" className="nox-help-screen-btn" aria-haspopup="dialog" aria-label={word ?? st.label} onClick={() => setOpen(fromNow(path) ?? path)} data-help-screen-btn={path}>
          <svg className="bk" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path d="M2.5 3.5c2.2-.6 4.4-.4 6.5.9v10.2c-2.1-1.3-4.3-1.5-6.5-.9z M15.5 3.5c-2.2-.6-4.4-.4-6.5.9v10.2c2.1-1.3 4.3-1.5 6.5-.9z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg><span className="lb">{st.label}</span><span className="hl" aria-hidden="true">{word ?? "使い方・よくある質問"}</span><span className="hs" aria-hidden="true">{word ?? "使い方"}</span><span className="gt" aria-hidden="true">›</span>
        </button>
      )}
      {st && open && <HelpScreenWin menu={st.menu} from={open} picks={st.picks} anon={helpScreenAnonOf(open)} onClose={() => setOpen(null)} />}
    </span>
  );
}
