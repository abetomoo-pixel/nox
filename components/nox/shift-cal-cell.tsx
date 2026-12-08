"use client";

// ★便 SH-UI-c2 C2-19（2026-10-23）: 月カレンダーの日セルと凡例（③・確定シフトタブで共通）。文字は lib/nox/shift/cal-cell.ts・色は globals.css の --cal-*。
//   セルを押すと「その日の配置」ダイアログ（今の部品）＝onClick は呼び出し側。
// ★裁定589（12/7 夜・R2a）: 右上の進行のバッジ（期間の段）・本人に未公開の印と点滅（束 H）・凡例の進行状況・390 の色帯の 1 行（CalLegendLine）は外した＝期間と公開の段が無い。地色（充足）はそのまま。
import type { CSSProperties, ReactNode } from "react";
import { cellTextOf, FILL_WORD, LEGEND_FILL, type CellStat } from "@/lib/nox/shift/cal-cell";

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
