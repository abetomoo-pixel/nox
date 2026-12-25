"use client";

import { useState } from "react";
import Link from "next/link";
import PageHead from "@/components/ui/page-head";
import { GEAR_LABEL } from "@/lib/nox/ui/nav-tabs"; // ★言葉の便: 画面の名は 1 つの値
import { MASTER_ENTRIES, entryNewTabOf, type EntryLink } from "@/lib/nox/master/entries";
import { entryFoldOf, entryHitOf, entryMarkRangeOf } from "@/lib/nox/master/entry-search";
import type { EntryValue } from "@/lib/nox/master/entry-values";

// ★設定の入口の便（相談役 12/25 15:30・15:50・15:55・見本 v7・紙 S2/設定の入口の便_前後案_1225.md）: 7 組・51 行。
//   行を押すと今の画面の「その場所」へ（?at=）。組は開け閉め・検索の間は全部開く。描くだけ＝読みはサーバー（page.tsx）・書込は 0。
//   字 14／16／18・金＝題だけ・赤＝「未設定」だけ・青＝押せる物・押せる高さ 44 以上。
export type EntryRowView = { key: string; href: string | null; open: boolean; tags: string[]; more: readonly EntryLink[]; value: EntryValue | null };
export type EntryGroupView = { key: string; label: string; rows: EntryRowView[] };

const ENTRY = new Map(MASTER_ENTRIES.map((e) => [e.key, e]));
const QUICK = ["すべて", "営業時間", "手数料", "打刻", "時給", "LINE"] as const;
const ICON: Record<string, string> = {
  store: "M3 20V9L12 2L21 9V20H3M9 20V13H15V20",
  price: "M3 12V3H12L21 12L12 21L3 12M7.5 7.5H7.6",
  register: "M3 5H21V19H3V5M3 10H21M7 15H11",
  shift: "M4 6H20V20H4V6M4 11H20M8 3V8M16 3V8",
  pay: "M6 4L12 12L18 4M12 12V20M7 13H17M7 16.5H17",
  system: "M12 2L20 5V12C20 17 16 20 12 22C8 20 4 17 4 12V5L12 2M8.5 12L11 14.5L15.5 9.5",
  contract: "M6 2H18V22H6V2M9 7H15M9 11H15M9 15H13",
};

const CSS = `
.nox-set { max-width: 1160px; }
.nox-set-find { position: relative; margin: 0 0 12px; }
.nox-set-find svg { position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: var(--sub); pointer-events: none; }
.nox-set-find input { width: 100%; min-height: 48px; padding: 10px 14px 10px 44px; font: inherit; font-size: 16px; color: var(--ink); background: var(--card); border: 1px solid var(--line2); border-radius: 10px; }
.nox-set-find input:focus-visible, .nox-set button:focus-visible, .nox-set a:focus-visible, .nox-set select:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.nox-set-quick { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 16px; }
.nox-set-quick button, .nox-set-quick select { min-height: 44px; padding: 0 16px; font: inherit; font-size: 14px; font-weight: 700; color: var(--primary); background: transparent; border: 1px solid var(--line2); border-radius: 10px; cursor: pointer; flex: 1 1 auto; }
.nox-set-quick button[aria-pressed="true"] { background: var(--primary); border-color: var(--primary); color: #fff; }
.nox-set-quick select { background: var(--card); flex: 1 1 160px; }
.nox-set-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; align-items: start; }
.nox-set-group { min-width: 0; border: 1px solid var(--line); border-radius: 12px; background: var(--card); overflow: hidden; scroll-margin-top: 88px; }
.nox-set-group h2 { margin: 0; }
.nox-set-fold { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 52px; padding: 0 16px; font: inherit; font-size: 16px; font-weight: 700; color: var(--champ); background: transparent; border: 0; text-align: left; cursor: pointer; }
.nox-set-fold:disabled { cursor: default; opacity: 1; }
.nox-set-fold i { margin-left: auto; font-style: normal; font-size: 18px; color: var(--primary); }
.nox-set-row { border-top: 1px solid var(--line); }
.nox-set-main { display: flex; align-items: center; gap: 10px; min-height: 60px; padding: 10px 16px; color: var(--ink); text-decoration: none; }
a.nox-set-main:hover { background: var(--primary-soft); }
.nox-set-main > span:first-child { flex: 1 1 auto; min-width: 0; }
.nox-set-name { font-size: 16px; font-weight: 700; overflow-wrap: anywhere; }
.nox-set-tag { display: inline-block; margin: 2px 0 2px 8px; padding: 0 6px; font-size: 14px; font-weight: 400; line-height: 22px; color: var(--sub); border: 1px solid var(--line2); border-radius: 4px; }
.nox-set-val { display: block; margin-top: 2px; font-size: 14px; line-height: 1.5; color: var(--sub); overflow-wrap: anywhere; }
.nox-set-val[data-unset="1"] { color: var(--bad); font-weight: 700; }
.nox-set-go { flex: 0 0 auto; font-size: 18px; color: var(--primary); }
.nox-set-more { display: flex; flex-wrap: wrap; gap: 0 16px; padding: 0 16px 4px; }
.nox-set-more a { display: inline-flex; align-items: center; min-height: 44px; font-size: 14px; color: var(--primary); text-decoration: none; }
.nox-set-more a:hover { text-decoration: underline; }
.nox-set-row[data-off="1"] .nox-set-main, .nox-set-row[data-off="1"] .nox-set-tag { color: var(--sub); }
.nox-set mark { background: var(--primary-soft); color: inherit; box-shadow: inset 0 -2px 0 var(--primary); }
.nox-set-group[data-wide="1"] { grid-column: 1 / -1; }
.nox-set-group[data-wide="1"] .nox-set-rows { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.nox-set-none { font-size: 16px; color: var(--ink); }
.nox-set-none button { display: block; min-height: 44px; margin-top: 12px; padding: 0 16px; font: inherit; font-size: 14px; font-weight: 700; color: var(--primary); background: transparent; border: 1px solid var(--line2); border-radius: 10px; cursor: pointer; }
@media (max-width: 960px) { .nox-set-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 650px) { .nox-set-grid, .nox-set-group[data-wide="1"] .nox-set-rows { grid-template-columns: minmax(0, 1fr); } }
`;

function Hit({ text, q }: { text: string; q: string }) {
  const r = entryMarkRangeOf(text, q);
  return r ? <>{text.slice(0, r[0])}<mark>{text.slice(r[0], r[1])}</mark>{text.slice(r[1])}</> : <>{text}</>;
}
function More({ link, q }: { link: EntryLink; q: string }) {
  const tab = entryNewTabOf(link.href);
  return <Link href={link.href} {...(tab ? { target: "_blank", rel: "noopener" } : {})}><span><Hit text={link.label} q={q} />{tab ? "（別のタブ）" : ""} ›</span></Link>;
}

function Row({ r, q, via }: { r: EntryRowView; q: string; via: string | null }) {
  const e = ENTRY.get(r.key)!;
  const [docs, setDocs] = useState(false);
  const isDoc = e.mark === "doc"; // 規約とポリシー＝行を押すと 3 つの行き先がその場で開く
  const more = isDoc && !docs && !entryFoldOf(q) ? [] : r.more;
  const body = (
    <>
      <span>
        <span className="nox-set-name"><Hit text={e.label} q={q} /></span>
        {r.tags.map((t) => <span key={t} className="nox-set-tag">{t}</span>)}
        {via && <span className="nox-set-val"><Hit text={via} q={q} /></span>}
        {r.value && <span className="nox-set-val" data-unset={r.value.unset ? "1" : undefined}>{r.value.text}</span>}
      </span>
      {r.open && <span className="nox-set-go" aria-hidden="true">{isDoc ? (more.length ? "−" : "＋") : "›"}</span>}
    </>
  );
  return (
    <div className="nox-set-row" data-entry={r.key} data-off={r.open ? undefined : "1"}>
      {!r.open ? <div className="nox-set-main" aria-disabled="true">{body}</div>
        : isDoc ? <button type="button" className="nox-set-main" style={{ width: "100%", font: "inherit", background: "transparent", border: 0, textAlign: "left", cursor: "pointer" }} aria-expanded={more.length > 0} onClick={() => setDocs((v) => !v)}>{body}</button>
        : <Link href={r.href ?? "/master"} className="nox-set-main">{body}</Link>}
      {more.length > 0 && <div className="nox-set-more">{more.map((m) => <More key={m.href} link={m} q={q} />)}</div>}
    </div>
  );
}

export default function MasterBoard({ storeName, groups }: { storeName: string; groups: EntryGroupView[] }) {
  const [q, setQ] = useState("");
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const n = entryFoldOf(q);
  const shown = groups.map((g) => ({
    ...g, hits: g.rows.flatMap((r) => { const h = entryHitOf(ENTRY.get(r.key)!, q, g.label); return h ? [{ r, via: h.via }] : []; }),
  })).filter((g) => g.hits.length > 0);
  const fold = (k: string) => setClosed((s) => { const x = new Set(s); if (!x.delete(k)) x.add(k); return x; });
  const jump = (k: string) => {
    setQ(""); setClosed((s) => { const x = new Set(s); x.delete(k); return x; });
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(`set-${k}`)?.scrollIntoView({ block: "start" })));
  };
  return (
    <div className="nox-mv1 nox-set">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <PageHead helpBtn helpWord="使い方・お問い合わせ" title={storeName ? `${storeName} の${GEAR_LABEL}` : GEAR_LABEL} />
      <div className="nox-set-find">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="8" cy="8" r="6" /><path d="M13 13L19 19" /></svg>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="設定を検索（例：指名、送り、PIN）" aria-label="設定を検索" />
      </div>
      <div className="nox-set-quick" data-actions-exempt="絞り込みの札（選んでいる形＝セグメントと同じ役・見やすさ 1 の 12/18）">
        {QUICK.map((w, i) => { const v = i === 0 ? "" : w; return <button key={w} type="button" aria-pressed={n === entryFoldOf(v)} onClick={() => setQ(v)}>{w}</button>; })}
        <select aria-label="組へ移動" value="" onChange={(e) => { if (e.target.value) jump(e.target.value); }}>
          <option value="">組へ移動</option>
          {groups.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
        </select>
      </div>
      {shown.length === 0 && <div className="nox-set-none" role="status">該当する設定はありません。<button type="button" onClick={() => setQ("")}>検索を解除</button></div>}
      <div className="nox-set-grid">
        {shown.map((g) => {
          const open = n !== "" || !closed.has(g.key);
          return (
            <section key={g.key} id={`set-${g.key}`} className="nox-set-group" data-wide={g.key === "contract" ? "1" : undefined}>
              <h2>
                <button type="button" className="nox-set-fold" aria-expanded={open} disabled={n !== ""} onClick={() => fold(g.key)}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d={ICON[g.key]} /></svg>
                  {g.label}{n === "" && <i aria-hidden="true">{open ? "−" : "＋"}</i>}
                </button>
              </h2>
              {open && <div className="nox-set-rows">{g.hits.map(({ r, via }) => <Row key={r.key} r={r} q={q} via={via} />)}</div>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
