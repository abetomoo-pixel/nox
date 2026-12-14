"use client";
// ★ヘルプの入口（2 本目・相談役 12/10 18:15 の夜便・下書き）: 帯の丸い「？」。
//   出す所＝店の殻（デモも）・キャストのマイページ・初期設定（完了画面も）。店の端末（本人として入っている間）と運営の画面には出さない（置く側で決める）。
//   ★字の便 1（Agoora 12/14・当てる形_問い合わせの窓 7-6 の決め）: 右から出る窓をやめ、/help?from={今の画面} を別のタブで開く（今の画面の入力は消えない）。
//   /help の頭に、今の画面の問だけを 5 問＋「この画面の質問をすべて見る」（help-index.tsx・表は /help/screen-qa）。今の画面の行が無い時は節ごと出さない。
//   role は今は使わない（役で絞るのは /help の答えの窓の「この画面を開く」の柵）。呼ぶ所の形を変えないために受けておく。
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { HELP_ENTRY_LABEL_NEWTAB, HELP_NEWTAB_PROPS, helpEntryHrefOf } from "@/lib/nox/help/entry";

export const HELP_ENTRY_CSS = `
.nox-help-entry-btn { font-weight: 900; font-size: 15px; text-decoration: none; display: inline-grid; place-items: center; color: inherit; }
@media (max-width: 700px) { .nox-setup-bar .nox-help-entry-setup { order: 2; } .nox-setup-bar .save { order: 3; } }
`;

/** variant＝"header"（店の殻・マイページの帯＝.nox-hdrbtn の丸）／"setup"（初期設定の上の帯） */
export default function HelpEntry({ variant = "header" }: { variant?: "header" | "setup"; role?: string | null }) {
  const path = usePathname() ?? "/";
  const [href, setHref] = useState(() => helpEntryHrefOf(path));
  useEffect(() => { setHref(helpEntryHrefOf(path, window.location.search)); }, [path]);
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: HELP_ENTRY_CSS }} />
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- 別のタブで開く（決め）＝読み直す移動 */}
      <a href={href} {...HELP_NEWTAB_PROPS} className={variant === "header" ? "nox-hdrbtn nox-help-entry-btn" : "nox-hdrbtn nox-help-entry-btn nox-help-entry-setup"}
        aria-label={HELP_ENTRY_LABEL_NEWTAB} title={HELP_ENTRY_LABEL_NEWTAB}
        onClick={(e) => { const h = helpEntryHrefOf(path, window.location.search); if (h !== e.currentTarget.getAttribute("href")) e.currentTarget.setAttribute("href", h); }} data-help-entry={variant}>
        <span aria-hidden="true">?</span>
      </a>
    </>
  );
}
