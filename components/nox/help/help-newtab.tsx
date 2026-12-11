// ★ヘルプの入口（2 本目・相談役 12/10 18:15 の夜便・下書き）: 別のタブで開く /help へのリンク（ログイン・パスワード変更・初期設定の STEP で使う軽い部品）。
//   help-entry.tsx（画面ごとの記事の表を持つ「？」の窓）と分けた＝ログインの画面などに束の表を配らない。
//   素の a（target=_blank）＝別のタブの読み直す移動。lint の no-html-link-for-pages は /help の道を見るため、この 1 か所だけ eslint-disable を付けた。
import type React from "react";
import { HELP_ENTRY_LABEL_NEWTAB, HELP_ENTRY_NEWTAB, HELP_NEWTAB_PROPS, HELP_SETUP_PUBLIC_IDS, helpSetupStepArticleOf } from "@/lib/nox/help/entry";

/** 別のタブで開く a（字の後ろに「（別のタブ）」＝★版 2・見える字と読み上げが同じ）。★版 3: bare＝字に「別のタブ」が入っている時（入口の 1 行）は後ろに足さない。字の色は --primary-hover（.nox-link の --primary は暗い地で 4.04＝4.5 に届かない・ヘルプ版 2 の記事のリンクと同じ直し） */
export function HelpNewTabLink({ href, children, style, bare = false, ...rest }: { href: string; children: React.ReactNode; bare?: boolean } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "target" | "rel">) {
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages -- 別のタブで開く（決め）＝読み直す移動
    <a href={href} {...HELP_NEWTAB_PROPS} {...rest} style={{ color: "var(--primary-hover)", ...style }}>{children}{!bare && <span className="nox-help-newtab" style={{ whiteSpace: "nowrap" }}>{HELP_ENTRY_NEWTAB}</span>}</a>
  );
}

/** 初期設定の STEP 2〜8 の見出しの下の 1 行（短い記事への入口・別のタブ）。出す記事が無い STEP は何も出さない */
export function HelpSetupStepLink({ step }: { step: number }) {
  const id = helpSetupStepArticleOf(step, HELP_SETUP_PUBLIC_IDS);
  if (id == null) return null;
  return <p style={{ margin: "6px 0 0", fontSize: 13.5 }} data-setup-step-help={id}><HelpNewTabLink href={`/help/${id}`} className="nox-link" bare>{HELP_ENTRY_LABEL_NEWTAB}</HelpNewTabLink></p>;
}
