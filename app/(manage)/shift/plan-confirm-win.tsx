"use client";
// ★日の窓の便（相談役 12/22 夕の 5・Agoora の決め＝見本 v12 S2/参考_シフト確定_1222/NOX-shift-week-v12.html）: 確定の確かめの窓と、日ごとの［この日を確定］。
//   人からの表・時間帯別（日ごと・選んだ日・この週・期間ぜんぶ）と、日の窓の下から同じ物を呼ぶ。書き込みは plan-ops.ts の confirmShifts（shift_plan_confirm に枠の番号の並びを渡すだけ・mig なし）。
//   見送りにする希望は、確定する範囲の日だけに絞る（days）。知らせは 1 回の確定で 1 人 1 通。
import { useMemo, useState } from "react";
import Modal from "@/components/ui/modal";
import HelpQ from "@/components/nox/help/help-q";
import * as t from "@/lib/nox/ui/theme";
import { createClient } from "@/lib/supabase/client";
import { planDayLabelOf, planRejectWishIdsOf, planStoppedTextOf, planTimeOf, type PlanCell, type PlanShiftRow, type PlanWishRow } from "@/lib/nox/shift/plan";
import { planCountSubOf } from "@/lib/nox/shift/plan-v6";
import { PLAN_DAY_DONE, dayHeadTextOf, planConfirmIdsForDaysOf, planDayConfirmTextOf, planDayWishTextOf, planNotifyCountOf, planNotifyTextOf, type PlanDayConfirm } from "@/lib/nox/shift/plan-day";
import { confirmShifts } from "./plan-ops";

export type PlanCount = { have: number; need: number | null; closed: boolean };

/** 配置／必要の札（OK・多い +N＝緑／不足 あと N・未定＝赤） */
export function FitTag({ have, need }: { have: number; need: number | null }) {
  const { text, tone } = planCountSubOf(have, need);
  if (!text) return null;
  const col = tone === "ok" ? "var(--ok)" : "var(--bad)";
  return <span style={{ display: "inline-block", fontSize: 14, fontWeight: 800, color: col, border: `1.5px solid ${col}`, borderRadius: 4, padding: "0 4px", lineHeight: 1.35, whiteSpace: "nowrap", wordSpacing: "-.15em" }} data-plan-fit={tone}>{text}</span>;
}

/** ［この日を確定 N枠］／「✓ 確定済み」／「希望 N 件が未決定」。two＝狭い列（2 行） */
export function PlanDayConfirmBtn({ v, date, two, disabled, onConfirm, onWish }: { v: PlanDayConfirm; date: string; two: boolean; disabled: boolean; onConfirm: () => void; onWish: (() => void) | null }) {
  if (v.kind === "none") return null;
  if (v.kind === "done") return <span style={{ minHeight: 44, display: "inline-grid", placeItems: "center", fontSize: 14, fontWeight: 700, color: "var(--ok)", whiteSpace: "nowrap" }} data-plan-day-done={date}>{PLAN_DAY_DONE}</span>;
  const [a, b] = v.kind === "confirm" ? planDayConfirmTextOf(v.n) : planDayWishTextOf(v.n);
  const word = two
    ? <><span className="num" style={{ display: "block", whiteSpace: "nowrap" }}>{a}</span><span className="num" style={{ display: "block", whiteSpace: "nowrap" }}>{b}</span></>
    : <span className="num" style={{ whiteSpace: "nowrap" }}>{a}{b}</span>;
  const st: React.CSSProperties = { ...t.btnGhost, fontSize: 14, fontWeight: 700, minHeight: 44, width: two ? "calc(100% - 6px)" : undefined, padding: two ? "2px 0" : "4px 10px", lineHeight: 1.3, display: "inline-block", textAlign: "center" };
  if (v.kind === "wish") return onWish
    ? <button type="button" onClick={onWish} style={{ ...st, border: "1px solid var(--ink)", color: "var(--ink)", letterSpacing: two ? "-.03em" : undefined, wordSpacing: two ? "-.25em" : undefined /* 360 の列（74）で「希望 3 件が」が枠に入る */ }} aria-label={`${planDayLabelOf(date)} の希望 ${v.n} 件が未決定（希望の一覧を開く）`} data-plan-day-wish={date}>{word}</button>
    : <span style={{ minHeight: 44, display: "inline-grid", placeItems: "center", fontSize: 14, fontWeight: 700, color: "var(--ink)", lineHeight: 1.3 }} data-plan-day-wish={date}>{word}</span>;
  return <button type="button" disabled={disabled} onClick={onConfirm} style={st} aria-label={`${planDayLabelOf(date)} の下書き ${v.n}枠を確定`} data-plan-day-confirm={date} data-plan-day-n={v.n}>{word}</button>;
}

export type PlanConfirmScope = { key: "day" | "picked" | "week" | "all"; title: string; days: readonly string[]; /** 終わりの字の頭（「この週」「12/22（火）」） */ word: string };

export default function PlanConfirmWin({ scope, cells, shifts, wishes, countOf, nameOf, note = null, short = null, second = null, onClose, onDone }: {
  scope: PlanConfirmScope;
  cells: readonly PlanCell[]; shifts: readonly PlanShiftRow[]; wishes: readonly PlanWishRow[];
  countOf: (d: string) => PlanCount; nameOf: (id: string) => string;
  /** 期間ぜんぶの時の 1 行 */
  note?: string | null;
  /** 不足の日の 1 行（週と期間の時・前の窓に在った物） */
  short?: { word: string; days: readonly string[] } | null;
  /** 2 つ目のボタン（週の窓＝期間ぜんぶへ） */
  second?: { text: string; disabled: boolean; onClick: () => void } | null;
  onClose: () => void;
  onDone: (text: string, warn: boolean) => Promise<void> | void;
}) {
  const [offIds, setOffIds] = useState<Set<string>>(new Set()); // ★シフトの便 3（案 B）: チェックを外した下書き（初めは全部に付く＝空・範囲を替えたら呼び出し側の key で作り直す）
  const [busy, setBusy] = useState(false);
  const daySet = useMemo(() => new Set(scope.days), [scope.days]);
  const ids = useMemo(() => planConfirmIdsForDaysOf(cells, daySet), [cells, daySet]);
  const picked = ids.filter((id) => !offIds.has(id)); // チェックを外した分は下書きのまま残す（shift_plan_confirm の引数の形は前のまま・渡す id を絞るだけ）
  const byDay = useMemo(() => {
    const m = new Map<string, PlanCell[]>(); const s = new Set(ids);
    for (const c of cells) if (c.shiftId && s.has(c.shiftId)) { const l = m.get(c.date); if (l) l.push(c); else m.set(c.date, [c]); }
    return [...m.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, list]) => ({ date, list: list.sort((a, b) => (a.start ?? "").localeCompare(b.start ?? "") || nameOf(a.castId).localeCompare(nameOf(b.castId), "ja")) }));
  }, [cells, ids]); // eslint-disable-line react-hooks/exhaustive-deps
  const people = planNotifyCountOf(picked, shifts);
  async function run() {
    setBusy(true);
    const r = await confirmShifts(createClient(), picked, shifts, planRejectWishIdsOf(cells.filter((c) => daySet.has(c.date)), wishes));
    setBusy(false); onClose();
    await onDone(r.stop ? `${planStoppedTextOf(picked.length, r.done, "枠")}（${r.stop}）` : `${scope.word}の下書き ${r.done} 枠を確定しました（本人に通知）`, !!r.stop);
  }
  return (
    <Modal onClose={() => { if (!busy) onClose(); }} variant="dialog" maxWidth={470} opaque>
      <div style={{ padding: 18 }} data-plan-ask="1">
        <h3 style={{ fontSize: 18, fontWeight: 800, color: "var(--champ)", margin: "0 0 6px" }} data-plan-ask-scope={scope.key}>{scope.title}</h3>
        <p className="num" style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 10px" }} data-plan-ask-n={picked.length}>{picked.length === ids.length ? "以下の下書きだけを確定します。" : `${picked.length} 枠を確定（${ids.length} 枠のうち）`}</p>
        {short && <p style={{ fontSize: 16, fontWeight: 800, color: short.days.length ? "var(--bad)" : "var(--ok)", margin: "0 0 10px" }} data-plan-ask-short={short.days.length}>{short.word}不足日　{short.days.length} 日{scope.key === "week" && short.days.length > 0 ? `（${short.days.map(planDayLabelOf).join("・")}）` : ""}</p>}
        <div style={{ borderTop: "1px solid var(--line2)", marginBottom: 12, maxHeight: "46vh", overflowY: "auto" }}>
          {byDay.map((g) => { const k = countOf(g.date); const lack = !k.closed && k.need !== null && k.need > k.have ? k.need - k.have : 0; return (
            <div key={g.date} style={{ borderBottom: "1px solid var(--line2)", padding: "10px 0 4px" }} data-plan-ask-day={g.date}>
              <p style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, fontSize: 16, fontWeight: 800, color: "var(--ink)", margin: 0 }}><b className="num">{planDayLabelOf(g.date)}　{dayHeadTextOf(k.have, k.need)}</b><FitTag have={k.have} need={k.need} /></p>
              {lack > 0 && <p style={{ fontSize: 14, fontWeight: 700, color: "var(--bad)", margin: "4px 0 0" }} data-plan-ask-lack={lack}>確定後もあと {lack} 人必要です。</p>}
              {g.list.map((c) => { const id = c.shiftId as string; const on = !offIds.has(id); return (
                <label key={id} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, fontSize: 16, cursor: "pointer" }}>
                  <input type="checkbox" checked={on} disabled={busy} onChange={(e) => setOffIds((o) => { const n = new Set(o); if (e.target.checked) n.delete(id); else n.add(id); return n; })} style={{ width: 22, height: 22, flex: "0 0 auto" }} data-plan-ask-pick={id} />
                  <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere", fontWeight: 700 }}>{nameOf(c.castId)}</span>
                  <span className="num" style={{ whiteSpace: "nowrap", fontWeight: 600 }}>{planTimeOf(c.start, c.end)}</span>
                </label>
              ); })}
            </div>
          ); })}
        </div>
        {note && <p style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 6px" }}>{note}</p>}
        <p style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 10px", textAlign: "center" }} data-plan-ask-people={people}>{planNotifyTextOf(people)}<HelpQ spot="shift.mark_o" /></p>
        <div style={{ display: "grid", gap: 10 }}>
          <button type="button" disabled={busy || picked.length === 0} onClick={() => void run()} style={{ ...t.btnPrimary56, minHeight: 48, opacity: picked.length === 0 ? 0.45 : 1 }} data-plan-run="1">{busy ? "処理中…" : picked.length < ids.length ? `選んだ ${picked.length} 枠を確定` : `${scope.word}の ${picked.length} 枠を確定`}</button>
          {second && <button type="button" disabled={busy || second.disabled} onClick={second.onClick} style={{ ...t.btnSecondary48, width: "100%", whiteSpace: "normal", height: "auto" }} data-plan-run-all="1">{second.text}</button>}
          <button type="button" disabled={busy} onClick={onClose} style={{ ...t.btnSecondary48, width: "100%" }} data-plan-ask-close="1">戻る</button>
        </div>
      </div>
    </Modal>
  );
}
