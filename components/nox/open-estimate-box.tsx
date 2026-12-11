"use client";

// ★束 N の 1 節 版 2（開卓の窓の金額・相談役 12/9 の決め D-1／D-2）: 開卓の窓の見込みの枠。
//   上に合計見込み（税込）を大きく 1 行（＝開卓の直後の伝票の合計・DB の check_open_estimate の due）→ 内訳を 1 行ずつ（.nox-sumrow＝数字は右そろえ）。
//   品目の名前は伝票の明細に入る名前そのまま（指名料・同伴料も額つき＝合計に入っている）。
//   幅 480px 以下は内訳を畳む（「内訳を見る」で開く・合計は畳みの外）。広い幅は畳まない＝globals.css の .nox-openest。
//   この部品は計算しない（行は openEstimateViewOf の返り）・RPC も呼ばない（呼ぶのは register-board）。畳みの状態は部品の中だけ。
import { useState } from "react";
import { OPEN_EST_DUE_LABEL, OPEN_EST_FOLD_CLOSE, OPEN_EST_FOLD_OPEN, OPEN_EST_LOADING, type OpenEstView } from "@/lib/nox/register/open-estimate-db";

const yen = (n: number) => "¥" + n.toLocaleString();

export default function OpenEstimateBox({ view, loading = false, ngText = null }: { view: OpenEstView | null; loading?: boolean; ngText?: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="nox-inset nox-openest" data-open-estimate="1" data-open-est-v="2" data-open={open ? "1" : "0"} data-open-est-loading={loading ? "1" : undefined}
      data-open-est-due={view?.due} data-open-est-sum={view?.sum} data-open-est-mirror={view ? (view.mirrorDue === view.due ? "ok" : "ng") : undefined} style={{ padding: "10px 14px", marginBottom: 18 }}>
      <div className="nox-openest-head" data-open-est-total="1">
        <span className="lbl">{OPEN_EST_DUE_LABEL}</span>
        <span className="num" style={loading ? { opacity: 0.5 } : undefined}>{view ? yen(view.due) : loading ? OPEN_EST_LOADING : "—"}</span>
      </div>
      {!view && ngText && !loading && <div className="nox-openest-duenote" data-open-est-ng="1">{ngText}</div>}
      {view && view.rows.length > 0 && (
        <>
          <button type="button" className="nox-openest-toggle" aria-expanded={open} data-open-est-toggle="1" onClick={() => setOpen((v) => !v)}>
            {open ? `${OPEN_EST_FOLD_CLOSE} ▴` : `${OPEN_EST_FOLD_OPEN} ▾`}
          </button>
          <div className="nox-openest-rows" data-open-est-rows={view.rows.length}>
            {view.rows.map((r, i) => (
              <div key={`${r.key}-${i}`} className={`nox-sumrow${r.summed ? "" : " item"}`} data-open-est-row={r.key} data-open-est-fee={r.feeKind ?? undefined} data-open-vip={r.feeKind === "vip_charge" ? "1" : undefined}>
                <span>
                  {r.label}{r.detail ? <span className="d">{r.detail}</span> : null}
                  {r.note ? <span className="n">{r.note}</span> : null}
                </span>
                <span className="num">{r.key === "rounding" && r.amount > 0 ? "+" : r.amount < 0 ? "−" : ""}{yen(Math.abs(r.amount))}</span>
              </div>
            ))}
            {view.taxIncluded !== null && (
              <div className="nox-sumrow item" data-open-est-row="taxin" style={{ borderTop: 0 }}>
                <span>うち消費税</span>
                <span className="num">{yen(view.taxIncluded)}</span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
