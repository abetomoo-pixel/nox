"use client";
// ★日の窓の便（相談役 12/22 夕の 5・6・Agoora の決め＝見本 v13 S2/参考_シフト確定_1222/NOX-shift-cell-v13.html）: マスの窓。
//   人からの表・時間帯別のマスと、日の窓の［編集］から同じ窓を開く（どこを押しても同じ窓）。書き込みは plan-ops.ts の 1 本。
//   下書き＝時刻を保存／この 1 枠だけ確定／外す／やめる・確定＝時刻を保存／外す／やめる（確かめの窓は出さない・赤い字の 1 行）・外した＝下書きに戻す・希望だけと「休」＝下書きに入れる・相談＝出勤にする。
//   勤怠の記録か出勤の打刻がある確定は［外す］を出さず訳の 1 行。確かめている間は［外す］を押せない形。
import { useEffect, useState, type CSSProperties } from "react";
import Modal from "@/components/ui/modal";
import { Message } from "@/components/ui/toast";
import * as t from "@/lib/nox/ui/theme";
import { createClient } from "@/lib/supabase/client";
import { bizDateOf } from "@/lib/nox/biz-date";
import { notifyConfirmed } from "@/lib/nox/people/notify";
import { HM_FORMAT_ERR, normalizeHHMM } from "@/lib/nox/time/hhmm";
import { fixedRemoveBlockOf, planConfirmIdsOf, planDayLabelOf, planTimeOf, type PlanCell } from "@/lib/nox/shift/plan";
import { planSameWeekChangedOf } from "@/lib/nox/shift/plan-v6";
import { CELL_CUT_NOTE, CELL_FIXED_NOTE, CELL_FIXED_NOTE_NO_REMOVE, CELL_REST_NOTE, cellTagOf, nextDayNoteOf, spanErrOf } from "@/lib/nox/shift/plan-day";
import { CUT_MARK_LOST, PLAN_FALLBACK, cutDraft, cutFixed, planErrJa, putDraft, readOpenShift, saveSpan, setAskIn } from "./plan-ops";

export const CELL_TAG: Readonly<Record<"d" | "k" | "x" | "w", CSSProperties>> = {
  d: { color: "var(--primary)", border: "1px solid var(--primary)", background: "var(--primary-soft)" },
  k: { color: "var(--ok)", border: "1px solid var(--ok)", background: "var(--success-soft)" },
  x: { color: "var(--bad)", border: "1px solid var(--bad)", background: "var(--danger-soft)" },
  w: { color: "var(--ink)", border: "1px solid var(--ink)" },
};
export const TAG_BASE: CSSProperties = { display: "inline-block", fontSize: 14, fontWeight: 700, borderRadius: 6, padding: "2px 8px", whiteSpace: "nowrap" };
export const btnCut: CSSProperties = { ...t.btnSecondary48, border: "1px solid var(--bad)", color: "var(--bad)" };
const RED: CSSProperties = { fontSize: 14, fontWeight: 700, color: "var(--bad)", margin: "0 0 12px", lineHeight: 1.6 };
const TIME_IN: CSSProperties = { ...t.input, flex: 1, minWidth: 0, minHeight: 48, fontSize: 18, fontWeight: 700 };

type Out = { err: string } | { text: string | null; warn?: boolean };

export default function PlanCellWin({ cell, name, cutoff, wishAsked, addSpan, sameWeek = null, proposedAsDraft = false, needReason = false, onClose, onDone, onCut }: {
  cell: PlanCell; name: string; cutoff: string;
  /** 出勤の希望が出ている日（表の「希望」の印と同じ） */
  wishAsked: boolean;
  /** 空き（希望だけ・休）の時の初めの時刻（［＋］と同じ順） */
  addSpan: { start: string; end: string };
  /** 「この週のほかの日の下書きも、同じ時刻にする」の相手（表だけ・日の窓は渡さない） */
  sameWeek?: PlanCell[] | null;
  /** 日の窓＝古い「確認待ち」の行を「下書き」と出す */
  proposedAsDraft?: boolean;
  /** 出勤不可の登録がある日＝入れる時に理由が要る（DB が断るため） */
  needReason?: boolean;
  onClose: () => void;
  /** 書き込みの後（text＝出す字・warn＝できなかった） */
  onDone: (text: string | null, warn: boolean) => Promise<void> | void;
  /** 下書きを外した後（5 秒の戻す帯を出す） */
  onCut?: () => void;
}) {
  const put = cell.state === "empty";
  const st0 = put ? addSpan.start : cell.start ?? PLAN_FALLBACK[0], en0 = put ? addSpan.end : cell.end ?? PLAN_FALLBACK[1];
  const [start, setStart] = useState(st0);
  const [end, setEnd] = useState(en0);
  const [same, setSame] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // 確定の枠＝その日の勤怠の記録と出勤の打刻を開いた時に読む（読むだけ）
  const [fix, setFix] = useState<{ block: string | null; loading: boolean }>({ block: null, loading: cell.state === "fixed" });
  useEffect(() => {
    if (cell.state !== "fixed") return;
    let alive = true;
    void (async () => {
      const supabase = createClient();
      const d0 = new Date(`${cell.date}T00:00:00+09:00`).getTime();
      const [att, pu] = await Promise.all([
        supabase.from("attendance").select("id").eq("cast_id", cell.castId).eq("date", cell.date).limit(1),
        supabase.from("punches").select("punched_at").eq("cast_id", cell.castId).eq("type", "in").gte("punched_at", new Date(d0 - 86400000).toISOString()).lt("punched_at", new Date(d0 + 2 * 86400000).toISOString()),
      ]);
      const hasIn = ((pu.data ?? []) as { punched_at: string }[]).some((p) => bizDateOf(p.punched_at, cutoff) === cell.date);
      if (alive) setFix({ block: att.error || pu.error ? "勤怠と打刻を読めませんでした。閉じてからもう一度開いてください。" : fixedRemoveBlockOf((att.data ?? []).length > 0, hasIn), loading: false });
    })();
    return () => { alive = false; };
  }, [cell.state, cell.castId, cell.date, cutoff]);

  const day = planDayLabelOf(cell.date);
  const tag = cellTagOf(cell.state, proposedAsDraft);
  const off = cell.wish?.kind === "off";
  const wishTime = cell.wish?.kind === "work" ? planTimeOf(cell.wish.start, cell.wish.end) : "";
  const canConfirmOne = cell.state === "draft" && planConfirmIdsOf([cell]).length > 0;
  const reasonLack = needReason && reason.trim() === "";

  /** 時刻の欄を読む（だめなら字を出して null） */
  const span = (): { st: string; en: string } | null => {
    const st = normalizeHHMM(start, 23), en = normalizeHHMM(end);
    if (!st || !en) { setErr(HM_FORMAT_ERR); return null; }
    const e = spanErrOf(st, en, st === cell.start && en === cell.end);
    if (e) { setErr(e); return null; }
    return { st, en };
  };
  const run = async (f: () => Promise<Out>): Promise<boolean> => {
    setBusy(true); setErr(null);
    const r = await f();
    setBusy(false);
    if ("err" in r) { setErr(r.err); return false; }
    onClose();
    await onDone(r.text, !!r.warn);
    return true;
  };
  const save = (toIn: boolean) => {
    const s = span(); if (!s) return;
    void run(async () => {
      const sb = createClient();
      const e = await saveSpan(sb, cell, s.st, s.en);
      if (e) return { err: `保存できませんでした：${e}` };
      let other = 0; // ★u: この週のほかの日の下書きも同じ時刻に（下書きは下書きのまま・1 枠ずつ）
      for (const o of same && sameWeek ? planSameWeekChangedOf(sameWeek, s.st, s.en) : []) {
        const e2 = await saveSpan(sb, o, s.st, s.en);
        if (e2) return { text: `この日の時刻は直しました。ほかの日は途中で止まりました：${e2}（この週のほかの下書きは ${other} 枠まで直しました）`, warn: true };
        other += 1;
      }
      const o = other > 0 ? `（この週のほかの下書き ${other} 枠も同じ時刻に）` : "";
      if (toIn) { const e3 = await setAskIn(sb, cell, s.st, s.en); if (e3) return { text: `時刻は直しましたが、出勤にできませんでした：${e3}${o}`, warn: true }; }
      return { text: toIn ? `出勤にしました（確定に入ります）${o}` : `時刻を直しました${o}` };
    });
  };
  const confirmOne = () => {
    const s = span(); if (!s || !cell.shiftId) return;
    const id = cell.shiftId;
    void run(async () => {
      const sb = createClient();
      const now = await readOpenShift(sb, id); // ★上の段の便 C: 書く前に今の状態を読み直す（ほかの人が先に確定した行を、下書きに戻さない）
      if ("err" in now) return { text: `確定できませんでした：${now.err}`, warn: true };
      const e = await saveSpan(sb, cell, s.st, s.en);
      if (e) return { err: `確定できませんでした：${e}` };
      const { error } = await sb.rpc("shift_plan_confirm", { p_shift_ids: [id] });
      if (error) return { text: `確定できませんでした：${planErrJa(error.message)}${s.st !== cell.start || s.en !== cell.end ? "（時刻は直しました）" : ""}`, warn: true };
      void notifyConfirmed(sb, [{ id, cast_id: cell.castId, date: cell.date, start_hm: s.st, end_hm: s.en }]);
      return { text: `${name} さんの ${day} を確定しました（本人に通知）` };
    });
  };
  const cut = async () => {
    if (cell.state === "fixed") {
      await run(async () => {
        const r = await cutFixed(createClient(), { shiftId: cell.shiftId as string, castId: cell.castId, date: cell.date, start: cell.start ?? "", end: cell.end ?? "", origin: cell.mark?.origin ?? (cell.wish?.kind === "work" ? "wish_based" : "pattern") });
        if (r.err) return { err: `外せませんでした：${r.err}` };
        return r.markLost ? { text: CUT_MARK_LOST, warn: true } : { text: `${name} さんの ${day} のシフトを外しました（本人に通知）` };
      });
      return;
    }
    const ok = await run(async () => { const e = await cutDraft(createClient(), cell); return e ? { err: `外せませんでした：${e}` } : { text: onCut ? null : `${name} さんの ${day} を外しました` }; });
    if (ok) onCut?.();
  };
  const putIn = () => {
    const s = put ? span() : { st: st0, en: en0 }; if (!s) return;
    void run(async () => {
      const e = await putDraft(createClient(), cell, s.st, s.en, needReason ? reason.trim() : null);
      return e ? { err: `保存できませんでした：${e}` } : { text: put ? `${name} さんの ${day} を下書きに入れました` : `${name} さんの ${day} を下書きに戻しました` };
    });
  };

  const blocked = cell.state === "fixed" && !fix.loading && !!fix.block;
  const cutShown = !put && cell.state !== "excluded" && !blocked;
  return (
    <Modal onClose={() => { if (!busy) onClose(); }} variant="dialog" maxWidth={400} opaque>
      <div style={{ padding: 18 }} data-plan-edit-win={cell.state}>
        <h3 style={{ fontSize: 18, fontWeight: 800, color: "var(--champ)", margin: 0, overflowWrap: "anywhere" }}>{name}　<span className="num" style={{ whiteSpace: "nowrap" }}>{day}</span></h3>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, margin: "6px 0 14px", fontSize: 16, fontWeight: 700, color: "var(--ink)" }} data-plan-edit-tags="1">
          {tag && <span style={{ ...TAG_BASE, ...CELL_TAG[tag.tone] }} data-plan-edit-tag={cell.state}>{tag.word}</span>}
          {(wishAsked || cell.wish?.kind === "work") && <span style={{ ...TAG_BASE, ...CELL_TAG.w }} data-plan-edit-wish="1">希望</span>}
          {off && <span style={{ ...TAG_BASE, ...CELL_TAG.w }} data-plan-edit-rest="1">休み希望</span>}
          {cell.state === "fixed" && <span className="num">{planTimeOf(cell.start, cell.end)}</span>}
          {cell.state === "excluded" && cell.start && <span className="num" style={{ fontSize: 18, textDecoration: "line-through" }}>{planTimeOf(cell.start, cell.end)}</span>}
          {wishTime && cell.state !== "fixed" && cell.state !== "excluded" && <span className="num">本人の希望 {wishTime}</span>}
        </div>
        {off && <p style={RED} data-plan-edit-restnote="1">{CELL_REST_NOTE}</p>}
        {cell.state === "excluded" ? <p style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", margin: "0 0 14px", lineHeight: 1.7 }} data-plan-edit-cutnote="1">{CELL_CUT_NOTE}</p> : (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input value={start} onChange={(e) => { setStart(e.target.value); setErr(null); }} aria-label="開始" inputMode="numeric" style={TIME_IN} data-plan-edit-start="1" />
              <span style={{ fontSize: 16 }}>〜</span>
              <input value={end} onChange={(e) => { setEnd(e.target.value); setErr(null); }} aria-label="終了" inputMode="numeric" style={TIME_IN} data-plan-edit-end="1" />
            </div>
            <p className="num" style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", margin: "8px 0 12px", minHeight: 21 }} data-plan-edit-note="1">{nextDayNoteOf(normalizeHHMM(end)) ?? "26:00 は翌日の午前 2 時です。"}</p>
          </>
        )}
        {blocked && <p style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 8px" }} data-plan-fixed-block="1">{fix.block}</p>}
        {cell.state === "fixed" && <p style={RED} data-plan-edit-fixednote="1">{blocked ? CELL_FIXED_NOTE_NO_REMOVE : CELL_FIXED_NOTE}</p>}
        {needReason && (put || cell.state === "excluded") && (
          <label style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--bad)", margin: "0 0 12px", lineHeight: 1.6 }}>出勤不可の登録がある日です。入れる理由（必須）
            <input value={reason} onChange={(e) => setReason(e.target.value)} style={{ ...t.input, width: "100%", minHeight: 44, fontSize: 16, marginTop: 4 }} data-plan-edit-reason="1" /></label>
        )}
        {sameWeek && cell.state !== "fixed" && cell.state !== "excluded" && !put && (() => {
          const st = normalizeHHMM(start, 23), en = normalizeHHMM(end);
          const n = st && en ? planSameWeekChangedOf(sameWeek, st, en).length : null;
          return (
            <label style={{ display: "flex", alignItems: "flex-start", gap: 10, minHeight: 44, margin: "0 0 14px", fontSize: 16, fontWeight: 700, color: "var(--ink)", cursor: sameWeek.length ? "pointer" : "default", opacity: sameWeek.length ? 1 : 0.5 }} data-plan-same-week={sameWeek.length}>
              <input type="checkbox" checked={same} disabled={busy || sameWeek.length === 0} onChange={(e) => setSame(e.target.checked)} style={{ width: 24, height: 24, marginTop: 2, flex: "0 0 auto" }} data-plan-same-week-check="1" />
              <span>この週のほかの日の下書きも、同じ時刻にする<span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--ink)" }} data-plan-same-week-n={n ?? ""}>{sameWeek.length === 0 ? "この週にほかの下書きはありません" : n === null ? `この週のほかの下書き ${sameWeek.length} 枠（時刻を正しく入れると、変わる数が出ます）` : `変わる下書き：${n} 枠（この週のほかの下書き ${sameWeek.length} 枠のうち）`}</span></span>
            </label>
          );
        })()}
        {err && <div style={{ margin: "0 0 12px" }} data-plan-edit-err="1"><Message kind="error">{err}</Message></div>}
        <div style={{ display: "grid", gap: 10 }}>
          {cell.state === "ask" && <button type="button" disabled={busy} onClick={() => save(true)} style={{ ...t.btnPrimary56, minHeight: 48 }} data-plan-edit-in="1">出勤にする</button>}
          {put || cell.state === "excluded"
            ? <button type="button" disabled={busy || reasonLack} onClick={putIn} style={{ ...t.btnPrimary56, minHeight: 48, opacity: reasonLack ? 0.45 : 1 }} data-plan-edit-put="1">{put ? "下書きに入れる" : "下書きに戻す"}</button>
            : <button type="button" disabled={busy} onClick={() => save(false)} style={cell.state === "ask" ? { ...t.btnSecondary48, width: "100%" } : { ...t.btnPrimary56, minHeight: 48 }} data-plan-edit-save="1">時刻を保存</button>}
          {canConfirmOne && <button type="button" disabled={busy || same} onClick={confirmOne} style={{ ...t.btnSecondary48, width: "100%", opacity: same ? 0.45 : 1 }} data-plan-edit-confirm-one="1">この 1 枠だけ確定</button>}
          <div style={{ display: "flex", gap: 10 }}>
            {cutShown && <button type="button" disabled={busy || (cell.state === "fixed" && fix.loading)} onClick={() => void cut()} style={{ ...btnCut, flex: 1, opacity: cell.state === "fixed" && fix.loading ? 0.45 : 1 }} data-plan-edit-cut="1">外す</button>}
            <button type="button" disabled={busy} onClick={onClose} style={{ ...t.btnSecondary48, flex: 1 }} data-plan-edit-close="1">やめる</button>
          </div>
          {cell.state === "fixed" && fix.loading && <p style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", margin: 0 }} data-plan-fixed-loading="1">勤怠と打刻を確かめています…</p>}
        </div>
      </div>
    </Modal>
  );
}
