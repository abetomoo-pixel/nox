"use client";
// ★0293（束 T・裁定579 の 2 つ目）: 「営業時間・定休日」の中の「シフトの時間」（出勤を組める時間・曜日ごと・空＝営業時間と同じ）。
//   読み＝store_business_hours を直に select（RLS＝owner は全店・manager は自店）。書き＝set_store_shift_hours（owner か自店 manager・両方 null で営業時間と同じに戻す）。
//   旗 mig0293On() が false の間は描かない（列の無い本番で select しない）。定休日・営業時間の行が無い曜日は欄を出さない（RPC も 'closed day'／'no hours' で断る）。
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import TimeInput from "@/components/ui/time-input";
import Toast from "@/components/ui/toast";
import { DowMark } from "@/components/ui/dow-chips";
import { errJa } from "@/lib/nox/errors";
import { DOW_LABELS, fmtHoursLabel, shiftHoursErrOf, shiftHoursRpcErrJa, SHIFT_HOURS_NOTE, type BusinessHourRow } from "@/lib/nox/business-hours";

type Row = BusinessHourRow & { shift_start_hm: string | null; shift_end_hm: string | null };
type F = { start: string; end: string };   // 終わりは 26:00 の形（時刻の部品が after より前を翌日として +24 時で返す）
const formOf = (r: Row): F => (r.shift_start_hm && r.shift_end_hm ? { start: r.shift_start_hm, end: r.shift_end_hm } : { start: "", end: "" });
/** 欄の値 → 送る形（両方空＝null・null＝営業時間と同じ） */
export const shiftHoursArgsOf = (f: F): { start: string | null; end: string | null } => ({ start: f.start || null, end: f.end || null });

export default function ShiftHoursCard({ storeId }: { storeId: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [forms, setForms] = useState<Record<number, F>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!storeId) return;
    const { data, error } = await createClient().from("store_business_hours").select("dow, is_closed, open_hm, close_hm, shift_start_hm, shift_end_hm").eq("store_id", storeId).order("dow");
    if (error) { setMsg(`読み込みに失敗: ${errJa(error.message)}`); return; }
    const rs = (data ?? []) as Row[];
    setRows(rs);
    setForms(Object.fromEntries(rs.map((r) => [r.dow, formOf(r)])));
  }, [storeId]);
  useEffect(() => { void load(); }, [load]);
  async function save(dow: number, f: F) {
    const a = shiftHoursArgsOf(f);
    const err = shiftHoursErrOf(a.start ?? "", a.end ?? "");
    if (err) { setMsg(`${DOW_LABELS[dow]}曜：${err}`); return; }
    setBusy(true); setMsg(null);
    const { error } = await createClient().rpc("set_store_shift_hours", { p_store_id: storeId, p_dow: dow, p_start_hm: a.start, p_end_hm: a.end });
    setBusy(false);
    if (error) { setMsg(`${DOW_LABELS[dow]}曜の保存に失敗: ${shiftHoursRpcErrJa(error.message) ?? errJa(error.message)}`); return; }
    setMsg(a.start ? `${DOW_LABELS[dow]}曜のシフトの時間を保存しました` : `${DOW_LABELS[dow]}曜のシフトの時間を営業時間と同じにしました`);
    await load();
  }
  const open = rows.filter((r) => !r.is_closed && r.open_hm && r.close_hm);
  return (
    <section className="nox-cardtop" style={t.card} data-shift-hours-card="0293">
      <h2 style={{ ...t.cardTitle, margin: 0 }}>シフトの時間（出勤を組める時間）</h2>
      <p style={{ ...t.sub, fontSize: 12, margin: "4px 0 10px", lineHeight: 1.7 }}>{SHIFT_HOURS_NOTE}</p>
      <Toast msg={msg} style={{ margin: "0 0 8px" }} />
      {open.length === 0 ? <p style={{ ...t.sub, fontSize: 12 }} data-shift-hours-empty="1">営業時間を保存した曜日に設定できます（定休日には設定しません）。</p> : (
        <div className="nox-tablewrap plain">{/* ★門 5（相談役 12/11 10:45・新しい外 (1)）: 390 で表が横にはみ出し「シフトの終わり」の列が見えなかった＝≤899 は 1 曜日 1 カード（.nox-table.cardrows・data-label＝給与一覧・日報と同じ型）・PC は今の表のまま */}
          <table className="nox-table cardrows opscenter">{/* ★465（12/11 16:20・下書き）: カードの中のボタンの組を中央に */}
            <thead><tr><th>曜日</th><th>営業時間</th><th>シフトの始まり</th><th>シフトの終わり</th><th>操作</th></tr></thead>
            <tbody>
              {open.map((r) => {
                const f = forms[r.dow] ?? { start: "", end: "" };
                const set = (p: Partial<F>) => setForms((x) => ({ ...x, [r.dow]: { ...f, ...p } }));
                const same = !r.shift_start_hm;
                const blank = !f.start && !f.end; // ★束 F2（相談役 12/10 17:50 の決め 2・(ア)）: 欄が空＝営業時間と同じ。時刻の部品は空の時に営業開始の時刻を薄く出す（time-input.tsx:113）ため、この欄だけ部品を出さず「営業時間と同じ」と見せる（部品は触らない）
                const sameBtn = (edge: "start" | "end") => ( // 押すと営業時間の時刻を入れる＝そこから変える（保存するまで DB は変わらない）
                  <span className="nox-time" style={{ minWidth: 120 }} data-shift-hours-blank={r.dow}>
                    <button type="button" className="nox-time-btn num" data-empty="1" onClick={() => set({ start: r.open_hm ?? "", end: r.close_hm ?? "" })}
                      aria-label={`${DOW_LABELS[r.dow]}曜 シフトの${edge === "start" ? "始まり" : "終わり"}（営業時間と同じ・押すと営業時間の時刻を入れて変えられます）`}>
                      <span>営業時間と同じ</span>
                    </button>
                  </span>
                );
                return (
                  <tr key={r.dow} data-shift-hours-dow={r.dow}>
                    <td style={{ fontWeight: 800 }}><DowMark label={DOW_LABELS[r.dow]} closed={false} /></td>
                    <td className="num" data-label="営業時間" style={{ whiteSpace: "nowrap" }}>{fmtHoursLabel(r)}</td>
                    <td className="wide" data-label="シフトの始まり">{blank ? sameBtn("start") : <TimeInput value={f.start} onChange={(v) => set({ start: v })} maxHour={23} width={120} ariaLabel={`${DOW_LABELS[r.dow]}曜 シフトの始まり`} />}</td>
                    <td className="wide" data-label="シフトの終わり">{blank ? sameBtn("end") : <TimeInput value={f.end} onChange={(v) => set({ end: v })} maxHour={47} after={f.start || r.open_hm} width={120} closeAt={r.close_hm} ariaLabel={`${DOW_LABELS[r.dow]}曜 シフトの終わり`} />}</td>
                    <td className="ops"><span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                      <button style={{ ...t.btnGold, ...t.btnSm, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={() => void save(r.dow, f)} data-shift-hours-save={r.dow}>保存</button>
                      <button style={{ ...t.btnGhost, ...t.btnSm }} disabled={busy || same} onClick={() => void save(r.dow, { start: "", end: "" })} data-shift-hours-reset={r.dow}>営業時間と同じにする</button>
                    </span>{same && <span className="nox-stpill" style={{ marginLeft: 6 }}>営業時間と同じ</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
