"use client";

// ★便 SH-UI-c2 C2-19（2026-10-23）: 月カレンダーの日セルと凡例（③・確定シフトタブで共通）。文字は lib/nox/shift/cal-cell.ts・色は globals.css の --cal-*。
//   セルを押すと「その日の配置」ダイアログ（今の部品）＝onClick は呼び出し側。
// ★裁定589（12/7 夜・R2a）: 右上の進行のバッジ（期間の段）・本人に未公開の印と点滅（束 H）・凡例の進行状況・390 の色帯の 1 行（CalLegendLine）は外した＝期間と公開の段が無い。地色（充足）はそのまま。
import type { CSSProperties, ReactNode } from "react";
import { cellTextOf, FILL_WORD, LEGEND_FILL, type CellStat } from "@/lib/nox/shift/cal-cell";
import { boardCellOf, PLAN_LEGEND, ROSTER_LEGEND } from "@/lib/nox/shift/board-cell"; // ★便 4
import { cellNamesOf } from "@/lib/nox/shift/cell-names";

export function CalCell({ ymd, stat, past, sel, today, onClick, title, extra, yen, closed, holiday }: {
  ymd: string; stat: CellStat; past?: boolean; sel?: boolean; today?: boolean; closed?: boolean; // ★便 NR-1 B①: 定休日
  /** ★2026-11-22（相談役 19:40 の 1-a）: 臨時休業＝中央「休業」 */ holiday?: boolean;
  onClick?: () => void; title?: string; extra?: ReactNode; yen?: string | null;
}) {
  const tx = cellTextOf(stat, closed === true, holiday === true);
  const cls = ["nox-cald", "nox-cald2", `fill-${tx.fill}`, past ? "past" : "", sel ? "sel" : "", today ? "today" : ""].filter(Boolean).join(" ");
  return (
    <button type="button" className={cls} data-cal-cell={ymd} data-cal-fill={tx.fill} data-cal-closed={closed ? "1" : undefined} onClick={onClick} title={title ?? `${ymd}・${closed && holiday ? "臨時休業" : FILL_WORD[tx.fill]}`}>
      <span className="nox-cald-n num">{Number(ymd.slice(8))}</span>
      <span className="nox-cald-ctr num" data-cal-center="1">{tx.center}{tx.pending && <small className="nox-cald-pd">（{tx.pending}）</small>}</span>
      {tx.sub && <span className="nox-cald-sub" data-cal-sub="1">{tx.sub}</span>}
      {yen && <span className="nox-cald-y num">{yen}</span>}
      {extra}
    </button>
  );
}

/** 凡例＝必要人数の充足（地色）4 つ＋定休日 */
export function CalLegend({ style }: { style?: CSSProperties }) {
  return (
    <div className="nox-callegend" data-cal-legend="1" style={style}>
      <div className="nox-callegend-col" data-cal-legend-col="fill"><span className="nox-callegend-h">必要人数の充足（地色）</span>{[...LEGEND_FILL, ["closed", "定休日（対象外）"] as const].map(([k, l]) => <span key={k} className="nox-callegend-it"><i className={`nox-callegend-sw fill-${k}`} />{l}</span>)}</div>
    </div>
  );
}

// ═══ ★シフトの便 3 → ★便 4（相談役 12/22・見本 v8／v10）: シフト作成の月カレンダーと確定シフトのカレンダーで同じマス（前の CalCell は「配置を組む」が使うので触らない） ═══
//   日付・「配置／必要」・状態の字 1 つ（board-cell.ts）。地の色で見分ける。PC は人件費（シフト作成）か、名前と時刻を 3 人まで＋「ほか N 人」（確定シフト）。390〜767 は 3 段だけ。
//   押すと今の窓（onClick は呼び出し側）。
export function PlanMonthCell({ ymd, have, confirmed, required, past, today, closed, closedLabel, yen, mode = "plan", people = null, onClick }: {
  ymd: string; have: number; confirmed: number; required: number; past?: boolean; today?: boolean; closed?: boolean; closedLabel?: string; yen?: string | null; mode?: "plan" | "roster";
  /** 確定シフト＝その日の確定の人（名前・時刻） */ people?: { id: string; name: string; time: string }[] | null; onClick?: () => void;
}) {
  const day = `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;
  const v = boardCellOf({ have, confirmed, required, past: past === true, mode });
  const cls = ["nox-pmc", closed ? "closed" : `tone-${v.tone}`, v.past ? "past" : "", today ? "today" : ""].filter(Boolean).join(" ");
  const head = <span className="nox-pmc-d num">{Number(ymd.slice(8))}{today && <small className="nox-pmc-today" data-pmc-today="1">今日</small>}</span>;
  const shown = cellNamesOf((people ?? []).map((p) => p.name));
  const list = people && people.length > 0 && <>
    {people.slice(0, shown.shown.length).map((p) => <span key={p.id} className="nox-pmc-p"><span className="nm">{p.name}</span><span className="num">{p.time}</span></span>)}
    {shown.rest > 0 && <span className="nox-pmc-p more num">ほか {shown.rest} 人</span>}
  </>;
  if (closed) return (
    <button type="button" className={cls} data-pmc={ymd} data-pmc-closed="1" onClick={onClick} aria-label={`${day} ${closedLabel ?? "休業"}${people?.length ? ` 確定 ${people.length} 人` : ""}`}>
      <span className="nox-pmc-hd">{head}<span className="nox-pmc-st">{closedLabel ?? "休業"}</span></span>
      {people && people.length > 0 && <span className="nox-pmc-n num nox-pmc-bad">{people.length}<small> 人</small></span>}
      {list}
    </button>
  );
  return (
    <button type="button" className={cls} data-pmc={ymd} data-pmc-state={v.tone} onClick={onClick} aria-label={`${day} ${v.count}${v.unit ? " 人" : ""}${v.word ? ` ${v.word}` : ""}`}>
      <span className="nox-pmc-hd">{head}{v.word && <span className="nox-pmc-st" data-pmc-st={v.tone}><span className="w">{v.word}</span><span className="nw">{v.narrow}</span></span>}</span>
      <span className="nox-pmc-n num">{v.count}{v.unit && <small> 人</small>}</span>
      {list}
      {yen && <span className="nox-pmc-y num">{yen}</span>}
    </button>
  );
}
/** 凡例（シフト作成 7 つ・確定シフト 5 つ＋見方の 1 行） */
export function PlanMonthLegend({ mode = "plan", style }: { mode?: "plan" | "roster"; style?: CSSProperties }) {
  return (
    <div className="nox-pmc-legend" data-pmc-legend={mode} style={style}>
      {(mode === "roster" ? ROSTER_LEGEND : PLAN_LEGEND).map(([k, l]) => <span key={k} className="it"><i className={`sw sw-${k}`} />{l}</span>)}
      {mode === "roster" && <span className="it nt">数は「確定した人数／必要人数」。日を押すと、その日の全員が開きます</span>}
    </div>
  );
}
