"use client";
// ★シフトの組み方の便（Agoora 12/17・相談役 12/17 13:31 の 3）: 印刷の紙と○×の反映の段で同じ表（人×日・1 週 1 表・週の計・日ごとの人数）。
//   mode＝print：マスに印と時刻と○×を書く空の枠（下・本・希だけ）。mode＝mark：下・本・希を押すと 空→○→×→空（確と休みは押せない）。
//   390 幅は表を横に送れる形・名前の列は左に固定（相談役 13:31 の決め）。
import type { CSSProperties } from "react";
import { MARK_KIND_LABEL, MARK_TOTAL_LABEL, dayCountOf, markTotalTextOf, markableOf, weekDaysOf, type Mark, type MarkItem } from "@/lib/nox/shift/mark";
import type { ShiftSpecialDay } from "@/lib/nox/shift/special-day";

const DOW = ["日", "月", "火", "水", "木", "金", "土"];
const dayHead = (d: string) => { const [y, m, dd] = d.split("-").map(Number); return `${m}/${dd}（${DOW[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]}）`; };
const hm = (s: string) => (s ?? "").slice(0, 5);

export default function MarkGrid({ mode, weeks, casts, items, marks, onToggle, needs, closedDows, specials }: {
  mode: "print" | "mark";
  weeks: (string | null)[][];
  casts: { id: string; name: string }[];
  items: MarkItem[];
  marks?: Readonly<Record<string, Mark>>;
  onToggle?: (key: string) => void;
  needs: { dow: number; required: number }[];
  closedDows: ReadonlySet<number>;
  specials: ShiftSpecialDay[];
}) {
  const print = mode === "print";
  const line = print ? "1px solid #000" : "1px solid var(--line)";
  const td: CSSProperties = { border: line, padding: print ? "7px 6px" : "4px 5px", verticalAlign: "top", minWidth: print ? 0 : 104, fontSize: print ? 12 : 12, ...(print ? { color: "#000", fontWeight: 700, height: 44 } : {}) }; // ★15:33 f: 印刷は行を高く・字は黒（灰をやめる）・細い字で薄く見えないように 700（印刷では和文の web フォントが読まれず代わりのフォントになる事がある＝どれでも太く）
  const nameTd: CSSProperties = { ...td, minWidth: print ? 0 : 84, maxWidth: print ? "none" : 104, fontWeight: 700, ...(print ? {} : { position: "sticky", left: 0, zIndex: 1, background: "var(--card, #11110f)" }) };
  // ★15:33 a: 名前は 2 行まで折り返す（「…」で切らない＝長い名前を区別できる・390 でも）
  const name2: CSSProperties = { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", wordBreak: "break-all", whiteSpace: "normal", lineHeight: 1.35 };
  const byCell = new Map<string, MarkItem[]>();
  for (const it of items) { const k = it.castId + "|" + it.date; const a = byCell.get(k); if (a) a.push(it); else byCell.set(k, [it]); }
  return (
    <div data-mark-grid={mode}>
      {weeks.map((days, wi) => (
        <div key={wi} className={print ? "nox-print-page" : undefined} style={{ marginBottom: print ? 0 : 18 }} data-mark-week={wi + 1}>
          <div style={print ? {} : { overflowX: "auto", WebkitOverflowScrolling: "touch" }} data-mark-scroll="1">
            <table style={{ borderCollapse: "collapse", width: print ? "100%" : undefined, tableLayout: print ? "fixed" : undefined, color: print ? "#000" : undefined }}>
              <thead>
                <tr>
                  <th style={{ ...nameTd, textAlign: "left" }}>キャスト</th>
                  {days.map((d, i) => {
                    const closed = d ? dayCountOf(items, d, needs, closedDows, specials).closed : false;
                    return <th key={i} className="num" style={{ ...td, textAlign: "center", fontWeight: 700, background: print ? (closed ? "#eee" : undefined) : closed ? "var(--card2, #22221e)" : undefined }} data-mark-day={d ?? ""}>{d ? <>{dayHead(d)}{closed ? <><br />定休</> : null}</> : ""}</th>;
                  })}
                  <th style={{ ...td, textAlign: "center", minWidth: print ? 0 : 48 }}>週の計</th>
                </tr>
              </thead>
              <tbody>
                {casts.map((c) => (
                  <tr key={c.id} data-mark-cast={c.id}>
                    <td style={nameTd} title={c.name}><div style={name2} data-mark-name="1">{c.name}</div></td>
                    {days.map((d, i) => {
                      const list = d ? byCell.get(c.id + "|" + d) ?? [] : [];
                      return (
                        <td key={i} style={td}>
                          {list.map((it) => {
                            const m = marks?.[it.key] ?? "";
                            const can = markableOf(it.kind);
                            const text = <><b>{MARK_KIND_LABEL[it.kind]}</b> {it.kind === "off" ? null : <span className="num">{`${hm(it.startHm)}-${hm(it.endHm)}`}</span>}</>;
                            if (print) return (
                              <div key={it.key} style={{ display: "flex", alignItems: "center", gap: 6, lineHeight: 1.5, minHeight: 30, color: "#000" }} data-mark-item={it.kind}>
                                <span style={{ flex: 1 }}>{text}</span>
                                {can && <span aria-hidden="true" style={{ display: "inline-block", width: 26, height: 26, border: "1.5px solid #000", flex: "none" }} data-mark-box="1" />}{/* ★15:33 f: 手で ○× を書ける大きさ */}
                              </div>
                            );
                            if (!can) return <div key={it.key} style={{ padding: "4px 2px", color: "var(--sub)", lineHeight: 1.5 }} data-mark-item={it.kind}>{text}</div>;
                            return (
                              <button key={it.key} type="button" onClick={() => onToggle?.(it.key)} aria-pressed={m !== ""} aria-label={`${c.name} ${d} ${MARK_KIND_LABEL[it.kind]} ${m === "o" ? "○" : m === "x" ? "×" : "印なし"}`}
                                data-mark-item={it.kind} data-mark-state={m || "none"}
                                style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", minHeight: 40, margin: "2px 0", padding: "4px 6px", borderRadius: 8, fontFamily: "inherit", fontSize: 12, cursor: "pointer", textAlign: "left",
                                  border: m === "x" ? "2px solid var(--danger, #e26762)" : m === "o" ? "2px solid var(--gold, #e7c574)" : "1px solid var(--line)",
                                  background: m === "o" ? "var(--gold, #e7c574)" : "transparent", color: m === "o" ? "#15120c" : "var(--ink)", textDecoration: m === "x" ? "line-through" : "none" }}>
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
