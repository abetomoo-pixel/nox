// ★ヘルプのページ（下書き 12/9・裁定519-PC）: 記事 1 本（/help/[id]）。束にある公開可の記事だけを build の時に作る・無い id は 404（下書きの記事は出さない）。
// ★作り直し（相談役 12/10 17:45・下書き）: 記事はページのまま（/help/[id]）・見本の窓の見た目をページに当てる＝パンくず・見出し・
//   操作の流れ（番号つきの箱）・注意・確認事項（赤い枠）・関係する操作・よくある質問。中身は束の欄だけ（見本の『できる事』の欄は束に欄が無い＝作らない）。
import type React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link"; // ★版 4（12/9 夜・lint の no-html-link-for-pages）: アプリの中の道は Link で移る（素の a の札で移ると next build の lint で落ちる）
import { loadHelpBundle } from "@/lib/nox/help/load";
import { HELP_ALERT_SECTIONS, HELP_POPULAR_WORDS, helpCatHrefOf, helpRailKeyOf } from "@/lib/nox/help/nav";
import { HelpArticleSearch } from "@/components/nox/help/help-search"; // ★門 6 の下書き（12/11 14:00・14:05）: 記事の上にも探す欄（入力補助と結果の窓・すべての結果はトップの一覧へ）
import HelpShell from "../help-shell";
import HelpHead from "@/components/nox/help/help-head"; // ★ヘルプの入口（2 本目）: 記事の右上も索引と同じ島
import HelpMd from "@/components/nox/help/help-md";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams(): { id: string }[] {
  return loadHelpBundle().記事.map((a) => ({ id: String(a.id) }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const a = loadHelpBundle().記事.find((x) => String(x.id) === id);
  return { title: a ? `${a.問い}｜NOX の使い方` : "NOX の使い方", robots: { index: false, follow: false } };
}

const ARTICLE_CSS = `
.nox-help-asearch { max-width: 860px; margin: 24px auto 0; }
.nox-help-asearch .nox-help-sgwrap { max-width: none; }
.nox-help-article { max-width: 860px; margin: 18px auto 0; padding: 28px 34px 34px; border: 1px solid var(--line); border-radius: 15px; background: var(--hp-panel); box-sizing: border-box; }
.nox-help-acrumb { font-size: 12px; color: var(--sub); margin: 0 0 14px; }
.nox-help-acrumb a { text-decoration: none; }
.nox-help-article a[data-help-ref] { color: var(--primary-hover) !important; }
.nox-help-article h1 { font-size: clamp(21px, 2.5vw, 28px); line-height: 1.5; margin: 0 0 10px; font-weight: 900; }
.nox-help-chip { display: inline-block; font-size: 11.5px; padding: 1px 8px; border-radius: 999px; border: 1px solid var(--line); margin-right: 6px; color: var(--sub); }
.nox-help-asec { margin-top: 24px; }
.nox-help-asec > h2 { display: flex; align-items: center; gap: 10px; font-size: 17px; font-weight: 800; margin: 0 0 10px; }
.nox-help-asec > h2::before { content: ""; width: 4px; height: 20px; border-radius: 3px; background: var(--champ); }
.nox-help-steps { list-style: none; margin: 0 0 10px; padding: 0; display: grid; gap: 10px; }
.nox-help-step { display: flex; gap: 13px; align-items: flex-start; padding: 14px 16px; border: 1px solid var(--line); border-radius: 9px; background: var(--hp-panel2); }
.nox-help-stepnum { width: 29px; height: 29px; display: grid; place-items: center; border-radius: 50%; background: var(--primary-soft); border: 1px solid var(--primary); color: var(--primary-hover); font-weight: 900; font-size: 13px; flex-shrink: 0; }
.nox-help-step-body { flex: 1; min-width: 0; padding-top: 2px; }
.nox-help-alert { margin-top: 22px; padding: 15px 18px; border: 1px solid var(--danger-bd); border-left: 4px solid var(--danger); border-radius: 8px; background: var(--danger-soft); }
.nox-help-alert > strong { color: var(--danger-ink); font-size: 14px; }
.nox-help-alert .nox-help-md { color: var(--ink); }
.nox-help-related { display: grid; gap: 8px; }
.nox-help-related a { display: block; padding: 12px 15px; border: 1px solid rgba(47,127,231,.4); border-radius: 8px; background: var(--primary-soft); text-decoration: none; font-size: 14px; }
.nox-help-related a:hover { border-color: var(--primary); }
.nox-help-aback { display: flex; justify-content: center; margin-top: 26px; padding-top: 18px; border-top: 1px solid var(--line); }
.nox-help-aback a { padding: 9px 18px; border: 1px solid var(--primary); border-radius: 7px; font-weight: 800; font-size: 13px; text-decoration: none; white-space: nowrap; }
@media (max-width: 760px) { .nox-help-asearch { margin-top: 14px; } .nox-help-article { margin-top: 12px; padding: 20px 16px 26px; border-radius: 12px; overflow-wrap: anywhere; } .nox-help-step { padding: 12px; gap: 10px; } }
`;

export default async function HelpArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = loadHelpBundle();
  const a = b.記事.find((x) => String(x.id) === id);
  if (!a) notFound();
  const ids = new Set(b.記事.map((x) => x.id));
  const imgsOf = (sec: string) => a.絵.filter((g) => g.節 === sec);
  const isSteps = (sec: string) => sec === "手順" || /^手順（.+）$/.test(sec);
  const sec = (key: string, title: string, md: string | null) => (md ? (
    <section key={key} className="nox-help-asec" data-help-sec={key}>
      <h2>{title}</h2>
      <HelpMd md={md} ids={ids} images={imgsOf(key)} steps={isSteps(key)} />
    </section>
  ) : null);
  const alerts = a.本文.ほかの節.filter((s) => HELP_ALERT_SECTIONS.includes(s.見出し));
  const others = a.本文.ほかの節.filter((s) => !HELP_ALERT_SECTIONS.includes(s.見出し));
  return (
    <HelpShell madeOn={b.作った日} current={helpRailKeyOf(a.分け方)} crumb={a.分け方} headerRight={<HelpHead />}>
      <style dangerouslySetInnerHTML={{ __html: ARTICLE_CSS }} />
      <HelpArticleSearch popular={HELP_POPULAR_WORDS} />
      <article className="nox-help-article" data-help-article-page={a.id}>
        <nav className="nox-help-acrumb" aria-label="パンくず"><Link href="/help">ヘルプトップ</Link> › <Link href={helpCatHrefOf(a.分け方)}>{a.分け方}</Link> › 操作ガイド</nav>
        <h1>{a.問い}</h1>
        <div style={{ margin: "0 0 6px" }}>
          {a.できる人.map((r) => <span key={r} className="nox-help-chip" data-help-role={r}>{r}</span>)}
          {a.画面 && <span style={{ fontSize: 12, color: "var(--sub)" }}>画面：{a.画面}</span>}
        </div>
        {sec("まず知っておくこと", "まず知っておくこと", a.本文.まず知っておくこと)}
        {others.map((s) => sec(s.見出し, s.見出し, s.本文))}
        {sec("手順", "操作の流れ", a.本文.手順)}
        {alerts.length > 0 && (
          <aside className="nox-help-alert" role="note" data-help-alert="1">
            <strong>⚠ 注意・確認事項</strong>
            {alerts.map((s) => <div key={s.見出し} data-help-sec={s.見出し} style={{ marginTop: 6 }}><HelpMd md={s.本文} ids={ids} /></div>)}
          </aside>
        )}
        {sec("いつから効くか", "いつから効くか", a.本文.いつから効くか)}
        {sec("よくあるつまずき", "よくあるつまずき", a.本文.よくあるつまずき)}
        {a.本文.関係する問い.length > 0 && (
          <section className="nox-help-asec" data-help-related="1">
            <h2>関係する操作・よくある質問</h2>
            <div className="nox-help-related">
              {a.本文.関係する問い.map((r) => <Link key={r.id} href={`/help/${r.id}`}>{r.問い}</Link>)}
            </div>
          </section>
        )}
        <div className="nox-help-aback"><Link href="/help">ヘルプトップへ戻る</Link></div>
      </article>
    </HelpShell>
  );
}
