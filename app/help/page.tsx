// ★ヘルプのページ（下書き 12/9・Agoora「ヘルプのページを作る」・裁定519-PC）: 索引（/help）。束は build の時に読む（静的・DB を読まない・ログイン不要）。
import type { Metadata } from "next";
import { loadHelpBundle } from "@/lib/nox/help/load";
import HelpShell from "./help-shell";
import HelpIndex from "@/components/nox/help/help-index";

export const metadata: Metadata = { title: "NOX の使い方", robots: { index: false, follow: false } };
export const dynamic = "force-static";

export default function HelpPage() {
  const b = loadHelpBundle();
  return (
    <HelpShell wide madeOn={b.作った日}>
      {b.記事.length === 0 ? (
        <p data-help-empty-bundle="1" style={{ fontSize: 14, color: "var(--sub)" }}>記事を読み込めませんでした。時間をおいて開き直してください。</p>
      ) : (
        <HelpIndex articles={b.記事} groups={b.分け方} symptoms={b.症状} />
      )}
    </HelpShell>
  );
}
