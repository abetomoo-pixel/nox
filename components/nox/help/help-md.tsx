// ★ヘルプのページ（下書き 12/9）: 記事の本文（md の字）を出す小さな変換。React の要素だけ（HTML は通さない）・リンクは本文の「問い N」→ /help/N だけ。
//   使う書き方（マニュアル用 CC の 1 枚 3 節）＝小見出し（### ）・番号（1. ）・箇条（- ）・字下げの箇条・表（| … |）・太字（**…**）・空行で段落。ほかは字のまま。
//   絵（案 a）＝節の中の「下」の番号の手順の下に 1 枚。番号が見つからない時は節の終わり。
import React from "react";
import Link from "next/link"; // ★版 4（12/9 夜・lint の no-html-link-for-pages）: アプリの中の道は Link で移る（素の a の札で移ると next build の lint で落ちる）
import { helpRefSplitOf, helpImageSrcOf, helpSubKeyOf, helpUnderOf, type HelpImage } from "@/lib/nox/help/bundle";
import HelpImageView from "@/components/nox/help/help-image";

function inline(text: string, ids: ReadonlySet<number>, key: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  text.split(/(\*\*[^*]+\*\*)/g).forEach((part, i) => {
    if (!part) return;
    const bold = /^\*\*[^*]+\*\*$/.test(part); const body = bold ? part.slice(2, -2) : part;
    const segs = helpRefSplitOf(body, ids).map((s, j) => (s.id != null
      ? <Link key={`${key}-${i}-${j}`} href={`/help/${s.id}`} data-help-ref={s.id} style={{ color: "var(--primary)" }}>{s.text}</Link>
      : <React.Fragment key={`${key}-${i}-${j}`}>{s.text}</React.Fragment>));
    out.push(bold ? <strong key={`${key}-${i}`}>{segs}</strong> : <React.Fragment key={`${key}-${i}`}>{segs}</React.Fragment>);
  });
  return out;
}

type Item = { no: string | null; text: string; sub: string[] };
type Block = { kind: "p"; text: string } | { kind: "h3"; text: string } | { kind: "ul" | "ol"; items: Item[] } | { kind: "table"; rows: string[][] };
const LI = /^(-|\d+\.)\s+(.*)$/;

function blocksOf(md: string): Block[] {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    const h = l.match(/^#{2,4}\s+(.*)$/);
    if (h) { out.push({ kind: "h3", text: h[1].trim() }); i++; continue; }
    if (/^\s*\|/.test(l)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) { const cells = lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()); if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells); i++; }
      out.push({ kind: "table", rows }); continue;
    }
    const li = l.match(LI);
    if (li) {
      const kind = li[1] === "-" ? "ul" : "ol"; const items: Item[] = [];
      while (i < lines.length) {
        const m = lines[i].match(LI); const sub = lines[i].match(/^\s{2,}(?:-|\d+\.)?\s*(.*)$/);
        if (m && (m[1] === "-") === (kind === "ul")) { items.push({ no: m[1] === "-" ? null : m[1].replace(".", ""), text: m[2], sub: [] }); i++; continue; }
        if (sub && items.length > 0 && lines[i].trim() && !/^\s*\|/.test(lines[i])) { items[items.length - 1].sub.push(sub[1]); i++; continue; }
        break;
      }
      out.push({ kind, items }); continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^\s*\|/.test(lines[i]) && !LI.test(lines[i]) && !/^#{2,4}\s+/.test(lines[i])) { para.push(lines[i].trim()); i++; }
    out.push({ kind: "p", text: para.join(" ") });
  }
  return out;
}

const cell: React.CSSProperties = { border: "1px solid var(--line)", padding: "6px 8px", verticalAlign: "top", textAlign: "left", fontSize: 12.5 };

/** 本文 1 節。images＝この節の絵（置き場にある物だけが来る＝load.ts）。
 *  ★作り直し（相談役 12/10 17:45・下書き）: steps＝番号の箇条（1. ）を見本の「操作の流れ」の番号つきの箱にする（手順の節だけ・字はそのまま） */
export default function HelpMd({ md, ids, images = [], steps = false }: { md: string; ids: ReadonlySet<number>; images?: HelpImage[]; steps?: boolean }) {
  const blocks = blocksOf(md);
  const placed = new Set<number>();
  const imgEl = (g: HelpImage, k: string) => { const src = helpImageSrcOf(g.名前); return src ? <HelpImageView key={k} src={src} caption={g.説明} /> : null; };
  // ★版 3（決め 12/9 夜・書き方の決まり 4 節）:「下」＝手順の小見出しの頭の字（数字 "3"・英字 "A"・丸数字 "②"・番号なしは小見出しの名前 "キャスト"）。
  //   中の手順まで言う時は "3-2"・"A-2"。小見出しが無い記事は手順の番号だけ（"3"）。
  const secs = blocks.map((b, bi) => ({ b, bi })).filter(({ b }) => b.kind === "h3").map(({ b, bi }) => ({ bi, key: helpSubKeyOf((b as { text: string }).text) }));
  const hasSub = secs.length > 0;
  const secOf = (bi: number): string | null => { let k: string | null = null; for (const s of secs) if (s.bi < bi) k = s.key; return k; };
  const lastBlockOf = (key: string): number => { const i = secs.findIndex((s) => s.key === key); if (i < 0) return -1; return (i + 1 < secs.length ? secs[i + 1].bi : blocks.length) - 1; };
  const take = (pred: (p: { key: string; item: string | null }) => boolean) => images.map((g, gi) => ({ g, gi })).filter(({ g, gi }) => !placed.has(gi) && g.下 != null && pred(helpUnderOf(g.下))).map(({ g, gi }) => { placed.add(gi); return g; });
  const imgsUnder = (bi: number, no: string | null) => (no == null ? [] : hasSub
    ? take((p) => p.item === no && p.key === secOf(bi))
    : take((p) => p.item == null && p.key === no));
  const imgsAfterSec = (bi: number) => (hasSub ? take((p) => p.item == null && lastBlockOf(p.key) === bi) : []);
  return (
    <div className="nox-help-md" style={{ lineHeight: 1.8, fontSize: 14 }}>
      {blocks.map((b, bi) => <React.Fragment key={bi}>{blockEl(b, bi)}{imgsAfterSec(bi).map((g, gi) => imgEl(g, `img-sec-${bi}-${gi}`))}</React.Fragment>)}
      {images.map((g, gi) => (placed.has(gi) ? null : imgEl(g, `img-end-${gi}`)))}
    </div>
  );
  function blockEl(b: Block, bi: number): React.ReactNode {
        if (b.kind === "p") return <p key={bi} style={{ margin: "0 0 8px" }}>{inline(b.text, ids, `p${bi}`)}</p>;
        if (b.kind === "h3") return <h3 key={bi} style={{ fontSize: 14, fontWeight: 800, margin: "12px 0 4px" }}>{inline(b.text, ids, `h${bi}`)}</h3>;
        if (b.kind === "table") return (
          <div key={bi} style={{ overflowX: "auto", margin: "0 0 10px" }} data-help-table="1">
            <table style={{ borderCollapse: "collapse", width: "100%" }}>
              <thead><tr>{(b.rows[0] ?? []).map((c, ci) => <th key={ci} style={{ ...cell, fontWeight: 800 }}>{inline(c, ids, `th${bi}-${ci}`)}</th>)}</tr></thead>
              <tbody>{b.rows.slice(1).map((r, ri) => <tr key={ri}>{r.map((c, ci) => <td key={ci} style={cell}>{inline(c, ids, `td${bi}-${ri}-${ci}`)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        );
        if (steps && b.kind === "ol") return (
          <ol key={bi} className="nox-help-steps" data-help-steps="1" start={b.items[0]?.no ? Number(b.items[0].no) : undefined}>
            {b.items.map((it, ii) => (
              <li key={ii} className="nox-help-step">
                <span className="nox-help-stepnum num" aria-hidden="true">{it.no}</span>
                <div className="nox-help-step-body">{inline(it.text, ids, `li${bi}-${ii}`)}
                  {it.sub.length > 0 && <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{it.sub.map((x, si) => <li key={si}>{inline(x, ids, `ls${bi}-${ii}-${si}`)}</li>)}</ul>}
                  {imgsUnder(bi, it.no).map((g, gi) => imgEl(g, `img-${bi}-${ii}-${gi}`))}
                </div>
              </li>))}
          </ol>
        );
        const Tag = b.kind === "ol" ? "ol" : "ul";
        return (
          <Tag key={bi} style={{ margin: "0 0 8px", paddingLeft: 22 }} start={b.kind === "ol" && b.items[0]?.no ? Number(b.items[0].no) : undefined}>
            {b.items.map((it, ii) => (
              <li key={ii} style={{ margin: "2px 0" }}>{inline(it.text, ids, `li${bi}-${ii}`)}
                {it.sub.length > 0 && <ul style={{ margin: "2px 0", paddingLeft: 18 }}>{it.sub.map((s, si) => <li key={si}>{inline(s, ids, `ls${bi}-${ii}-${si}`)}</li>)}</ul>}
                {b.kind === "ol" && imgsUnder(bi, it.no).map((g, gi) => imgEl(g, `img-${bi}-${ii}-${gi}`))}
              </li>))}
          </Tag>
        );
  }
}
