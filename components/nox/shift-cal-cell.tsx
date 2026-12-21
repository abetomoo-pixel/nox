"use client";

// ★便 SH-UI-c2 C2-19（2026-10-23）: 月カレンダーの日セルと凡例（③・確定シフトタブで共通）。文字は lib/nox/shift/cal-cell.ts・色は globals.css の --cal-*。
//   セルを押すと「その日の配置」ダイアログ（今の部品）＝onClick は呼び出し側。
// ★裁定589（12/7 夜・R2a）: 右上の進行のバッジ（期間の段）・本人に未公開の印と点滅（束 H）・凡例の進行状況・390 の色帯の 1 行（CalLegendLine）は外した＝期間と公開の段が無い。地色（充足）はそのまま。
import type { CSSProperties, ReactNode } from "react";
import { cellTextOf, FILL_WORD, LEGEND_FILL, MONTH_LEGEND, monthCellOf, type CellStat } from "@/lib/nox/shift/cal-cell";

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

// ═══ ★シフトの便 3（相談役 12/21 夜の 2）: シフト作成の月カレンダーの新しい日のセル（部品の名前も CSS のクラスも新しい＝前の CalCell は「配置を組む」が使うので触らない） ═══
//   日付・状態の札（確定／一部確定／下書き／未定）・人数（下書きも入れた数）・足り具合の札（OK・多い +N・不足 あと N）・人件費。
//   過ぎた日は灰・休業は斜線・今日は青の枠・未定の日は地はふつうで札が赤の枠と赤の字。390〜767 は日付・人数・「あと N」だけ（札と人件費は CSS で出さない）。
//   押すと今の「（日付）の割当」の窓（onClick は呼び出し側）。
export function PlanMonthCell({ ymd, total, confirmed, required, past, today, closed, closedLabel, yen, onClick }: {
  ymd: string; total: number; confirmed: number; required: number; past?: boolean; today?: boolean; closed?: boolean; closedLabel?: string; yen?: string | null; onClick?: () => void;
}) {
  const cls = ["nox-pmc", past ? "past" : "", today ? "today" : "", closed ? "closed" : ""].filter(Boolean).join(" ");
  if (closed) return (
    <button type="button" className={cls} data-pmc={ymd} data-pmc-closed="1" onClick={onClick} aria-label={`${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))} ${closedLabel ?? "休業"}`}>
      <span className="nox-pmc-d num">{Number(ymd.slice(8))}</span>
      <span className="nox-pmc-cl">{closedLabel ?? "休業"}</span>
    </button>
  );
  const v = monthCellOf(total, confirmed, required, past === true);
  return (
    <button type="button" className={cls} data-pmc={ymd} data-pmc-state={v.state} onClick={onClick}
      aria-label={`${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))} ${v.stateWord} ${v.count}人${v.fit ? ` ${v.fit.text}` : ""}`}>
      <span className="nox-pmc-hd"><span className="nox-pmc-d num">{Number(ymd.slice(8))}{today && <small className="nox-pmc-today" data-pmc-today="1">今日</small>}</span>{v.showState && <span className={`nox-pmc-st st-${v.state}`} data-pmc-st={v.state}>{v.stateWord}</span>}</span>{/* ★v7b の決め 1・6: 過ぎた 0 人の日は札なし・今日は「今日」の字 */}
      <span className="nox-pmc-n num">{v.count}<small> 人</small></span>
      {v.fit && <span className={`nox-pmc-fit fit-${v.fit.kind}`} data-pmc-fit={v.fit.kind}><span className="w">{v.fit.text}</span>{v.fit.narrow && <span className="nw">{v.fit.narrow}</span>}</span>}
      {yen && <span className="nox-pmc-y num">{yen}</span>}
    </button>
  );
}
/** 凡例 7 つ（未定・下書き一部確定・確定・過去日・定休日・今日・不足） */
export function PlanMonthLegend({ style }: { style?: CSSProperties }) {
  return (
    <div className="nox-pmc-legend" data-pmc-legend="1" style={style}>
      {MONTH_LEGEND.map(([k, l]) => <span key={k} className="it"><i className={`sw sw-${k}`} />{l}</span>)}
    </div>
  );
}
