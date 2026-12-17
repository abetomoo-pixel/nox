"use client";
// ★シフトの組み方の便（Agoora 12/17・相談役 12/17 13:31 の 3）: ○×の反映の段（シフト作成 ② の中・/shift?tab=make&step=mark&from=&to=・shift-board が描く）。紙に付けた○×を画面で写して、［○を確定］［×を外す］でまとめて押す。
//   ［○を確定］が主のボタン（中央・目立つ）・［×を外す］は 2 番目。確かめの窓の字は短く濃く大きく（「○ N 件を確定」「× M 件を外す」）・細目は［？］へ。
//   ○：下・本＝shift_confirm_bulk（62 件ずつ）・希＝shift_wish_decide（採用）→shift_confirm_bulk（1 件）。×：下・本＝shift_remove（採用から来た行は続けて見送り）・希＝shift_wish_decide（見送り）。
//   外す知らせは今のシフト配置の取消と同じ（確定の行だけに送る＝×の行は下・本だけなので送らない）。途中で止まった時は「N 件のうち M 件まで済みました。表を読み直しました」（紙の案のまま）。新しい RPC は無い・mig なし。
import { useEffect, useMemo, useState } from "react";
import Modal from "@/components/ui/modal";
import DatePicker from "@/components/ui/date-picker";
import HelpQ from "@/components/nox/help/help-q";
import * as t from "@/lib/nox/ui/theme";
import { createClient } from "@/lib/supabase/client";
import { bizDateOf, addDays } from "@/lib/nox/biz-date";
import { chunkOf } from "@/lib/nox/shift/gap";
import { notifyConfirmed } from "@/lib/nox/people/notify";
import { MARK_KIND_NOTE, markCastsOf, markConfirmTitleOf, markCountTextOf, markItemsOf, markPlanOf, markPrintHrefOf, markRangeFromSearch, markStoppedTextOf, nextMarkOf, weeksOf, type Mark } from "@/lib/nox/shift/mark";
import { useMarkData } from "./mark-data";
import MarkGrid from "./mark-grid";

export default function MarkBoard({ storeId, cutoff, casts, canEdit, month, onBack, onDone }: { storeId: string; cutoff: string; casts: { id: string; name: string }[]; canEdit: boolean; month: string; onBack: () => void; onDone: () => void }) {
  const bizToday = bizDateOf(new Date().toISOString(), cutoff);
  const [range, setRange] = useState(() => markRangeFromSearch(new URLSearchParams(typeof window === "undefined" ? "" : window.location.search), month, bizToday));
  useEffect(() => { // 期間を URL に写す（他のクエリは保持＝shift-board と同じ history.replaceState）
    const q = new URLSearchParams(window.location.search); q.set("from", range.from); q.set("to", range.to);
    window.history.replaceState(null, "", `${window.location.pathname}?${q.toString()}`);
  }, [range.from, range.to]);
  const { data, err, reload } = useMarkData(storeId, range.from, range.to);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [ask, setAsk] = useState<"o" | "x" | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const items = useMemo(() => (data ? markItemsOf(data.shifts, data.wishes, range.from, range.to, { withFixed: true, withWishes: true }) : []), [data, range.from, range.to]);
  const rows = useMemo(() => markCastsOf(casts, items), [casts, items]);
  const weeks = useMemo(() => weeksOf(range.from, range.to), [range.from, range.to]);
  const plan = useMemo(() => markPlanOf(items, marks), [items, marks]);
  const go = (from: string, to: string) => { setMarks({}); setMsg(null); setRange({ from, to }); };

  async function runO() {
    const supabase = createClient();
    const total = plan.o.total;
    let done = 0;
    const fixedRows: { id: string; cast_id: string; date: string; start_hm: string; end_hm: string }[] = [];
    let stop: string | null = null;
    for (const chunk of chunkOf(plan.confirmShiftIds, 62)) {
      const { error } = await supabase.rpc("shift_confirm_bulk", { p_shift_ids: chunk });
      if (error) { stop = error.message; break; }
      done += chunk.length;
      for (const id of chunk) { const s = data?.shifts.find((x) => x.id === id); if (s && s.status !== "confirmed") fixedRows.push(s); }
    }
    if (!stop) for (const w of plan.acceptWishes) {
      const { data: sid, error } = await supabase.rpc("shift_wish_decide", { p_wish_id: w.id, p_accept: true });
      if (error || typeof sid !== "string") { stop = error?.message ?? "no shift"; break; }
      const { error: e2 } = await supabase.rpc("shift_confirm_bulk", { p_shift_ids: [sid] });
      if (e2) { stop = e2.message; break; }
      done += 1;
      fixedRows.push({ id: sid, cast_id: w.castId, date: w.date, start_hm: w.startHm, end_hm: w.endHm });
    }
    if (fixedRows.length) await notifyConfirmed(supabase, fixedRows);
    return { total, done, stop };
  }
  async function runX() {
    const supabase = createClient();
    const total = plan.x.total;
    let done = 0;
    let stop: string | null = null;
    for (const s of plan.removeShifts) {
      const { error } = await supabase.rpc("shift_remove", { p_id: s.id });
      if (error) { stop = error.message; break; }
      if (s.wishId) { const { error: e2 } = await supabase.rpc("shift_wish_decide", { p_wish_id: s.wishId, p_accept: false }); if (e2) { stop = e2.message; break; } }
      done += 1;
    }
    if (!stop) for (const id of plan.rejectWishIds) {
      const { error } = await supabase.rpc("shift_wish_decide", { p_wish_id: id, p_accept: false });
      if (error) { stop = error.message; break; }
      done += 1;
    }
    return { total, done, stop };
  }
  async function run(which: "o" | "x") {
    setBusy(true); setMsg(null);
    const r = which === "o" ? await runO() : await runX();
    await reload();
    onDone();
    if (!r.stop) setMarks((m) => { const n = { ...m }; for (const k of Object.keys(n)) if (n[k] === which) delete n[k]; return n; }); // 途中で止まった時は印を残す（済んだ物は読み直しで押せないマスか消えた行になる＝重ねて押されない）
    setBusy(false); setAsk(null);
    setMsg(r.stop ? markStoppedTextOf(r.total, r.done) : which === "o" ? `○ ${r.done} 件を確定しました` : `× ${r.done} 件を外しました`);
  }

  return (
    <div style={{ paddingBottom: 150 }} data-mark-board="1">
      <h2 style={{ fontSize: 17, margin: "0 0 4px" }}>○×を反映</h2>
      <p style={{ fontSize: 13, color: "var(--sub)", margin: "0 0 10px" }}>紙に付けた○×を、表のマスを押して写します。押すたびに ○ → × → 印なし の順に変わります。</p>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <span style={{ fontSize: 13, color: "var(--sub)" }}>期間</span>
        <DatePicker value={range.from} onChange={(v) => v && go(v, v > range.to ? v : range.to)} ariaLabel="期間の初め" width={150} />
        <span>〜</span>
        <DatePicker value={range.to} onChange={(v) => v && go(v < range.from ? v : range.from, v)} min={range.from} max={addDays(range.from, 62)} ariaLabel="期間の終わり" width={150} />
        <a href={markPrintHrefOf(range.from, range.to, true, true)} className="nox-link" style={{ fontSize: 13 }}>この期間の紙を印刷</a>
        <button type="button" className="nox-link" onClick={onBack} style={{ fontSize: 13, background: "none", border: 0, padding: 0, cursor: "pointer" }} data-mark-back="1">シフト配置へ戻る</button>
        <span style={{ marginLeft: "auto" }}><HelpQ spot="shift.mark" /></span>
      </div>
      <p style={{ fontSize: 12, color: "var(--sub)", margin: "0 0 10px" }}>{MARK_KIND_NOTE}。確と休み希望は押せません。</p>
      {err && <p style={{ color: "var(--danger)" }}>読めませんでした（{err}）</p>}
      {msg && <p role="status" style={{ fontSize: 14, fontWeight: 700, margin: "0 0 10px" }} data-mark-msg="1">{msg}</p>}
      {data && rows.length === 0 && <p style={{ color: "var(--sub)" }}>この期間に下書き・確認待ち・確定・希望がありません。</p>}
      {data && rows.length > 0 && (
        <MarkGrid mode="mark" weeks={weeks} casts={rows} items={items} marks={marks} onToggle={canEdit ? (k) => setMarks((m) => ({ ...m, [k]: nextMarkOf(m[k] ?? "") })) : undefined}
          needs={data.needs} closedDows={data.closedDows} specials={data.specials} />
      )}
      {canEdit && (
        <div style={{ position: "fixed", left: 0, right: 0, bottom: "var(--nox-bnav-h, 0px)", zIndex: 30, background: "var(--card, #11110f)", borderTop: "1px solid var(--line)", padding: "10px 12px" }} data-mark-bar="1">
          <p className="num" style={{ fontSize: 12, color: "var(--sub)", margin: "0 0 8px", textAlign: "center" }} data-mark-count="1">{markCountTextOf(plan)}</p>
          <div className="nox-actions" style={{ maxWidth: 560, margin: "0 auto" }}>
            <button type="button" disabled={busy || plan.o.total === 0} onClick={() => setAsk("o")} style={{ ...t.btnPrimary56, flex: "2 1 220px", width: "auto", opacity: plan.o.total === 0 ? 0.45 : 1 }} data-mark-go="o">○を確定</button>
            <button type="button" disabled={busy || plan.x.total === 0} onClick={() => setAsk("x")} style={{ ...t.btnSecondary48, flex: "1 1 140px", opacity: plan.x.total === 0 ? 0.45 : 1 }} data-mark-go="x">×を外す</button>
          </div>
        </div>
      )}
      {ask && (
        <Modal onClose={() => !busy && setAsk(null)} variant="dialog" maxWidth={400} opaque>
          <div style={{ padding: 18, textAlign: "center" }} data-mark-ask={ask}>
            <p style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)", margin: "4px 0 16px" }}>{markConfirmTitleOf(plan, ask)}</p>
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}><HelpQ spot={ask === "o" ? "shift.mark_o" : "shift.mark_x"} /></div>
            <div className="nox-actions">
              <button type="button" disabled={busy} onClick={() => void run(ask)} style={{ ...t.btnPrimary56, width: "100%" }} data-mark-run={ask}>{busy ? "処理中…" : ask === "o" ? "確定する" : "外す"}</button>
              <button type="button" disabled={busy} onClick={() => setAsk(null)} style={t.btnSecondary48}>やめる</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
