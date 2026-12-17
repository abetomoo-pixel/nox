"use client";
// ★ヘルプの入口（2 本目・相談役 12/10 18:15 の夜便・下書き）: 帯の丸い「？」。
//   出す所＝店の殻（デモも）・キャストのマイページ・初期設定（完了画面も）。店の端末（本人として入っている間）と運営の画面には出さない（置く側で決める）。
//   ★字の便 1（Agoora 12/14・7-6）: 右から出る窓をやめ、別のタブで開く（今の画面の入力は消えない）。
//   ★字の便 1b（Agoora 12/14）: 帯の［？］はどの画面でも同じ＝/help（トップ）を開く（?from は付けない・丸い「？」のまま・字は付けない）。
//   画面ごとの入口は、画面の中（見出しの横）の「◯◯で分からない時はこちら」（help-screen-btn.tsx）。
//   role は今は使わない。呼ぶ所の形を変えないために受けておく。
import { HELP_ENTRY_LABEL_NEWTAB, HELP_NEWTAB_PROPS, HELP_TOP_HREF } from "@/lib/nox/help/entry";

export const HELP_ENTRY_CSS = `
.nox-help-entry-btn { font-weight: 900; font-size: 15px; text-decoration: none; display: inline-grid; place-items: center; color: inherit; }
.nox-help-entry-btn.gold { display: inline-flex; gap: 5px; color: var(--gold, #e7c574); border-color: var(--gold, #e7c574); font-size: 13px; font-weight: 800; max-width: none; overflow: visible; }
.nox-help-entry-btn.gold .q { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid currentColor; font-size: 12px; font-weight: 900; line-height: 1; box-sizing: border-box; }
@media (max-width: 700px) { .nox-setup-bar .nox-help-entry-setup { order: 2; } .nox-setup-bar .save { order: 3; } }
`;

/** variant＝"header"（店の殻・マイページの帯＝.nox-hdrbtn の丸）／"setup"（初期設定の上の帯） */
export default function HelpEntry({ variant = "header" }: { variant?: "header" | "setup"; role?: string | null }) {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: HELP_ENTRY_CSS }} />
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- 別のタブで開く（決め）＝読み直す移動 */}
      {/* ★紙 A（相談役 12/17 15:33 の 2）: 金の「？ ヘルプ」（390／375 も字を出す） */}
      <a href={HELP_TOP_HREF} {...HELP_NEWTAB_PROPS} className={variant === "header" ? "nox-hdrbtn nox-help-entry-btn gold" : "nox-hdrbtn nox-help-entry-btn gold nox-help-entry-setup"}
        aria-label={HELP_ENTRY_LABEL_NEWTAB} title={HELP_ENTRY_LABEL_NEWTAB} data-help-entry={variant}>
        <span className="q" aria-hidden="true">?</span><span aria-hidden="true">ヘルプ</span>
      </a>
    </>
  );
}
