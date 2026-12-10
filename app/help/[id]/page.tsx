// ★ヘルプのページ（下書き 12/9・裁定519-PC）: 記事 1 本（/help/[id]）。束にある公開可の記事だけを build の時に作る・無い id は 404（下書きの記事は出さない）。
import type React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link"; // ★版 4（12/9 夜・lint の no-html-link-for-pages）: アプリの中の道は Link で移る（素の a の札で移ると next build の lint で落ちる）
import { loadHelpBundle } from "@/lib/nox/help/load";
import HelpShell from "../help-shell";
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

const h2: React.CSSProperties = { fontSize: 15, fontWeight: 800, margin: "20px 0 6px", color: "var(--champ)" };
const chip: React.CSSProperties = { display: "inline-block", fontSize: 11.5, padding: "1px 8px", borderRadius: 999, border: "1px solid var(--line)", marginRight: 6, color: "var(--sub)" };

export default async function HelpArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = loadHelpBundle();
  const a = b.記事.find((x) => String(x.id) === id);
  if (!a) notFound();
  const ids = new Set(b.記事.map((x) => x.id));
  const imgsOf = (sec: string) => a.絵.filter((g) => g.節 === sec);
  const sec = (title: string, md: string | null) => (md ? (
    <section key={title} data-help-sec={title}>
      <h2 style={h2}>{title}</h2>
      <HelpMd md={md} ids={ids} images={imgsOf(title)} />
    </section>
  ) : null);
  return (
    <HelpShell madeOn={b.作った日}>
      <article data-help-article-page={a.id}>
        <p style={{ fontSize: 12, margin: "0 0 4px" }}><Link href="/help" style={{ color: "var(--primary)" }}>← 記事の一覧</Link>{"　"}<span style={{ color: "var(--sub)" }}>{a.分け方}</span></p>
        <h1 style={{ fontSize: 20, fontWeight: 900, margin: "0 0 8px", lineHeight: 1.5 }}>{a.問い}</h1>
        <div style={{ margin: "0 0 8px" }}>
          {a.できる人.map((r) => <span key={r} style={chip} data-help-role={r}>{r}</span>)}
          {a.画面 && <span style={{ fontSize: 12, color: "var(--sub)" }}>画面：{a.画面}</span>}
        </div>
        {sec("まず知っておくこと", a.本文.まず知っておくこと)}
        {a.本文.ほかの節.map((s) => sec(s.見出し, s.本文))}
        {sec("手順", a.本文.手順)}
        {sec("いつから効くか", a.本文.いつから効くか)}
        {sec("よくあるつまずき", a.本文.よくあるつまずき)}
        {a.本文.関係する問い.length > 0 && (
          <section data-help-related="1">
            <h2 style={h2}>関係する問い</h2>
            <ul style={{ margin: 0, paddingLeft: 22, lineHeight: 1.9, fontSize: 14 }}>
              {a.本文.関係する問い.map((r) => <li key={r.id}><Link href={`/help/${r.id}`} style={{ color: "var(--primary)" }}>{r.問い}</Link></li>)}
            </ul>
          </section>
        )}
      </article>
    </HelpShell>
  );
}
