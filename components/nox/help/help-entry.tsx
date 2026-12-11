"use client";
// ★ヘルプの入口（2 本目・相談役 12/10 18:15 の夜便・下書き）: 帯の丸い「？」と、右から出る窓（裁定519-PC「手引きの窓は右から」）。
//   出す所＝店の殻（デモも）・キャストのマイページ・初期設定（完了画面も）。店の端末（本人として入っている間）と運営の画面には出さない（置く側で決める）。
//   窓の中＝今の画面の記事を 3 本まで（束の screen_map.json）＋「すべての記事を見る」。記事は別のタブで開く（決め）。0 本の画面は「すべての記事を見る」だけ。
//   記事のリンクは help-newtab.tsx の HelpNewTabLink（素の a・target=_blank）。
//   ★門 6 の下書き（相談役 12/11 14:55 の決め 1）: 束の screen_map を client の束に import しない（店の殻・マイページ・初期設定に配らない）＝窓を開いた時に /help/screens（静的な JSON）を 1 回だけ読む。読めない時は「すべての記事を見る」だけ。
//   窓は .nox-dark の中へ portal（帯の backdrop-filter が fixed の基準になるのを避ける・gvc の通知の窓と同じ形）。
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { HELP_ENTRY_ALL, HELP_ENTRY_LABEL, HELP_ENTRY_TITLE, helpRoleKeyOf, helpScreenArticlesOf, type HelpScreenArticle } from "@/lib/nox/help/entry";
import { HelpNewTabLink } from "@/components/nox/help/help-newtab";

export const HELP_ENTRY_CSS = `
.nox-help-entry-btn { font-weight: 900; font-size: 15px; }
.nox-help-entry-scrim { position: fixed; inset: 0; background: rgba(0,0,0,.55); z-index: 990; }
.nox-help-entry-win { position: fixed; top: 0; right: 0; bottom: 0; width: min(360px, 88vw); z-index: 991; background: var(--bg); border-left: 1px solid var(--line); box-shadow: -12px 0 30px rgba(0,0,0,.5); padding: 18px 18px 24px; box-sizing: border-box; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; }
.nox-help-entry-win h2 { margin: 0; font-size: 16px; font-weight: 800; color: var(--ink); }
.nox-help-entry-win ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.nox-help-entry-win li a { display: block; padding: 11px 12px; border: 1px solid var(--line); border-radius: 9px; color: var(--primary-hover); text-decoration: none; font-size: 14px; line-height: 1.6; }
.nox-help-entry-all { display: flex; justify-content: center; margin-top: 4px; }
.nox-help-entry-all a { padding: 9px 18px; border: 1px solid var(--primary); border-radius: 7px; color: var(--primary-hover); font-weight: 800; font-size: 13.5px; text-decoration: none; white-space: nowrap; }
.nox-help-entry-close { display: flex; justify-content: center; margin-top: auto; }
@media (max-width: 700px) { .nox-setup-bar .nox-help-entry-setup { order: 2; } .nox-setup-bar .save { order: 3; } }
.nox-help-entry-close button { padding: 9px 22px; border: 1px solid var(--line); border-radius: 7px; background: transparent; color: var(--ink); font-size: 13.5px; white-space: nowrap; cursor: pointer; }
`;


/** 画面ごとの記事（/help/screens）を 1 回だけ読む（窓を開いた時・ページの中で使い回す・失敗は null＝次に開いた時に読み直す） */
let screensOnce: Promise<unknown> | null = null;
const loadScreens = (): Promise<unknown> => {
  if (!screensOnce) screensOnce = fetch("/help/screens").then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { if (j === null) screensOnce = null; return j; });
  return screensOnce;
};

/** variant＝"header"（店の殻・マイページの帯＝.nox-hdrbtn の丸）／"setup"（初期設定の上の帯）。
 *  role＝今の人の役（★版 2・決め 2：screen_map の記事に「役」があれば絞る・無ければ今のまま）。渡さない所（初期設定の待ちの画面）は絞らない */
export default function HelpEntry({ variant = "header", role = null }: { variant?: "header" | "setup"; role?: string | null }) {
  const path = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [arts, setArts] = useState<HelpScreenArticle[]>([]);
  const [host, setHost] = useState<Element | null>(null);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    loadScreens().then((map) => { if (alive) setArts(helpScreenArticlesOf(map, path, window.location.search, helpRoleKeyOf(role))); });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => { alive = false; document.removeEventListener("keydown", onKey); };
  }, [open, path, role]);
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: HELP_ENTRY_CSS }} />
      <button type="button" ref={(el) => { if (el && !host) setHost(el.closest(".nox-dark") ?? document.body); }} className={variant === "header" ? "nox-hdrbtn nox-help-entry-btn" : "nox-hdrbtn nox-help-entry-btn nox-help-entry-setup"}
        aria-label={HELP_ENTRY_LABEL} title={HELP_ENTRY_LABEL} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} data-help-entry={variant}>
        <span aria-hidden="true">?</span>
      </button>
      {open && host && createPortal(
        <>
          <div className="nox-help-entry-scrim" onClick={() => setOpen(false)} data-help-entry-scrim="1" />
          <div className="nox-help-entry-win" role="dialog" aria-modal="true" aria-label={HELP_ENTRY_LABEL} data-help-entry-win={arts.length}>
            {arts.length > 0 && <h2>{HELP_ENTRY_TITLE}</h2>}
            {arts.length > 0 && (
              <ul>{arts.map((a) => <li key={a.id}><HelpNewTabLink href={`/help/${a.id}`} data-help-entry-article={a.id}>{a.問い}</HelpNewTabLink></li>)}</ul>
            )}
            <div className="nox-help-entry-all"><HelpNewTabLink href="/help" data-help-entry-all="1">{HELP_ENTRY_ALL}</HelpNewTabLink></div>
            <div className="nox-help-entry-close"><button type="button" onClick={() => setOpen(false)} data-help-entry-close="1">閉じる</button></div>
          </div>
        </>, host)}
    </>
  );
}
