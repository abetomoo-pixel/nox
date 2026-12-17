"use client";
// ★シフトの組み方の便（Agoora 12/17・相談役 12/17 13:31 の 3）: 印刷の紙と○×の反映の段で同じ表（人×日・1 週 1 表・週の計・日ごとの人数）。
//   mode＝print：マスに印と時刻と○×を書く空の枠（下・本・希だけ）。mode＝mark：下・本・希を押すと 空→○→×→空（確と休みは押せない）。
//   390 幅は表を横に送れる形・名前の列は左に固定（相談役 13:31 の決め）。
import type { CSSProperties, ReactNode } from "react";
import { MARK_KIND_WORD, MARK_TOTAL_LABEL, dayCountOf, markTotalTextOf, markableOf, weekDaysOf, type Mark, type MarkItem } from "@/lib/nox/shift/mark";
import type { ShiftSpecialDay } from "@/lib/nox/shift/special-day";

const DOW = ["日", "月", "火", "水", "木", "金", "土"];
const dayHead = (d: string) => { const [y, m, dd] = d.split("-").map(Number); return `${m}/${dd}（${DOW[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]}）`; };
const hm = (s: string) => (s ?? "").slice(0, 5);

// ★便 11（相談役 12/17 17:49 の 1）: 種類ごとの枠と地（画面）。紙は黒だけ＝言葉で見分ける
const KIND_BOX: Readonly<Record<string, CSSProperties>> = {
  draft: { border: "1.5px dashed var(--sub, #a8a49a)", background: "transparent" },
  ask: { border: "1.5px solid #7fb0ff", background: "rgba(127, 176, 255, 0.12)" },
  wish: { border: "1.5px solid var(--gold, #e7c574)", background: "rgba(231, 197, 116, 0.10)" },
  fixed: { border: "1.5px solid rgba(120, 200, 140, 0.75)", background: "rgba(120, 200, 140, 0.14)" },
  off: { border: "1px solid transparent", background: "transparent", color: "var(--sub)" },
};
// ★便 11（相談役 12/17 17:49 の 2）: どの週も同じ幅・同じ列の幅（日の無い列も同じ幅で空ける）
const COL_NAME = 108, COL_DAY = 118, COL_SUM = 64;

export default function MarkGrid({ mode, weeks, casts, items, marks, onToggle, needs, closedDows, specials, printHead }: {
  mode: "print" | "mark";
  weeks: (string | null)[][];
  casts: { id: string; name: string }[];
  items: MarkItem[];
  marks?: Readonly<Record<string, Mark>>;
  onToggle?: (key: string) => void;
  needs: { dow: number; required: number }[];
  closedDows: ReadonlySet<number>;
  specials: ShiftSpecialDay[];
  printHead?: (page: number, pages: number) => ReactNode; // ★便 11（17:47 の 2・3）: 紙の頭の行は各ページに（ページの数つき）
}) {
  const print = mode === "print";
  const line = print ? "1px solid #000" : "1px solid var(--line)";
  const td: CSSProperties = { border: line, padding: print ? "6px 8px 6px 6px" : "4px 5px", verticalAlign: "top", fontSize: print ? 12 : 14, ...(print ? { color: "#000", fontWeight: 700, height: 44 } : {}) }; // ★15:33 f: 印刷は行を高く・字は黒（灰をやめる）・細い字で薄く見えないように 700（印刷では和文の web フォントが読まれず代わりのフォントになる事がある＝どれでも太く）
  const nameTd: CSSProperties = { ...td, fontWeight: 700, ...(print ? {} : { position: "sticky", left: 0, zIndex: 1, background: "var(--card, #11110f)" }) };
  // ★15:33 a: 名前は 2 行まで折り返す（「…」で切らない＝長い名前を区別できる・390 でも）
  const name2: CSSProperties = { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", wordBreak: "break-all", whiteSpace: "normal", lineHeight: 1.35 };
  const byCell = new Map<string, MarkItem[]>();
  for (const it of items) { const k = it.castId + "|" + it.date; const a = byCell.get(k); if (a) a.push(it); else byCell.set(k, [it]); }
  return (
    <div data-mark-grid={mode}>
      {weeks.map((days, wi) => (
        <div key={wi} className={print ? "nox-print-page" : undefined} style={{ marginBottom: print ? 0 : 18, ...(print && wi < weeks.length - 1 ? { breakAfter: "page", pageBreakAfter: "always" } : {}) }} data-mark-week={wi + 1}>
          {print && printHead ? printHead(wi + 1, weeks.length) : null}
          <div style={print ? {} : { overflowX: "auto", WebkitOverflowScrolling: "touch" }} data-mark-scroll="1">
            <table style={{ borderCollapse: "collapse", tableLayout: "fixed", width: "100%", ...(print ? { color: "#000" } : { minWidth: COL_NAME + COL_DAY * 7 + COL_SUM }) }} data-mark-table="1">
              {print
                ? <colgroup><col style={{ width: "13%" }} />{days.map((_, i) => <col key={i} style={{ width: "11%" }} />)}<col style={{ width: "10%" }} /></colgroup>
                : <colgroup><col style={{ width: COL_NAME }} />{days.map((_, i) => <col key={i} style={{ width: COL_DAY }} />)}<col style={{ width: COL_SUM }} /></colgroup>}
              <thead>
                <tr>
                  <th style={{ ...nameTd, textAlign: "left" }}>キャスト</th>
                  {days.map((d, i) => {
                    const closed = d ? dayCountOf(items, d, needs, closedDows, specials).closed : false;
                    return <th key={i} className="num" style={{ ...td, textAlign: "center", fontWeight: 700, background: print ? (closed ? "#eee" : undefined) : closed ? "var(--card2, #22221e)" : undefined }} data-mark-day={d ?? ""}>{d ? <>{dayHead(d)}{closed ? <><br />定休</> : null}</> : ""}</th>;
                  })}
                  <th style={{ ...td, textAlign: "center" }}>週の計</th>
                </tr>
              </thead>
              <tbody>
                {casts.map((c) => (
                  <tr key={c.id} data-mark-cast={c.id} style={{ breakInside: "avoid", pageBreakInside: "avoid" }}>
                    <td style={nameTd} title={c.name}><div style={name2} data-mark-name="1">{c.name}</div></td>
                    {days.map((d, i) => {
                      const list = d ? byCell.get(c.id + "|" + d) ?? [] : [];
                      return (
                        <td key={i} style={td}>
                          {list.map((it) => {
                            const m = marks?.[it.key] ?? "";
                            const can = markableOf(it.kind);
                            // ★便 11（17:49 の 1）: マスは 2 行＝上に言葉・下に時刻（休み希望は言葉だけ）
                            const text = <span style={{ display: "block", minWidth: 0 }}><span style={{ display: "block", fontSize: print ? 12 : 13, fontWeight: 700, lineHeight: 1.3 }} data-mark-word="1">{MARK_KIND_WORD[it.kind]}</span>{it.kind === "off" ? null : <span className="num" style={{ display: "block", lineHeight: 1.35 }}>{`${hm(it.startHm)}-${hm(it.endHm)}`}</span>}</span>;
                            if (print) return (
                              <div key={it.key} style={{ display: "flex", alignItems: "center", gap: 6, minHeight: 34, color: "#000", breakInside: "avoid", pageBreakInside: "avoid" }} data-mark-item={it.kind}>
                                <span style={{ flex: 1, minWidth: 0 }}>{text}</span>
                                {can && <span aria-hidden="true" style={{ display: "inline-block", width: 26, height: 26, border: "1.5px solid #000", flex: "none", marginRight: 4, boxSizing: "border-box" }} data-mark-box="1" />}{/* ★15:33 f: 手で ○× を書ける大きさ ★便 11（17:47 の 4）: 右の枠とすき間 */}
                              </div>
                            );
                            if (!can) return <div key={it.key} style={{ padding: "4px 6px", margin: "2px 0", borderRadius: 8, ...KIND_BOX[it.kind] }} data-mark-item={it.kind}>{text}</div>;
                            return (
                              <button key={it.key} type="button" onClick={() => onToggle?.(it.key)} aria-pressed={m !== ""} aria-label={`${c.name} ${d} ${MARK_KIND_WORD[it.kind]} ${m === "o" ? "○" : m === "x" ? "×" : "印なし"}`}
                                data-mark-item={it.kind} data-mark-state={m || "none"}
                                style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", minHeight: 44, margin: "2px 0", padding: "4px 6px", borderRadius: 8, fontFamily: "inherit", fontSize: 14, cursor: "pointer", textAlign: "left",
                                  ...KIND_BOX[it.kind],
                                  ...(m === "x" ? { border: "2px solid var(--danger, #e26762)" } : m === "o" ? { border: "2px solid var(--gold, #e7c574)", background: "var(--gold, #e7c574)" } : {}), color: m === "o" ? "#15120c" : "var(--ink)", textDecoration: m === "x" ? "line-through" : "none" }}>
                                <span style={{ flex: 1 }}>{text}</span>
                                <b style={{ fontSize: 16, minWidth: 16, textAlign: "center", color: m === "x" ? "var(--danger, #e26762)" : undefined, textDecoration: "none" }}>{m === "o" ? "○" : m === "x" ? "×" : ""}</b>
                              </button>
                            );
                          })}
                        </td>
                      );
                    })}
                    <td className="num" style={{ ...td, textAlign: "center" }}>{weekDaysOf(items, c.id, days)} 日</td>
                  </tr>
                ))}
                <tr data-mark-total="1">
                  <td style={{ ...nameTd, fontWeight: 700 }}>{MARK_TOTAL_LABEL}</td>
                  {days.map((d, i) => {
                    if (!d) return <td key={i} style={td} />;
                    const x = dayCountOf(items, d, needs, closedDows, specials);
                    return <td key={i} className="num" style={{ ...td, textAlign: "center", color: !print && x.need !== null && x.have < x.need ? "var(--danger, #e26762)" : undefined }}>{markTotalTextOf(x.have, x.need, x.closed)}</td>;
                  })}
                  <td style={td} />
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
