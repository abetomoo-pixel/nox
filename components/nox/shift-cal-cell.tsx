"use client";

// ★便 SH-UI-c2 C2-19（2026-10-23）: 月カレンダーの日セルと凡例（③④・確定シフトタブで共通）。文字は lib/nox/shift/cal-cell.ts・色は globals.css の --cal-*／--stg-*。
//   セルを押すと「その日の配置」ダイアログ（今の部品）＝onClick は呼び出し側。
import type { CSSProperties, ReactNode } from "react";
import type { PeriodCellStage } from "@/lib/nox/shift/period-cell";
import { cellTextOf, FILL_WORD, LEGEND_FILL, LEGEND_STAGE, STAGE_WORD, type CellStat } from "@/lib/nox/shift/cal-cell";

export function CalCell({ ymd, stat, stage, past, sel, today, onClick, title, extra, yen, closed, holiday, unpub = "", unpubLabel }: {
  ymd: string; stat: CellStat; stage: PeriodCellStage; past?: boolean; sel?: boolean; today?: boolean; closed?: boolean; // ★便 NR-1 B①: 定休日
  /** ★2026-11-22（相談役 19:40 の 1-a）: 臨時休業＝中央「休業」 */ holiday?: boolean;
  onClick?: () => void; title?: string; extra?: ReactNode; yen?: string | null;
  /** ★裁定577（束 H）: 確定があって本人にまだ見えない日＝"mark"（印）・その期間が 3 日前からの警告中＝"warn"（点滅・動きを減らす端末は赤の太い枠） */
  unpub?: "" | "mark" | "warn"; unpubLabel?: string;
}) {
  const tx = cellTextOf(stat, closed === true, holiday === true);
  const cls = ["nox-cald", "nox-cald2", `fill-${tx.fill}`, past ? "past" : "", sel ? "sel" : "", today ? "today" : "", unpub ? "nox-cald--unpub" : "", unpub === "warn" ? "nox-cald--pubwarn" : ""].filter(Boolean).join(" ");
  return (
    <button type="button" className={cls} data-cal-cell={ymd} data-cal-fill={tx.fill} data-cal-stage={stage} data-cal-closed={closed ? "1" : undefined} onClick={onClick} title={title ?? `${ymd}・${closed && holiday ? "臨時休業" : FILL_WORD[tx.fill]}・${STAGE_WORD[stage]}`}>
      <span className="nox-cald-n num">{Number(ymd.slice(8))}</span>
      {unpub && <span className={`nox-cald-unpub${unpub === "warn" ? " nox-cald-unpub--warn" : ""}`} data-cell-unpub={unpub}>{unpubLabel}</span>}
      <span className={`nox-cald-bd stg-${stage}`} data-cal-badge={stage}>{STAGE_WORD[stage]}</span>
      <span className="nox-cald-ctr num" data-cal-center="1">{tx.center}{tx.pending && <small className="nox-cald-pd">（{tx.pending}）</small>}</span>
      {tx.sub && <span className="nox-cald-sub" data-cal-sub="1">{tx.sub}</span>}
      {yen && <span className="nox-cald-y num">{yen}</span>}
      {extra}
    </button>
  );
}

/** 凡例＝進行状況 5 つ／充足状況 4 つの 2 列（390px は 2 段） */
export function CalLegend({ style }: { style?: CSSProperties }) {
  return (
    <div className="nox-callegend" data-cal-legend="1" style={style}>
      <div className="nox-callegend-col" data-cal-legend-col="stage"><span className="nox-callegend-h">進行状況（右上バッジ）</span>{LEGEND_STAGE.map(([k, l]) => <span key={k} className="nox-callegend-it"><i className={`nox-cald-bd stg-${k}`}>{l}</i></span>)}</div>
      <div className="nox-callegend-col" data-cal-legend-col="fill"><span className="nox-callegend-h">必要人数の充足（地色）</span>{[...LEGEND_FILL, ["closed", "定休日（対象外）"] as const].map(([k, l]) => <span key={k} className="nox-callegend-it"><i className={`nox-callegend-sw fill-${k}`} />{l}</span>)}</div>
    </div>
  );
}

/** ★便 M2 M-15（Agoora 確定 10/27）: 390 の凡例＝カレンダーの下に 1 行（進行状況の色帯＝セル上端の帯と同じ色）。≤430 だけ表示・それより広い画面は CalLegend のまま */
export function CalLegendLine() {
  return (
    <div className="nox-callegend-line" data-cal-legend-line="1">
      {LEGEND_STAGE.map(([k, l]) => <span key={k}><i className={`nox-calband stg-${k}`} aria-hidden="true" />{l}</span>)}
    </div>
  );
}
