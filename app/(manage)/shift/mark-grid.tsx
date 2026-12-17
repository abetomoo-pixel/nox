"use client";
// ★シフトの組み方の便（Agoora 12/17・相談役 12/17 13:31 の 3）: 印刷の紙と○×の反映の段で同じ表（人×日・1 週 1 表・週の計・日ごとの人数）。
//   mode＝print：マスに印と時刻と○×を書く空の枠（下・本・希だけ）。mode＝mark：下・本・希を押すと 空→○→×→空（確と休みは押せない）。
//   390 幅は表を横に送れる形・名前の列は左に固定（相談役 13:31 の決め）。
import type { CSSProperties } from "react";
import { MARK_KIND_LABEL, dayCountOf, markableOf, weekDaysOf, type Mark, type MarkItem } from "@/lib/nox/shift/mark";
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
  const td: CSSProperties = { border: line, padding: print ? "3px 4px" : "4px 5px", verticalAlign: "top", minWidth: print ? 0 : 104, fontSize: print ? 10.5 : 12 };
  const nameTd: CSSProperties = { ...td, minWidth: print ? 0 : 84, maxWidth: print ? "none" : 96, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontWeight: 700, ...(print ? {} : { position: "sticky", left: 0, zIndex: 1, background: "var(--card, #11110f)" }) };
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
                    <td style={nameTd} title={c.name}>{c.name}</td>
                    {days.map((d, i) => {
                      const list = d ? byCell.get(c.id + "|" + d) ?? [] : [];
                      return (
                        <td key={i} style={td}>
                          {list.map((it) => {
                            const m = marks?.[it.key] ?? "";
                            const can = markableOf(it.kind);
                            const text = <><b>{MARK_KIND_LABEL[it.kind]}</b> <span className="num">{it.kind === "off" ? "休み希望" : `${hm(it.startHm)}-${hm(it.endHm)}`}</span></>;
                            if (print) return (
                              <div key={it.key} style={{ display: "flex", alignItems: "center", gap: 4, lineHeight: 1.5, color: it.kind === "wish" ? "#666" : "#000" }} data-mark-item={it.kind}>
                                <span style={{ flex: 1 }}>{text}</span>
                                {can && <span aria-hidden="true" style={{ display: "inline-block", width: 14, height: 14, border: "1px solid #000", flex: "none" }} data-mark-box="1" />}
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
                  <td style={{ ...nameTd, fontWeight: 400 }}>確＋下／要</td>
                  {days.map((d, i) => {
                    if (!d) return <td key={i} style={td} />;
                    const x = dayCountOf(items, d, needs, closedDows, specials);
                    return <td key={i} className="num" style={{ ...td, textAlign: "center", color: !print && x.need !== null && x.have < x.need ? "var(--danger, #e26762)" : undefined }}>{x.closed ? "定休" : `${x.have}／${x.need ?? "—"}`}</td>;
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
