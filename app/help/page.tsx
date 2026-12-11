// ★ヘルプのページ（下書き 12/9・Agoora「ヘルプのページを作る」・裁定519-PC）: 索引（/help）。束は build の時に読む（静的・DB を読まない・ログイン不要）。
import type { Metadata } from "next";
import { loadHelpBundle, loadHelpQaLite } from "@/lib/nox/help/load";
import { helpLiteOf } from "@/lib/nox/help/lite"; // ★門 6 の下書き（12/11 14:00）: トップへは軽い一覧だけを渡す（束の本文を配らない）
import HelpShell from "./help-shell";
import HelpIndex from "@/components/nox/help/help-index";
import HelpHead from "@/components/nox/help/help-head";
import HelpAsk from "@/components/nox/help/help-ask"; // ★AI の質問箱の画面（AIQ・12/10 夜便・下書き）: 探す欄の下（askSlot）・状態は開いた時に client が聞く（ページは静的のまま） // ★ヘルプの入口（2 本目）: 右上＝ログイン中は「画面に戻る」・店の端末などは出さない

export const metadata: Metadata = { title: "NOX の使い方", robots: { index: false, follow: false } };
export const dynamic = "force-static";

export default function HelpPage() {
  const b = loadHelpBundle();
  return (
    <HelpShell wide madeOn={b.作った日} headerRight={<HelpHead />}>
      {b.記事.length === 0 ? (
        <p data-help-empty-bundle="1" style={{ fontSize: 14, color: "var(--sub)" }}>記事を読み込めませんでした。時間をおいて開き直してください。</p>
      ) : (
        <HelpIndex articles={b.記事.map(helpLiteOf)} qa={loadHelpQaLite(b)} groups={b.分け方} symptoms={b.症状} askSlot={<HelpAsk />} />
      )}
    </HelpShell>
  );
}
