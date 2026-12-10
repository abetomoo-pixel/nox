// ★ヘルプのページ（下書き 12/9・裁定519-PC）: 殻＝ログインの要らない公開のページ（/terms・/privacy と同じ形・app/(manage) の外＝柵を通らない）。
//   記事は最大 720px の 1 段・索引のカードはスマホ 2 列・PC 4 列（スタイルはこのページだけ＝globals.css を触らない）。
import React from "react";
import Link from "next/link"; // ★版 4（12/9 夜・lint の no-html-link-for-pages）: アプリの中の道は Link で移る（素の a の札で移ると next build の lint で落ちる）
import * as t from "@/lib/nox/ui/theme";

export const HELP_CSS = `
.nox-help-groups { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin: 12px 0 4px; }
@media (min-width: 768px) { .nox-help-groups { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.nox-help-md table { font-size: 12.5px; }
`;

/** ★版 3（相談役 12/9 夜）: 右上の差し込み口。渡されない時は今のまま「ログイン」（/help は静的＝ログインを読まない）。
 *  ログインした人を知る部品（質問箱の島と同じく開発の CC が起草）は、ログイン中に HELP_BACK_LINK を渡す＝ログイン中は「ログイン」を出さない */
export const HELP_LOGIN_LINK = <Link href="/login" style={{ color: "var(--sub)", fontSize: 12 }} data-help-head="login">ログイン</Link>;
/** ログイン中の右上＝店の画面へ戻る道（/dashboard。キャストは店の殻が /mine へ送る＝1 本で足りる） */
export const HELP_BACK_LINK = <a href="/dashboard" style={{ color: "var(--primary)", fontSize: 12.5, fontWeight: 700 }} data-help-head="back">← 店の画面へ</a>; // ★版 4: ここだけ a のまま＝殻の外（/help）から店側の殻へは読み直す移動（Link の読み直さない移動は、初期設定が途中の店で殻が /setup へ戻し続けて白い画面になる形＝教訓142・verify-nox-login-land の (5)。初期設定の「ホームへ」と同じ形）。lint は今の決まりで通る（店側は (manage) の群の中＝no-html-link-for-pages の道の一覧に /dashboard が入らない）;
export default function HelpShell({ children, wide = false, madeOn = null, headerRight }: { children: React.ReactNode; wide?: boolean; madeOn?: string | null; headerRight?: React.ReactNode }) {
  return (
    <main className="nox-dark" style={{ ...t.loginBg, minHeight: "100dvh", padding: "20px 16px 48px", boxSizing: "border-box" }} data-help-page="1">
      <style dangerouslySetInnerHTML={{ __html: HELP_CSS }} />
      <div style={{ maxWidth: wide ? 1040 : 720, margin: "0 auto" }}>
        <header style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 12 }}>
          <Link href="/help" style={{ color: "var(--champ)", fontWeight: 900, fontSize: 18, textDecoration: "none" }}>NOX の使い方</Link>
          {headerRight === undefined ? HELP_LOGIN_LINK : headerRight}
        </header>
        {children}
        {madeOn && <p data-help-made-on={madeOn} style={{ marginTop: 32, fontSize: 11, color: "var(--sub)", textAlign: "right" }}>記事の更新：{madeOn}</p>}{/* ★1 枚 9 節の答え 3：束を作った日をページの下に小さく */}
      </div>
    </main>
  );
}
