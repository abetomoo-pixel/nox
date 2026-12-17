"use client";
// ★まとめて入れて外す（相談役 12/17 18:11 の 3・紙 A と足し 1〜5・見本＝S2/見本_まとめて入れて外す_1217/）: 「シフト配置」の帯の中身。
//   ○×を反映の段（mark-board）の置き換え。1 週 1 画面（［前の週］［次の週］・開いた時は今日を含む週）。
//   1280＝表（人×7 日・マスは上下 2 段）／390＝日を選ぶチップと、1 人 1 枚のカード。
//   押した時点で保存する：
//     外す＝印 excluded を書いて（shift_plan_marks_set）から下書きを消す（shift_remove）。
//     戻す＝外した時の時刻で下書きを入れ直して（shift_set planned）から印を消す。
//     ［＋］＝shift_set planned（時刻は 希望 → 基本の働き方 → ランク → 営業時間）。
//   入口の 2 つ：人の一覧（全員にチェック）→［下書きに入れる］＝人ごとに shift_bulk_set_daily ＋ 相談の日は印 ask。対象はこの週。
//   確定＝shift_plan_confirm（62 件ずつ）→ 外した日の出勤の希望を見送り（shift_wish_decide false）→ 本人に知らせ（notifyConfirmed＝1 人 1 通）。
//   相談 → 出勤は［直す］の窓の［出勤にする］（印 ask → ask_in＝確定に入る）。本人の確認待ちは確定に入れない（本人の答えを待つ）。
//   字は見やすさの便の下限（添え書き 14・ふつう 16・大事な字 18 太）で書いた。
import { useEffect, useMemo, useRef, useState } from "react";
import Modal from "@/components/ui/modal";
import HelpQ from "@/components/nox/help/help-q";
import { Message } from "@/components/ui/toast";
import * as t from "@/lib/nox/ui/theme";
import { createClient } from "@/lib/supabase/client";
import { bizDateOf } from "@/lib/nox/biz-date";
import { chunkOf } from "@/lib/nox/shift/gap";
import { notifyConfirmed } from "@/lib/nox/people/notify";
import { rpcErrJa as rpcErrJaCommon } from "@/lib/nox/ui/rpc-err";
import { HM_FORMAT_ERR, normalizeHHMM } from "@/lib/nox/time/hhmm";
import { markPrintHrefOf } from "@/lib/nox/shift/mark";
import { closedEffOf } from "@/lib/nox/shift/special-day";
import {
  PLACE_WORD, PLAN_CONFIRM_NOTE, PLAN_ENTRY_WORD, hm5, placeEditableOf, placePressableOf, planAddSpanOf, planCellOf, planConfirmButtonOf, planConfirmIdsOf,
  planDayCountOf, planDayLabelOf, planDraftCountTextOf, planEntryCastIdsOf, planEntryItemsOf, planHaveTextOf, planRejectWishIdsOf, planShortOf, 
  planStoppedTextOf, planTimeOf, planWeekLabelOf, planWeekOf, planWeekShiftOf, wishTextOf,
  type PlaceState, type PlanCell, type PlanEntry, type PlanEntryCtx, type PlanOrigin,
} from "@/lib/nox/shift/plan";
import { planHoursOf, usePlanData } from "./plan-data";

const FALLBACK: readonly [string, string] = ["20:00", "26:00"];
/** 状態ごとの色（足し3 の 3 節・足し5 の 2-1＝相談は橙・下書きの青は主のボタンより明るく） */
const STATE_BOX: Readonly<Record<PlaceState, { bd: string; bg: string; fg: string; dash?: boolean }>> = {
  draft: { bd: "#4f8fe8", bg: "rgba(79,143,232,.16)", fg: "var(--ink)" },
  fixed: { bd: "#4dc37d", bg: "rgba(77,195,125,.16)", fg: "var(--ink)" },
  excluded: { bd: "#8a867c", bg: "rgba(138,134,124,.14)", fg: "var(--sub)" },
  ask: { bd: "#f0883e", bg: "rgba(240,136,62,.16)", fg: "var(--ink)" },
  proposed: { bd: "#a77bf0", bg: "rgba(167,123,240,.16)", fg: "var(--ink)" },
  empty: { bd: "var(--line2)", bg: "transparent", fg: "var(--sub)", dash: true },
};

function errJa(msg: string | undefined): string {
  const m = msg ?? "";
  if (m.includes("closed day")) return "定休日です";
  if (m.includes("unavailable")) return "出勤不可の登録がある日です（シフト作成の日の窓から、理由を書いて入れてください）";
  if (m.includes("confirmed day")) return "確定した日は外せません";
  if (m.includes("marked rows")) return "相談のままの行があります。相談の行は［直す］から［出勤にする］か、外してください";
  if (m.includes("cast pay")) return "給与を締めた期間の日です";
  if (m.includes("duplicate")) return "その日はもう入っています";
  return rpcErrJaCommon(m);
}

type Cast = { id: string; name: string };

export default function PlanBoard({ storeId, cutoff, casts, canEdit, onDone }: { storeId: string; cutoff: string; casts: Cast[]; canEdit: boolean; onDone: () => void }) {
  const bizToday = bizDateOf(new Date().toISOString(), cutoff);
  const [mon, setMon] = useState(() => planWeekOf(bizToday)[0]);
  const days = useMemo(() => planWeekOf(mon), [mon]);
  const [selDay, setSelDay] = useState(() => (days.includes(bizToday) ? bizToday : days[0]));
  const castIds = useMemo(() => casts.map((c) => c.id), [casts]);
  const { data, err, reload } = usePlanData(storeId, castIds, days[0], days[6]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "warn"; text: string } | null>(null);
  const [entry, setEntry] = useState<PlanEntry | null>(null);
  const [entryOff, setEntryOff] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState<PlanCell | null>(null);
  const [eStart, setEStart] = useState("");
  const [eEnd, setEEnd] = useState("");
  const [ask, setAsk] = useState(false);
  const tableRef = useRef<HTMLDivElement | null>(null);
  const entryRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  const goWeek = (n: number) => { const m2 = planWeekShiftOf(mon, n); setMon(m2); setSelDay(planWeekOf(m2)[n > 0 ? 0 : 6]); setMsg(null); };
  useEffect(() => { if (!days.includes(selDay)) setSelDay(days[0]); }, [days, selDay]);

  const cells = useMemo(() => (data ? casts.flatMap((c) => days.map((d) => planCellOf(c.id, d, data.shifts, data.wishes, data.marks))) : []), [data, casts, days]);
  const cellOf = (castId: string, d: string) => cells.find((c) => c.castId === castId && c.date === d);
  const closedOf = (d: string) => (data ? closedEffOf(d, data.closedDows, data.specials) : false);
  const countOf = (d: string) => (data ? planDayCountOf(cells, d, data.needs, data.closedDows, data.specials) : { have: 0, need: null, closed: false });
  const confirmIds = useMemo(() => planConfirmIdsOf(cells), [cells]);
  const ctx: PlanEntryCtx | null = useMemo(() => (data ? {
    days, shifts: data.shifts, wishes: data.wishes, marks: data.marks, availByCast: data.availByCast, availTimeByCast: data.availTimeByCast, rankTimeByCast: data.rankTimeByCast,
    unavailByCast: data.unavailByCast, closedDows: data.closedDows, specials: data.specials, hoursOf: (d: string) => planHoursOf(d, data.bhRows, data.specials), fallback: FALLBACK,
  } : null), [data, days]);
  const entryTargets = useMemo(() => (ctx && entry ? planEntryCastIdsOf(entry, castIds, ctx).map((id) => ({ id, name: casts.find((c) => c.id === id)?.name ?? "?", n: planEntryItemsOf(entry, id, ctx).length })) : []), [ctx, entry, castIds, casts]);

  const after = async (text: string | null, warn = false) => { await reload(); onDone(); if (text) setMsg({ kind: warn ? "warn" : "success", text }); };

  /** マスを押す：外す／戻す／［＋］ */
  async function press(c: PlanCell) {
    if (!canEdit || busy || !ctx || closedOf(c.date) || !placePressableOf(c.state)) return;
    const supabase = createClient();
    setBusy(true); setMsg(null);
    let e: string | null = null;
    if (c.state === "empty") {
      const sp = planAddSpanOf(c.castId, c.date, ctx);
      const { error } = await supabase.rpc("shift_set", { p_id: null, p_cast_id: c.castId, p_date: c.date, p_start_hm: sp.start, p_end_hm: sp.end, p_status: "planned" });
      if (error) e = errJa(error.message);
    } else if (c.state === "excluded") {
      const { error } = await supabase.rpc("shift_set", { p_id: null, p_cast_id: c.castId, p_date: c.date, p_start_hm: c.start ?? FALLBACK[0], p_end_hm: c.end ?? FALLBACK[1], p_status: "planned" });
      if (error) e = errJa(error.message);
      else { const { error: e2 } = await supabase.rpc("shift_plan_marks_set", { p_cast_id: c.castId, p_items: [{ date: c.date, mark: null }] }); if (e2) e = errJa(e2.message); }
    } else if (c.shiftId) {
      const origin: PlanOrigin = c.mark?.origin ?? (c.wish?.kind === "work" ? "wish_based" : "pattern");
      const { error } = await supabase.rpc("shift_plan_marks_set", { p_cast_id: c.castId, p_items: [{ date: c.date, mark: "excluded", origin, start_hm: c.start, end_hm: c.end }] });
      if (error) e = errJa(error.message);
      else {
        const { error: e2 } = await supabase.rpc("shift_remove", { p_id: c.shiftId });
        if (e2) { // 下書きが消せなかった＝印を元に戻す（相談の印はそのまま残す）
          e = errJa(e2.message);
          await supabase.rpc("shift_plan_marks_set", { p_cast_id: c.castId, p_items: [c.mark ? { date: c.date, mark: c.mark.mark, origin: c.mark.origin, start_hm: c.mark.start_hm ? hm5(c.mark.start_hm) : null, end_hm: c.mark.end_hm ? hm5(c.mark.end_hm) : null } : { date: c.date, mark: null }] });
        }
      }
    }
    setBusy(false);
    await after(e ? `保存できませんでした：${e}` : null, !!e);
  }

  /** ［直す］の窓の保存（時刻）と［出勤にする］（相談 → 出勤） */
  async function saveEdit(toIn: boolean) {
    if (!edit?.shiftId) return;
    const st = normalizeHHMM(eStart, 23), en = normalizeHHMM(eEnd);
    if (!st || !en) { setMsg({ kind: "warn", text: HM_FORMAT_ERR }); return; }
    const supabase = createClient();
    setBusy(true); setMsg(null);
    const status = edit.state === "proposed" ? "proposed" : "planned";
    let e: string | null = null;
    if (st !== edit.start || en !== edit.end) {
      const { error } = await supabase.rpc("shift_set", { p_id: edit.shiftId, p_cast_id: edit.castId, p_date: edit.date, p_start_hm: st, p_end_hm: en, p_status: status });
      if (error) e = errJa(error.message);
    }
    if (!e && toIn && edit.mark) {
      const { error } = await supabase.rpc("shift_plan_marks_set", { p_cast_id: edit.castId, p_items: [{ date: edit.date, mark: "ask_in", origin: edit.mark.origin, start_hm: st, end_hm: en }] });
      if (error) e = errJa(error.message);
    }
    setBusy(false);
    if (!e) setEdit(null);
    await after(e ? `保存できませんでした：${e}` : toIn ? "出勤にしました（確定に入ります）" : "時刻を直しました", !!e);
  }

  /** 入口の 2 つ：チェックの付いた人に、この週の下書きを入れる */
  async function runEntry() {
    if (!entry || !ctx) return;
    const supabase = createClient();
    const who = entryTargets.filter((x) => !entryOff.has(x.id));
    setBusy(true); setMsg(null);
    let done = 0, ins = 0, stop: string | null = null;
    for (const p of who) {
      const items = planEntryItemsOf(entry, p.id, ctx);
      if (items.length) {
        const { data: r, error } = await supabase.rpc("shift_bulk_set_daily", { p_cast_id: p.id, p_items: items.map((x) => ({ date: x.date, start_hm: x.start_hm, end_hm: x.end_hm })) });
        if (error) { stop = errJa(error.message); break; }
        ins += Number((r as { inserted?: number } | null)?.inserted ?? 0);
        const skipped = new Set((((r as { skipped?: { date: string }[] } | null)?.skipped) ?? []).map((s) => String(s.date).slice(0, 10)));
        const asks = items.filter((x) => x.ask && !skipped.has(x.date));
        if (asks.length) {
          const { error: e2 } = await supabase.rpc("shift_plan_marks_set", { p_cast_id: p.id, p_items: asks.map((x) => ({ date: x.date, mark: "ask", origin: x.origin, start_hm: x.start_hm, end_hm: x.end_hm })) });
          if (e2) { stop = errJa(e2.message); break; }
        }
      }
      done += 1;
    }
    setBusy(false); setEntry(null);
    await after(stop ? `${planStoppedTextOf(who.length, done, "人")}（${stop}）` : `${who.length} 人に、下書きを ${ins} 件入れました`, !!stop);
  }

  /** 確定 */
  async function runConfirm() {
    if (!data) return;
    const supabase = createClient();
    const ids = confirmIds;
    setBusy(true); setMsg(null);
    let done = 0, stop: string | null = null;
    for (const chunk of chunkOf(ids, 62)) {
      const { error } = await supabase.rpc("shift_plan_confirm", { p_shift_ids: chunk });
      if (error) { stop = errJa(error.message); break; }
      done += chunk.length;
    }
    if (done > 0) {
      const doneSet = new Set(ids.slice(0, done));
      void notifyConfirmed(supabase, data.shifts.filter((s) => doneSet.has(s.id)).map((s) => ({ id: s.id, cast_id: s.cast_id, date: s.date, start_hm: hm5(s.start_hm), end_hm: hm5(s.end_hm) })));
    }
    if (!stop) for (const wid of planRejectWishIdsOf(cells, data.wishes)) await supabase.rpc("shift_wish_decide", { p_wish_id: wid, p_accept: false }); // 外した日の出勤の希望を見送りに（失敗しても確定は済んでいる）
    setBusy(false); setAsk(false);
    await after(stop ? `${planStoppedTextOf(ids.length, done, "件")}（${stop}）` : `出勤 ${done} 件を確定しました（本人に通知）`, !!stop);
  }

  const castName = (id: string) => casts.find((c) => c.id === id)?.name ?? "?";

  /** 店の配置のボタン（表とカードで同じ） */
  const placeBtn = (c: PlanCell, closed: boolean, big: boolean) => {
    const b = STATE_BOX[c.state];
    const pressable = canEdit && !closed && placePressableOf(c.state);
    const word = PLACE_WORD[c.state];
    const time = c.state === "empty" ? "" : planTimeOf(c.start, c.end);
    return (
      <button type="button" disabled={!pressable || busy} onClick={() => void press(c)} data-plan-cell={c.state}
        aria-label={`${castName(c.castId)} ${planDayLabelOf(c.date)} ${c.state === "empty" ? "下書きを入れる" : `${word}${time ? ` ${time}` : ""}`}`}
        style={{ width: "100%", minHeight: big ? 56 : 76, border: `${b.dash ? "1px dashed" : "2px solid"} ${b.bd}`, background: b.bg, color: b.fg, borderRadius: 8, padding: "4px 6px", cursor: pressable ? "pointer" : "default", textAlign: "center", lineHeight: 1.3 }}>
        <span style={{ display: "block", fontSize: c.state === "empty" ? 22 : 16, fontWeight: 800, color: c.state === "empty" ? undefined : "#fff", whiteSpace: "nowrap" }}>{word}</span>
        {time && <span className="num" style={{ display: "block", fontSize: 16, fontWeight: 800, color: "#fff" }}>{time}</span>}
      </button>
    );
  };
  /** 390 のカード（足し3 の 4 節）：今の状態と時刻の 1 行＋［○ 出勤］［× シフトなし］（どちらも 48px・確定は［× シフトなし］を出さない） */
  const cardBtns = (c: PlanCell) => {
    const b = STATE_BOX[c.state];
    const isIn = c.state === "draft" || c.state === "ask" || c.state === "proposed" || c.state === "fixed";
    const time = planTimeOf(c.start, c.end);
    const one = (on: boolean, word: string, bd: string, bg: string, key: string) => (
      <button type="button" disabled={!canEdit || busy || on} onClick={() => void press(c)} aria-pressed={on} data-plan-card-btn={key}
        style={{ flex: 1, minHeight: 48, borderRadius: 8, border: on ? `2px solid ${bd}` : "1px solid var(--line2)", background: on ? bg : "transparent", color: "var(--ink)", fontSize: 16, fontWeight: 800, cursor: on ? "default" : "pointer" }}>{word}</button>
    );
    return (
      <>
        <p style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 800, color: c.state === "empty" ? b.fg : "#fff" }} data-plan-card-state={c.state}>{c.state === "empty" ? "未定" : PLACE_WORD[c.state]}{time && <span className="num" style={{ marginLeft: 8 }}>{time}</span>}</p>
        <div style={{ display: "flex", gap: 8 }}>
          {one(isIn, "○ 出勤", isIn ? b.bd : STATE_BOX.draft.bd, isIn ? b.bg : STATE_BOX.draft.bg, "in")}
          {c.state !== "fixed" && one(c.state === "excluded", "× シフトなし", STATE_BOX.excluded.bd, STATE_BOX.excluded.bg, "out")}
        </div>
      </>
    );
  };
  const editBtn = (c: PlanCell) => canEdit && placeEditableOf(c.state) && !closedOf(c.date) ? (
    <button type="button" disabled={busy} onClick={() => { setEdit(c); setEStart(c.start ?? ""); setEEnd(c.end ?? ""); }} style={{ ...t.btnGhost, fontSize: 16, fontWeight: 700, padding: "2px 10px", minHeight: 36 }} data-plan-edit="1">直す</button>
  ) : null;
  /* ★B-5（相談役 12/17 20:36）: 本人希望の段は、無い日も同じ高さ（2 行分）を空ける＝同じ人の行で箱の頭がそろう */
  const wishLine = (c: PlanCell) => (c.wish ? <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--ink)", lineHeight: 1.4, minHeight: 40, marginBottom: 4 }} data-plan-wish={c.wish.kind}>{wishTextOf(c.wish)}</span> : <span style={{ display: "block", minHeight: 40, marginBottom: 4 }} />);
  const headOf = (d: string) => {
    const k = countOf(d); const { text: shortLabel, tone: shortTone } = planShortOf(k.have, k.need); // ★f0（19:43）の ms(2-1): s.text の形がメッセージの素の描画に当たった＝名を替えただけ（中身は「あと N 人」の短い字）
    return (
      <>
        <span style={{ display: "block", fontSize: 16, fontWeight: 800 }}>{planDayLabelOf(d)}</span>
        <span className="num" style={{ display: "block", fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>{planHaveTextOf(k.have, k.need, k.closed)}</span>
        {!k.closed && shortLabel && <span style={{ display: "block", fontSize: 16, fontWeight: 800, color: shortTone === "bad" ? "var(--bad)" : "var(--ok)" }}>{shortLabel}</span>}
      </>
    );
  };

  return (
    <div data-plan-board="1">
      <style>{`.nox-plan-bar { bottom: 0; } .nox-plan-week { display: inline-flex; align-items: center; gap: 6px; } @media (max-width: 899px) { .nox-plan-week { display: grid; grid-template-columns: auto 1fr auto; row-gap: 6px; width: 100%; } .nox-plan-wlabel { grid-column: 1 / -1; grid-row: 1; text-align: center; } .nox-plan-wprev { grid-column: 1; grid-row: 2; } .nox-plan-wnext { grid-column: 3; grid-row: 2; }  .nox-plan-bar { bottom: var(--nox-bnav-h, 0px); } .nox-plan-pc { display: none; } } @media (min-width: 900px) { .nox-plan-sp { display: none; } }`}</style>
      {/* ★B-2（相談役 12/17 20:36）: 中の番号の段（希望を見る・まとめて入れる・余分を外す・確定）は外した＝入口の 2 つのボタンと週の表だけ。手順は下の折りたたみに残す（Agoora OK） */}
      <details style={{ margin: "0 0 10px" }} data-plan-howto="1">
        <summary style={{ fontSize: 16, fontWeight: 700, cursor: "pointer", color: "var(--ink)" }}>シフト作成の手順</summary>
        <ol style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", lineHeight: 1.7, margin: "6px 0 0", paddingLeft: 22 }}>
          <li>希望を見る（マスの上の段が本人の希望）</li>
          <li>まとめて入れる（下の 2 つのボタン・この週に下書きを入れます）</li>
          <li>余分を外す（押すと外す（× シフトなし）・もう一度押すと戻す。押した時に保存。確定と定休日は押せません）</li>
          <li>確定（下の［出勤 N 件を確定］・確定すると本人に通知されます）</li>
        </ol>
      </details>
      <div ref={entryRef} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 10 }} data-plan-tools="1">
        {canEdit && (["all_but_off", "wish_days"] as const).map((k) => (
          <button key={k} type="button" disabled={busy || !data} onClick={() => { setEntry(k); setEntryOff(new Set()); }} style={{ ...t.btnGold, fontSize: 16, minHeight: 48, padding: "0 16px" }} data-plan-entry={k}>{PLAN_ENTRY_WORD[k]}</button>
        ))}
        <span style={{ flex: "1 1 0" }} />
        <span className="nox-plan-week" data-plan-week="1">{/* ★B-1（相談役 12/17 20:36）: 390 で前後のボタンが縦 1 字ずつに折れた＝折らない（nowrap）。390 は週の字を上の行・前後のボタンを左右に */}
          <button type="button" className="nox-plan-wprev" onClick={() => goWeek(-1)} style={{ ...t.btnGhost, fontSize: 16, fontWeight: 700, minHeight: 44, whiteSpace: "nowrap" }} data-plan-prev="1">‹ 前の週</button>
          <b className="num nox-plan-wlabel" style={{ fontSize: 17, fontWeight: 800, whiteSpace: "nowrap" }}>{planWeekLabelOf(days)}</b>
          <button type="button" className="nox-plan-wnext" onClick={() => goWeek(1)} style={{ ...t.btnGhost, fontSize: 16, fontWeight: 700, minHeight: 44, whiteSpace: "nowrap" }} data-plan-next="1">次の週 ›</button>
        </span>
        <a href={markPrintHrefOf(days[0], days[6], true, true)} style={{ ...t.btnGhost, fontSize: 14, minHeight: 36, textDecoration: "none", display: "inline-flex", alignItems: "center" }} data-plan-print="1">この週を印刷</a>
      </div>
      {err && <p style={{ color: "var(--danger)", fontSize: 16, fontWeight: 700 }}>読めませんでした（{err}）</p>}
      {msg && <Message kind={msg.kind} style={{ marginBottom: 10 }}>{msg.text}</Message>}

      {/* 1280＝表 */}
      <div ref={tableRef} className="nox-plan-pc" style={{ overflowX: "auto" }} data-plan-table="1">
        {data && (
          <table style={{ borderCollapse: "separate", borderSpacing: 0, tableLayout: "fixed", width: 108 + 118 * 7 }}>
            <colgroup><col style={{ width: 108 }} />{days.map((d) => <col key={d} style={{ width: 118 }} />)}</colgroup>
            <thead>
              <tr>
                <th style={{ textAlign: "left", fontSize: 16, fontWeight: 800, padding: 6 }}>名前</th>
                {days.map((d) => <th key={d} style={{ padding: 6, textAlign: "center", background: closedOf(d) ? "rgba(138,134,124,.18)" : undefined, verticalAlign: "top" }} data-plan-day={d}>{headOf(d)}</th>)}
              </tr>
            </thead>
            <tbody>
              {casts.map((c) => (
                <tr key={c.id} data-plan-row={c.id}>
                  <td style={{ fontSize: 16, fontWeight: 800, padding: 6, borderTop: "1px solid var(--line2)", wordBreak: "break-all" }}>{c.name}</td>
                  {days.map((d) => { const cell = cellOf(c.id, d); const closed = closedOf(d); if (!cell) return <td key={d} />; return (
                    <td key={d} style={{ padding: 6, borderTop: "1px solid var(--line2)", verticalAlign: "top", background: closed ? "rgba(138,134,124,.18)" : undefined }}>
                      {closed ? <span style={{ display: "block", textAlign: "center", fontSize: 16, color: "var(--ink)", fontWeight: 700, paddingTop: 14 }}>定休</span> : (<>
                        {wishLine(cell)}
                        {placeBtn(cell, closed, false)}
                        <span style={{ display: "flex", justifyContent: "flex-end", marginTop: 4 }}>{editBtn(cell)}</span>
                      </>)}
                    </td>
                  ); })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* 390＝日を選ぶチップとカード */}
      <div className="nox-plan-sp" data-plan-cards="1">
        <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 8 }}>
          <button type="button" onClick={() => { const i = days.indexOf(selDay); if (i > 0) setSelDay(days[i - 1]); else goWeek(-1); }} style={{ ...t.btnGhost, fontSize: 16, fontWeight: 700, minHeight: 44, padding: "0 8px" }} aria-label="前の日">‹</button>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 3, flex: 1 }}>
            {days.map((d) => { const on = d === selDay; return (
              <button key={d} type="button" onClick={() => setSelDay(d)} aria-pressed={on} data-plan-chip={d}
                style={{ minHeight: 52, borderRadius: 8, border: on ? "2px solid var(--primary-fill)" : "1px solid var(--line2)", background: on ? "var(--primary-fill)" : closedOf(d) ? "rgba(138,134,124,.18)" : "transparent", color: on ? "#fff" : "var(--ink)", fontWeight: 800, padding: 0, lineHeight: 1.2 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 700 }}>{"日月火水木金土"[new Date(`${d}T00:00:00Z`).getUTCDay()]}</span>
                <span className="num" style={{ display: "block", fontSize: 16, fontWeight: 800 }}>{Number(d.slice(8, 10))}</span>
              </button>
            ); })}
          </div>
          <button type="button" onClick={() => { const i = days.indexOf(selDay); if (i < 6) setSelDay(days[i + 1]); else goWeek(1); }} style={{ ...t.btnGhost, fontSize: 16, fontWeight: 700, minHeight: 44, padding: "0 8px" }} aria-label="次の日">›</button>
        </div>
        {data && (
          <div style={{ textAlign: "center", marginBottom: 8 }} data-plan-sel-head="1">{headOf(selDay)}</div>
        )}
        {data && closedOf(selDay) && <p style={{ textAlign: "center", fontSize: 16, fontWeight: 700, color: "var(--ink)", padding: 16, background: "rgba(138,134,124,.18)", borderRadius: 10 }}>定休日です</p>}
        {data && !closedOf(selDay) && casts.map((c) => { const cell = cellOf(c.id, selDay); if (!cell) return null; return (
          <div key={c.id} style={{ border: "1px solid var(--line2)", borderRadius: 10, padding: 10, marginBottom: 8, background: "var(--card2, #22221e)" }} data-plan-card={c.id}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 6 }}>
              <span style={{ flex: 1, fontSize: 18, fontWeight: 800 }}>{c.name}</span>
              {editBtn(cell)}
            </div>
            {wishLine(cell)}
            {cardBtns(cell)}
          </div>
        ); })}
      </div>

      {canEdit && data && (
        <div ref={barRef} className="nox-plan-bar" style={{ position: "sticky", zIndex: 30, background: "var(--card, #11110f)", borderTop: "1px solid var(--line2)", padding: "10px 12px", marginTop: 12 }} data-plan-bar="1">
          <p className="num" style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)", margin: "0 0 6px", textAlign: "center" }} data-plan-count="1">{planDraftCountTextOf(confirmIds.length)}</p>
          <div style={{ maxWidth: 560, margin: "0 auto" }}>
            <button type="button" disabled={busy || confirmIds.length === 0} onClick={() => setAsk(true)} style={{ ...t.btnPrimary56, opacity: confirmIds.length === 0 ? 0.45 : 1 }} data-plan-confirm="1">{planConfirmButtonOf(confirmIds.length)}</button>
            {/* ★B-6（相談役 12/17 20:36）: 「確定すると本人に通知されます」は表の下から消した＝確かめの窓に濃い字で出す */}
          </div>
        </div>
      )}

      {entry && (
        <Modal onClose={() => !busy && setEntry(null)} variant="dialog" maxWidth={440} opaque>
          <div style={{ padding: 18 }} data-plan-entry-win={entry}>
            <p style={{ fontSize: 20, fontWeight: 800, margin: "0 0 4px" }}>{PLAN_ENTRY_WORD[entry]}</p>
            <p className="num" style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 10px" }}>{planWeekLabelOf(days)}・外したい人のチェックを外してください</p>
            {entryTargets.length === 0 && <p style={{ fontSize: 16, margin: "0 0 12px" }}>{entry === "wish_days" ? "この週に出勤の希望を出した人がいません。" : "この週に休み希望を出した人と、基本の働き方が入っている人がいません。"}</p>}
            <div style={{ display: "grid", gap: 4, maxHeight: 320, overflowY: "auto", marginBottom: 12 }}>
              {entryTargets.map((p) => (
                <label key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, fontSize: 16, fontWeight: 700 }}>
                  <input type="checkbox" checked={!entryOff.has(p.id)} onChange={(e) => setEntryOff((s) => { const n = new Set(s); if (e.target.checked) n.delete(p.id); else n.add(p.id); return n; })} style={{ width: 22, height: 22 }} />
                  <span style={{ flex: 1 }}>{p.name}</span><span className="num" style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>{p.n} 日</span>
                </label>
              ))}
            </div>
            <div className="nox-actions">
              <button type="button" disabled={busy || entryTargets.every((p) => entryOff.has(p.id) || p.n === 0)} onClick={() => void runEntry()} style={{ ...t.btnPrimary56, width: "100%" }} data-plan-entry-run="1">{busy ? "処理中…" : "下書きに入れる"}</button>
              <button type="button" disabled={busy} onClick={() => setEntry(null)} style={t.btnSecondary48}>やめる</button>
            </div>
          </div>
        </Modal>
      )}

      {edit && (
        <Modal onClose={() => !busy && setEdit(null)} variant="dialog" maxWidth={400} opaque>
          <div style={{ padding: 18 }} data-plan-edit-win="1">
            <p style={{ fontSize: 20, fontWeight: 800, margin: "0 0 4px" }}>{castName(edit.castId)}　{planDayLabelOf(edit.date)}</p>
            <p style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 12px" }}>{PLACE_WORD[edit.state]}{edit.wish ? `・${wishTextOf(edit.wish)}` : ""}</p>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
              <input value={eStart} onChange={(e) => setEStart(e.target.value)} aria-label="開始" inputMode="numeric" style={{ ...t.input, fontSize: 18, width: 110 }} />
              <span style={{ fontSize: 16 }}>〜</span>
              <input value={eEnd} onChange={(e) => setEEnd(e.target.value)} aria-label="終了" inputMode="numeric" style={{ ...t.input, fontSize: 18, width: 110 }} />
            </div>
            <div className="nox-actions">
              {edit.state === "ask" && <button type="button" disabled={busy} onClick={() => void saveEdit(true)} style={{ ...t.btnPrimary56, width: "100%" }} data-plan-edit-in="1">出勤にする</button>}
              <button type="button" disabled={busy} onClick={() => void saveEdit(false)} style={edit.state === "ask" ? t.btnSecondary48 : { ...t.btnPrimary56, width: "100%" }} data-plan-edit-save="1">時刻を保存</button>
              <button type="button" disabled={busy} onClick={() => setEdit(null)} style={t.btnSecondary48}>やめる</button>
            </div>
          </div>
        </Modal>
      )}

      {ask && (
        <Modal onClose={() => !busy && setAsk(false)} variant="dialog" maxWidth={400} opaque>
          <div style={{ padding: 18, textAlign: "center" }} data-plan-ask="1">
            <p style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)", margin: "4px 0 6px" }}>{planConfirmButtonOf(confirmIds.length)}</p>
            <p style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 14px" }}>{PLAN_CONFIRM_NOTE}<HelpQ spot="shift.mark_o" /></p>
            <div className="nox-actions">
              <button type="button" disabled={busy} onClick={() => void runConfirm()} style={{ ...t.btnPrimary56, width: "100%" }} data-plan-run="1">{busy ? "処理中…" : "確定する"}</button>
              <button type="button" disabled={busy} onClick={() => setAsk(false)} style={t.btnSecondary48}>やめる</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
