"use client";
// ★ヘルプの窓 段 1（相談役 12/14 夜）: 画面ごとのヘルプの入口＝頁の見出し（h1）の横のボタン「［？］◯◯で分からない時はこちら」（◯◯＝メニューの名前・字の便 1b の形）。
//   押すと、その画面の上に窓（help-screen-win.tsx）＝別のタブは開かない。
//   出さない時：その画面の「選ぶ」が無い（/help/screen-qa の表の「選ぶ」＝build の screen_map.json だけ・★段 2 で仮の表は外した）・名前を引けない（screen-name.ts が null）・店の端末（/kiosk の下・本人セッション）。
//   ★段 2（相談役 12/15）: 問のある 35 画面と /login に置く（PageHead の helpBtn・MasterPageHead・給与の見出し・レジの床・/mine・報酬設定・初期設定・ログイン）。
//   variant＝"block" は 1 行の幅（/mine の名前のカードの下・/login のフォームの下）。/login は記録を書かない（helpScreenAnonOf）。
//   見た目：濃い（金の地に黒の字・太字）・小さくしない（高さ 40px・14px）。頭に［？］の印。
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { helpEntryHrefOf, helpScreenPicksOf, type HelpPick } from "@/lib/nox/help/entry";
import { helpScreenAnonOf, helpScreenBtnLabelOf, helpScreenNameOf } from "@/lib/nox/help/screen-name";
import { fetchHelpScreenQa } from "@/components/nox/help/help-session";
import HelpScreenWin from "@/components/nox/help/help-screen-win";

export const HELP_SCREEN_BTN_CSS = `
.nox-help-screen-btn { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 16px 0 10px; border-radius: 999px;
  background: var(--gold, #e7c574); color: #15120c; font-size: 14px; font-weight: 800; text-decoration: none; white-space: nowrap; border: 0; cursor: pointer; font-family: inherit; }
.nox-help-screen-btn:hover { filter: brightness(1.06); }
.nox-help-screen-btn:focus-visible { outline: 2px solid var(--ink, #fff); outline-offset: 2px; }
.nox-help-screen-btn .q { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: #15120c; color: var(--gold, #e7c574); font-weight: 900; font-size: 14px; }
.nox-help-screen-slot { display: inline-flex; }
.nox-help-screen-slot.block { display: flex; width: 100%; }
.nox-help-screen-slot.block:has(button) { margin: 0 0 12px; }
.nox-help-screen-slot.block .nox-help-screen-btn { width: 100%; justify-content: center; min-height: 48px; font-size: 15px; }
`;

const kioskNow = (el: Element | null) => window.location.pathname.startsWith("/kiosk") || !!el?.closest('[data-kiosk-person="1"]');
/** 今の画面（道＋?tab= など・店の中の道の形だけ）。合わない時は null */
const fromNow = (path: string): string | null => { const h = helpEntryHrefOf(path, window.location.search); return h.startsWith("/help?from=") ? decodeURIComponent(h.slice("/help?from=".length)) : null; };

export default function HelpScreenBtn({ variant = "inline" }: { variant?: "inline" | "block" } = {}) {
  const path = usePathname() ?? "/";
  const ref = useRef<HTMLSpanElement>(null);
  const [st, setSt] = useState<{ label: string; menu: string; picks: HelpPick[] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const from = fromNow(path);
    const name = helpScreenNameOf(from);
    if (!from || !name || kioskNow(ref.current)) { setSt(null); return; }
    fetchHelpScreenQa().then((m) => { if (!alive) return; const picks = helpScreenPicksOf(m, from); setSt(picks.length > 0 ? { label: helpScreenBtnLabelOf(name.menu, from), menu: name.menu, picks } : null); });
    return () => { alive = false; };
  }, [path]);
  return (
    <span ref={ref} className={"nox-help-screen-slot" + (variant === "block" ? " block" : "")} data-help-screen-slot={variant}>
      <style dangerouslySetInnerHTML={{ __html: HELP_SCREEN_BTN_CSS }} />
      {st && (
        <button type="button" className="nox-help-screen-btn" aria-haspopup="dialog" onClick={() => setOpen(fromNow(path) ?? path)} data-help-screen-btn={path}>
          <span className="q" aria-hidden="true">?</span>{st.label}
        </button>
      )}
      {st && open && <HelpScreenWin menu={st.menu} from={open} picks={st.picks} anon={helpScreenAnonOf(open)} onClose={() => setOpen(null)} />}
    </span>
  );
}
