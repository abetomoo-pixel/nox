"use client";
// ★シフトの便 3 の 5 の c（相談役 12/21 夜）: 日ごとの必要人数＝日の割当の窓（shift-board の dayModal）の中の小さい欄。
//   0351 の set_staffing_need_day（店×日の帯を丸ごと置き換え・空の配列＝曜日の基本へ戻す・過ぎた日は断る）を呼ぶだけ（本番に当たっている）。
//   直せるのは今ある帯（その日の上書きか、無ければ曜日の帯）の人数だけ。帯を足す・時刻を変えるのは「必要人数を設定 ›」の窓（曜日の基本）のまま＝今の動きを変えない方で決めた。
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import { bandMinLabelOf } from "@/lib/nox/shift/half-hour";
import { rpcErrJa } from "@/lib/nox/ui/rpc-err";
import { Message } from "@/components/ui/toast"; // ★便 3 の残り: 断りの字は共通の Message（verify-nox-messages の ms(2-1)）

type Band = { from_min: number; to_min: number; required: number };

function errJa(m: string): string {
  if (m.includes("past day")) return "過ぎた日の必要人数は直せません";
  if (m.includes("bad required")) return "必要人数は 0〜99 で入れてください";
  if (m.includes("bad band") || m.includes("overlap")) return "時間帯の指定が正しくありません";
  return rpcErrJa(m);
}

export default function DayNeedPanel({ storeId, date, bands, overridden, onSaved }: {
  storeId: string; date: string;
  /** その日の帯（needRowsForDayOf の結果＝上書きがあれば上書き・無ければ曜日の帯） */
  bands: readonly Band[];
  /** その日に上書きの行があるか */
  overridden: boolean;
  onSaved: (text: string) => void | Promise<void>;
}) {
  const key = bands.map((b) => `${b.from_min}-${b.to_min}-${b.required}`).join(",");
  const [vals, setVals] = useState<string[]>(() => bands.map((b) => String(b.required)));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setVals(bands.map((b) => String(b.required))); setErr(null); }, [key, date]); // eslint-disable-line react-hooks/exhaustive-deps
  if (bands.length === 0) return null;
  const changed = bands.some((b, i) => String(b.required) !== vals[i]);
  const label = (b: Band) => (b.from_min === 0 && b.to_min === 1440 ? "終日" : `${bandMinLabelOf(b.from_min)}〜${bandMinLabelOf(b.to_min)}`);

  async function send(rows: Band[], okText: string) {
    setBusy(true); setErr(null);
    const { error } = await createClient().rpc("set_staffing_need_day", { p_store_id: storeId, p_date: date, p_rows: rows });
    setBusy(false);
    if (error) { setErr(errJa(error.message)); return; }
    await onSaved(okText);
  }
  function save() {
    const rows: Band[] = [];
    for (let i = 0; i < bands.length; i++) {
      const n = Number(vals[i]);
      if (!Number.isInteger(n) || n < 0 || n > 99) { setErr("必要人数は 0〜99 で入れてください"); return; }
      rows.push({ from_min: bands[i].from_min, to_min: bands[i].to_min, required: n });
    }
    void send(rows, "この日の必要人数を保存しました");
  }

  return (
    <div style={{ border: "1px solid var(--line2)", borderRadius: 10, padding: "10px 12px", margin: "0 0 10px" }} data-day-need="1">
      {/* ★相談役 12/23 朝の 4: 題「この日の必要人数」は日の窓の畳みの見出しに在るので、ここには出さない（この日だけの札は残す） */}
      {overridden && <p style={{ margin: "0 0 4px" }}><span className="nox-stpill" style={{ fontSize: 14 }} data-day-need-over="1">この日だけ</span></p>}
      <p style={{ fontSize: 14, fontWeight: 600, margin: "0 0 8px", color: "var(--ink)" }}>{overridden ? "この日だけの人数です。曜日の設定に戻すこともできます。" : "曜日の設定の人数です。変えるとこの日だけの人数になります。"}</p>
      {bands.map((b, i) => (
        <label key={`${b.from_min}-${b.to_min}`} style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 44, fontSize: 16, fontWeight: 700 }}>
          <span className="num" style={{ minWidth: 130 }}>{label(b)}</span>
          <input type="number" min={0} max={99} value={vals[i] ?? ""} disabled={busy} onChange={(e) => setVals((v) => v.map((x, j) => (j === i ? e.target.value : x)))} style={{ ...t.input, width: 72, fontSize: 16, minHeight: 44 }} data-day-need-input={b.from_min} />
          <span>人</span>
        </label>
      ))}
      {err && <div data-day-need-err="1" style={{ marginTop: 6 }}><Message kind="error">{err}</Message></div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
        <button type="button" disabled={busy || !changed} onClick={save} style={{ ...t.btnSecondary48, opacity: busy || !changed ? 0.45 : 1 }} data-day-need-save="1">{busy ? "保存中…" : "この日の人数を保存"}</button>
        {overridden && <button type="button" disabled={busy} onClick={() => void send([], "曜日の設定の人数に戻しました")} style={t.btnSecondary48} data-day-need-reset="1">曜日の設定に戻す</button>}
      </div>
    </div>
  );
}
