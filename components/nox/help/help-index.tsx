"use client";
// ★ヘルプのページ（下書き 12/9）: 索引の探す欄と分け方のカード（裁定519-PC＝スマホ 2 列・PC 4 列）。束は server から props で受ける（DB を読まない）。
import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link"; // ★版 4（12/9 夜・lint の no-html-link-for-pages）: アプリの中の道は Link で移る（素の a の札で移ると next build の lint で落ちる）
import { helpSearchOf, type HelpArticle, type HelpGroup, type HelpSymptom } from "@/lib/nox/help/bundle";

/** askSlot＝AI の質問箱の差し込み口（AIQ の紙 1-2「/help の上・探す欄の下に 1 つ」）。空の時は何も出さない */
export default function HelpIndex({ articles, groups, symptoms, askSlot = null }: { articles: HelpArticle[]; groups: HelpGroup[]; symptoms: HelpSymptom[]; askSlot?: ReactNode }) {
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const hits = useMemo(() => helpSearchOf(articles, q).filter((a) => !group || a.分け方 === group), [articles, q, group]);
  const byId = useMemo(() => new Map(articles.map((a) => [a.id, a])), [articles]);
  const searching = q.trim() !== "" || group !== null;
  return (
    <div data-help-index="1">
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="困っていることを入れて探す（例 延長・日報・打刻）" aria-label="記事を探す" data-help-search="1"
        style={{ width: "100%", boxSizing: "border-box", minHeight: 44, padding: "8px 12px", borderRadius: 10, border: "1px solid var(--line)", background: "var(--v2-card, transparent)", color: "var(--text)", fontSize: 15 }} />
      {askSlot && <div style={{ marginTop: 12 }} data-help-ask-slot="1">{askSlot}</div>}
      <div className="nox-help-groups" data-help-groups="1">
        {groups.map((g) => (
          <button key={g.名前} type="button" onClick={() => setGroup(group === g.名前 ? null : g.名前)} aria-pressed={group === g.名前} data-help-group={g.名前}
            style={{ textAlign: "left", minHeight: 56, padding: "10px 12px", borderRadius: 12, border: `1px solid ${group === g.名前 ? "var(--champ)" : "var(--line)"}`, background: "var(--v2-card, transparent)", color: "var(--text)", cursor: "pointer" }}>
            <span style={{ display: "block", fontWeight: 800, fontSize: 14 }}>{g.名前}</span>
            <span className="num" style={{ fontSize: 11.5, color: "var(--sub)" }}>{g.数} 本</span>
          </button>
        ))}
      </div>
      <p style={{ fontSize: 12, color: "var(--sub)", margin: "4px 0 8px" }} data-help-count={hits.length}>
        {searching ? `${hits.length} 本の記事` : `記事 ${articles.length} 本`}{group ? `（${group}）` : ""}
        {searching && <button type="button" onClick={() => { setQ(""); setGroup(null); }} style={{ marginLeft: 8, background: "none", border: "none", color: "var(--primary)", cursor: "pointer", fontSize: 12 }}>すべて表示</button>}
      </p>
      {hits.length === 0 ? (
        <p data-help-empty="1" style={{ fontSize: 13, color: "var(--sub)" }}>当てはまる記事がありません。言い方を変えて探してください。</p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }} data-help-list="1">
          {hits.map((a) => (
            <li key={a.id} style={{ borderBottom: "1px solid var(--line)" }}>
              <Link href={`/help/${a.id}`} data-help-article={a.id} style={{ display: "block", padding: "10px 4px", color: "var(--text)", textDecoration: "none" }}>
                <span style={{ fontWeight: 700, fontSize: 14 }}>{a.問い}</span>
                <span style={{ display: "block", fontSize: 11.5, color: "var(--sub)", marginTop: 2 }}>{a.分け方}{a.画面 ? `・${a.画面}` : ""}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!searching && symptoms.length > 0 && (
        <section style={{ marginTop: 24 }} data-help-symptoms="1">
          <h2 style={{ fontSize: 15, fontWeight: 800, margin: "0 0 8px", color: "var(--champ)" }}>症状から探す</h2>
          {symptoms.map((s) => (
            <details key={s.症状} style={{ borderBottom: "1px solid var(--line)", padding: "8px 0" }}>
              <summary style={{ cursor: "pointer", fontWeight: 700, fontSize: 14 }}>{s.症状}</summary>
              <ol style={{ margin: "6px 0 0", paddingLeft: 22, fontSize: 13, lineHeight: 1.7 }}>
                {s.確かめる順.map((x, i) => (
                  <li key={i}>{x.確かめること}{x.行き先.length > 0 && <>{"　"}{x.行き先.map((id) => byId.get(id)).filter(Boolean).map((a) => <Link key={a!.id} href={`/help/${a!.id}`} style={{ color: "var(--primary)", marginRight: 8 }}>→ {a!.問い}</Link>)}</>}</li>
                ))}
              </ol>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
