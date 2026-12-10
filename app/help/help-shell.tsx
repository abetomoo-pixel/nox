// ★ヘルプのページ（下書き 12/9・裁定519-PC）: 殻＝ログインの要らない公開のページ（/terms・/privacy と同じ形・app/(manage) の外＝柵を通らない）。
// ★作り直し（相談役 12/10 17:45・下書き）: 見本（NOX_help_mock_v2）の骨組み＝PC は左のメニュー（サポート・よく使うガイド）＋上の帯、
//   タブレット縦（761〜1023px）は左のメニューを引き出し（帯の「メニュー」）、760px 以下は左のメニューを隠して下に 4 つ（トップ・カテゴリ・記事一覧・検索）。
//   スタイルはこのページだけ（globals.css を触らない・色は今の .nox-dark の値＝金は見出しと飾りだけ・警告は赤・ボタンの字は折り返さない）。
//   見本の「デモ画面へ」「NOX デモを開く」は外す（決め）。右上はログインしていない時「ログイン」・ログイン中は「画面に戻る」（差し込み口 headerRight）。
import React from "react";
import Link from "next/link"; // ★版 4（12/9 夜・lint の no-html-link-for-pages）: アプリの中の道は Link で移る（素の a の札で移ると next build の lint で落ちる）
import * as t from "@/lib/nox/ui/theme";
import { HELP_MOBILE_BAR, HELP_RAIL_GUIDES, HELP_RAIL_SUPPORT, type HelpRailItem } from "@/lib/nox/help/nav";
import HelpDrawer from "@/components/nox/help/help-drawer";

export const HELP_CSS = `
.nox-help { --hp-panel: rgba(255,255,255,.035); --hp-panel2: rgba(255,255,255,.07); }
.nox-help a { color: var(--primary-hover); }
.nox-help-shell { display: grid; grid-template-columns: 234px minmax(0, 1fr); min-height: 100dvh; width: 100%; } /* ★版 2: 地はログインの背景の色だけ（loginBg の中央寄せの flex と余白は使わない＝390 で中身の幅に広がって両端が切れていた） */
.nox-help-rail { border-right: 1px solid var(--line); padding: 22px 14px; position: sticky; top: 0; height: 100dvh; overflow-y: auto; box-sizing: border-box; background: rgba(0,0,0,.25); }
.nox-help-brand { display: flex; align-items: center; gap: 10px; padding: 4px 10px 22px; text-decoration: none; color: var(--ink) !important; }
.nox-help-mark { width: 30px; height: 30px; border: 2px solid var(--champ); border-radius: 8px; display: grid; place-items: center; color: var(--champ); font-weight: 900; font-size: 18px; line-height: 1; box-sizing: border-box; }
.nox-help-brandword { font-weight: 900; font-size: 18px; letter-spacing: .1em; }
.nox-help-brandword small { font-size: 9px; letter-spacing: .18em; color: var(--sub); margin-left: 4px; }
.nox-help-rail-label { font-size: 11px; color: var(--sub); letter-spacing: .1em; font-weight: 800; margin: 16px 12px 6px; }
.nox-help-rail-item { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: 8px; color: var(--ink) !important; font-weight: 700; font-size: 14px; text-decoration: none; white-space: nowrap; }
.nox-help-rail-item:hover { background: var(--hp-panel2); }
.nox-help-rail-item[aria-current="page"] { color: var(--primary-hover) !important; background: var(--primary-soft); box-shadow: inset 3px 0 var(--primary); }
.nox-help-rail-icon { width: 18px; text-align: center; color: var(--sub); flex-shrink: 0; }
.nox-help-main { min-width: 0; }
.nox-help-head { height: 60px; border-bottom: 1px solid var(--line); display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 0 clamp(16px, 4vw, 48px); position: sticky; top: 0; z-index: 50; background: rgba(10,10,10,.94); box-sizing: border-box; }
.nox-help-crumb { font-size: 12.5px; color: var(--sub); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.nox-help-crumb b { color: var(--champ); }
.nox-help-headlinks { display: flex; align-items: center; gap: 18px; white-space: nowrap; }
.nox-help-headlinks a { font-size: 12.5px; font-weight: 700; text-decoration: none; }
.nox-help-wrap { max-width: 1180px; margin: 0 auto; padding: 0 clamp(16px, 4vw, 48px) 72px; }
.nox-help-toggle { display: none; align-items: center; gap: 8px; min-height: 40px; padding: 6px 12px; border-radius: 8px; border: 1px solid var(--line); background: var(--hp-panel); color: var(--primary-hover); font-weight: 800; font-size: 13px; white-space: nowrap; cursor: pointer; }
.nox-help-scrim { display: none; position: fixed; inset: 0; background: rgba(0,0,0,.68); z-index: 79; }
.nox-help-mobilebar { display: none; }
.nox-help-foot { margin-top: 32px; font-size: 11px; color: var(--sub); text-align: center; }
@media (min-width: 1024px) and (max-width: 1100px) { .nox-help-shell { grid-template-columns: 190px minmax(0, 1fr); } .nox-help-rail { padding: 20px 9px; } }
@media (min-width: 761px) and (max-width: 1023px) {
  .nox-help-shell { display: block; }
  .nox-help-rail { position: fixed; top: 0; bottom: 0; left: 0; z-index: 80; width: min(320px, 82vw); height: 100dvh; transform: translateX(-105%); transition: transform .22s ease; box-shadow: 15px 0 35px rgba(0,0,0,.6); background: #0d0d0d; }
  body.nox-help-nav-open .nox-help-rail { transform: translateX(0); }
  body.nox-help-nav-open .nox-help-scrim { display: block; }
  .nox-help-toggle { display: inline-flex; }
  .nox-help-head { justify-content: flex-start; }
  .nox-help-head .nox-help-headlinks { margin-left: auto; }
}
@media (max-width: 760px) {
  .nox-help-shell { display: block; }
  .nox-help-rail { display: none; }
  .nox-help-head { height: 54px; padding: 0 14px; }
  .nox-help-headlinks .nox-help-hide-sm { display: none; }
  .nox-help-wrap { padding: 0 14px 96px; }
  .nox-help-mobilebar { position: fixed; display: flex; bottom: 0; left: 0; right: 0; z-index: 45; justify-content: space-around; padding: 6px 4px calc(6px + env(safe-area-inset-bottom)); background: #121212; border-top: 1px solid var(--line); }
  .nox-help-mobilebar a { display: grid; justify-items: center; gap: 1px; min-width: 64px; font-size: 11px; font-weight: 700; color: var(--sub) !important; text-decoration: none; white-space: nowrap; }
  .nox-help-mobilebar a span { font-size: 18px; line-height: 1.2; }
}
@media (prefers-reduced-motion: reduce) { .nox-help-rail { transition: none; } }
@media (pointer: coarse) { .nox-help-rail-item, .nox-help-mobilebar a { min-height: 44px; } }
`;

/** ★版 3（相談役 12/9 夜）: 右上の差し込み口。渡されない時は今のまま「ログイン」（/help は静的＝ログインを読まない）。
 *  ログインした人を知る部品（質問箱の島と同じく開発の CC が起草）は、ログイン中に HELP_BACK_LINK を渡す＝ログイン中は「ログイン」を出さない */
export const HELP_LOGIN_LINK = <Link href="/login" style={{ ...t.btnGhost, ...t.btnSm, whiteSpace: "nowrap", textDecoration: "none" }} data-help-head="login">ログイン</Link>;
/** ログイン中の右上＝店の画面へ戻る道（/dashboard。キャストは店の殻が /mine へ送る＝1 本で足りる）。★作り直し（12/10 17:45 の決め）: 字は「画面に戻る」 */
export const HELP_BACK_LINK = <a href="/dashboard" style={{ ...t.btnGhost, ...t.btnSm, whiteSpace: "nowrap", textDecoration: "none" }} data-help-head="back">画面に戻る</a>; // ★版 4: ここだけ a のまま＝殻の外（/help）から店側の殻へは読み直す移動（Link の読み直さない移動は、初期設定が途中の店で殻が /setup へ戻し続けて白い画面になる形＝教訓142・verify-nox-login-land の (5)。初期設定の「ホームへ」と同じ形）。lint は今の決まりで通る（店側は (manage) の群の中＝no-html-link-for-pages の道の一覧に /dashboard が入らない）;

const MOBILE_ICON: Record<string, string> = { top: "⌂", categories: "▦", articles: "☷", search: "⌕" };
const railItem = (it: HelpRailItem, current: string | null) => (
  <Link key={it.key} href={it.href} className="nox-help-rail-item" aria-current={current === it.key ? "page" : undefined} data-help-rail={it.key}>
    <span className="nox-help-rail-icon" aria-hidden="true">{it.icon}</span>{it.label}
  </Link>
);

/** current＝左のメニューで光らせる物（索引＝"top"・記事＝その記事の分け方に当たる項目の key・無ければ null）。crumb＝上の帯の字（索引は「ヘルプセンター」） */
export default function HelpShell({ children, wide = false, madeOn = null, headerRight, current = "top", crumb = null }: { children: React.ReactNode; wide?: boolean; madeOn?: string | null; headerRight?: React.ReactNode; current?: string | null; crumb?: React.ReactNode }) {
  return (
    <main className="nox-dark nox-help" style={{ background: t.loginBg.background, minHeight: "100dvh", boxSizing: "border-box" }} data-help-page="1" data-help-wide={wide ? "1" : "0"}>
      <style dangerouslySetInnerHTML={{ __html: HELP_CSS }} />
      <div className="nox-help-shell">
        <nav className="nox-help-rail" id="nox-help-rail" aria-label="ヘルプのメニュー" data-help-rail-nav="1">
          <Link href="/help" className="nox-help-brand" aria-label="NOX の使い方（ヘルプトップ）"><span className="nox-help-mark" aria-hidden="true">N</span><span className="nox-help-brandword">NOX<small>HELP</small></span></Link>
          <div className="nox-help-rail-label">サポート</div>
          {HELP_RAIL_SUPPORT.map((it) => railItem(it, current))}
          <div className="nox-help-rail-label">よく使うガイド</div>
          {HELP_RAIL_GUIDES.map((it) => railItem(it, current))}
        </nav>
        <div className="nox-help-scrim" data-help-scrim="1" aria-hidden="true" />
        <div className="nox-help-main">
          <header className="nox-help-head">
            <HelpDrawer />
            <div className="nox-help-crumb">NOX <span aria-hidden="true">/</span> <b>{crumb ?? "ヘルプセンター"}</b></div>
            <div className="nox-help-headlinks">
              <Link className="nox-help-hide-sm" href="/help#categories">カテゴリ</Link>
              <Link className="nox-help-hide-sm" href="/help#articles">質問一覧</Link>
              {headerRight === undefined ? HELP_LOGIN_LINK : headerRight}
            </div>
          </header>
          <div className="nox-help-wrap">
            {children}
            {madeOn && <p data-help-made-on={madeOn} className="nox-help-foot">記事の更新：{madeOn}</p>}{/* ★1 枚 9 節の答え 3：束を作った日をページの下に小さく */}
          </div>
        </div>
      </div>
      <nav className="nox-help-mobilebar" aria-label="ヘルプの下のメニュー" data-help-mobilebar="1">
        {HELP_MOBILE_BAR.map((m) => <Link key={m.key} href={m.href} data-help-mobile={m.key}><span aria-hidden="true">{MOBILE_ICON[m.key]}</span>{m.label}</Link>)}
      </nav>
    </main>
  );
}
