"use client";
// ★日の窓の便（相談役 12/22 夕の 6〜9・Agoora の決め＝見本 v2 S2/参考_日の窓_1222/NOX-cast-day.html）: シフト作成の月カレンダーで日を押した時の窓。
//   並び：頭（配置／必要の札・確定と下書きの数・［＋ キャストを追加］）→ 1 人 1 行の一覧（［編集］）→ 予想人件費（オーナーと店長だけ）→ 畳み 3 つ（必要人数・人件費の計算方法・営業日の設定）→［この日を確定］。
//   追加は下書き（day-draft-win.tsx）・編集はマスの窓（plan-cell-win.tsx）・確定は確かめの窓（plan-confirm-win.tsx）＝人からの表と同じ部品。
//   データはこの 1 日だけを自分で読む（usePlanData）。書いた後は親（月カレンダーと表）も読み直す。シフトの許可の無いスタッフには一覧だけ（編集・戻す・追加・確定は出さない）。
import { useMemo, useState, type ReactNode } from "react";
import Modal from "@/components/ui/modal";
import { Message } from "@/components/ui/toast";
import CastAvatar from "@/components/ui/cast-avatar";
import * as t from "@/lib/nox/ui/theme";
import { forecastDay, type ForecastComp } from "@/lib/nox/labor-forecast";
import { hm5, placeFixedEditableOf, planAddSpanOf, planCellOf, planDayCountOf, planDayLabelOf, type PlanCell, type PlanEntryCtx } from "@/lib/nox/shift/plan";
import { planWishAskedOf } from "@/lib/nox/shift/plan-v6";
import { cellTagOf, dayClosedWordOf, dayCountsOf, dayHeadTextOf, dayRowsOf, dayTimeTextOf, planConfirmIdsForDaysOf, planDayConfirmOf, type DayPick, type DayRow } from "@/lib/nox/shift/plan-day";
import { planHoursOf, usePlanData } from "./plan-data";
import { PLAN_FALLBACK } from "./plan-ops";
import PlanCellWin, { CELL_TAG, TAG_BASE } from "./plan-cell-win";
import PlanConfirmWin, { FitTag, PlanDayConfirmBtn } from "./plan-confirm-win";
import DayDraftWin from "./day-draft-win";

function Fold({ title, k, children }: { title: string; k: string; children: ReactNode }) {
  return (
    <details style={{ borderBottom: "1px solid var(--line2)" }} className="nox-daywin-fold" data-day-fold={k}>
      <summary style={{ minHeight: 48, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, cursor: "pointer", fontSize: 16, fontWeight: 700, color: "var(--primary-hover)", listStyle: "none" }}>{title}</summary>
      <div style={{ padding: "0 0 14px" }}>{children}</div>
    </details>
  );
}

export default function DayWin({ storeId, date, bizToday, cutoff, casts, photoUrls, canEdit, canSeeLabor, comps, needText, needFold, special, wishOpen, onClose, onChanged }: {
  storeId: string; date: string; bizToday: string; cutoff: string;
  casts: { id: string; name: string }[]; photoUrls: Map<string, string>;
  /** シフトを直せる人（オーナー・店長・シフトの許可のあるスタッフ） */
  canEdit: boolean;
  /** 予想人件費を見る人（オーナーと店長） */
  canSeeLabor: boolean;
  comps: Record<string, ForecastComp>;
  /** 必要人数の畳みの見出しの人数（「4人」「未設定」） */
  needText: string;
  /** 畳みの中：今の時間帯の棒・［時間帯を設定する］・この日の必要人数（shift-board が持つ物をそのまま） */
  needFold: ReactNode;
  /** 営業日の設定（臨時休業・臨時営業）。人数を渡すと中身を返す */
  special: (live: number, reload: () => Promise<void>) => ReactNode;
  /** 希望の一覧を開く（店が決める店は無い） */
  wishOpen: (() => void) | null;
  onClose: () => void;
  /** 書いた後（月カレンダーと表の読み直し） */
  onChanged: () => Promise<void> | void;
}) {
  const castIds = useMemo(() => casts.map((c) => c.id), [casts]);
  const { data, err, reload, loading } = usePlanData(storeId, castIds, date, date, null, bizToday);
  const [msg, setMsg] = useState<{ kind: "success" | "warn"; text: string } | null>(null);
  const [edit, setEdit] = useState<PlanCell | null>(null);
  const [adding, setAdding] = useState(false);
  const [conf, setConf] = useState(false);
  const nameOf = (id: string) => casts.find((c) => c.id === id)?.name ?? "?";
  const cells = useMemo(() => (data ? castIds.map((id) => planCellOf(id, date, data.shifts, data.wishes, data.marks)) : []), [data, castIds, date]);
  const ctx: PlanEntryCtx | null = useMemo(() => (data ? { days: [date], shifts: data.shifts, wishes: data.wishes, marks: data.marks, availByCast: data.availByCast, availTimeByCast: data.availTimeByCast, rankTimeByCast: data.rankTimeByCast, unavailByCast: data.unavailByCast, closedDows: data.closedDows, specials: data.specials, hoursOf: (d: string) => planHoursOf(d, data.bhRows, data.specials), fallback: PLAN_FALLBACK } : null), [data, date]);
  const rows = dayRowsOf(cells, date, nameOf);
  const n = dayCountsOf(rows);
  const closedWord = data ? dayClosedWordOf(date, data.closedDows, data.specials) : null;
  const count = data ? planDayCountOf(cells, date, data.needs, data.closedDows, data.specials, data.overrides) : { have: 0, need: null, closed: false };
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  const unavail = (id: string) => !!data?.unavailByCast[id]?.has(date);
  const picks: DayPick[] = useMemo(() => (ctx && data ? cells.filter((c) => c.state === "empty" || c.state === "excluded").map((c) => {
    const av = data.availByCast[c.castId]?.[dow] ?? null; const wish = c.wish?.kind === "work" && c.wish.start && c.wish.end ? { start: hm5(c.wish.start), end: hm5(c.wish.end) } : null;
    return { castId: c.castId, name: nameOf(c.castId), wish, ask: av === "ask", why: unavail(c.castId) ? "unavail" as const : c.wish?.kind === "off" ? "off" as const : !wish && av === "ng" ? "ng" as const : null, span: planAddSpanOf(c.castId, date, ctx) };
  }) : []), [ctx, data, cells]); // eslint-disable-line react-hooks/exhaustive-deps
  const hours = ctx ? ctx.hoursOf(date) ?? PLAN_FALLBACK : PLAN_FALLBACK;
  const labor = useMemo(() => (canSeeLabor && data && !closedWord && data.shifts.length ? forecastDay(data.shifts.map((s) => ({ castId: s.cast_id, startHm: hm5(s.start_hm), endHm: hm5(s.end_hm) })), comps) : null), [canSeeLabor, data, comps, closedWord]); // 式は今の forecastDay のまま
  const v = data ? planDayConfirmOf(cells, data.wishes, date, !!closedWord) : { kind: "none" as const };
  const confN = planConfirmIdsForDaysOf(cells, new Set([date])).length;

  const after = async (text: string | null, warn: boolean) => { await reload(); await onChanged(); setMsg(text ? { kind: warn ? "warn" : "success", text } : null); };
  const editable = (r: DayRow) => canEdit && !closedWord && (r.state !== "fixed" || placeFixedEditableOf(r.date, bizToday));
  const label = planDayLabelOf(date);

  return (
    <>
      <Modal onClose={onClose} maxWidth={540} scroll opaque>
        <style>{`
.nox-daywin-fold > summary::-webkit-details-marker { display: none; }
.nox-daywin-fold > summary::after { content: "＋"; font-size: 18px; }
.nox-daywin-fold[open] > summary::after { content: "−"; }
.nox-daywin-row { display: flex; align-items: center; gap: 12px; min-height: 60px; padding: 8px 0; border-bottom: 1px solid var(--line2); }
@media (max-width: 600px) { .nox-daywin-row { gap: 8px; } }
@media (max-width: 379px) { .nox-daywin-row > .nox-ava2 { display: none; } }
`}</style>
        <div className="nox-modalhead">
          <h3 style={{ ...t.cardTitle, margin: 0 }} data-day-win-title="1"><span className="num">{label}</span>の配置</h3>
          <button type="button" style={{ ...t.btnGhost, minHeight: 44, minWidth: 44, fontSize: 18, padding: 0 }} aria-label="閉じる" onClick={onClose} data-day-win-close="1">×</button>
        </div>
        <div data-day-win={date} data-day-win-ready={data ? "1" : "0"}>
          {closedWord ? (
            <div style={{ padding: "14px 18px 0" }} data-day-win-closed={closedWord}>
              <p style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)", margin: 0 }}>{closedWord}</p>
              <p style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", margin: "6px 0 0" }}>この日はキャストを配置できません。</p>
            </div>
          ) : (
            <div style={{ position: "sticky", top: 0, zIndex: 2, background: "var(--card)", padding: "12px 18px", borderBottom: "1px solid var(--line2)" }} data-day-win-top="1">
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}><b className="num" style={{ fontSize: 18 }} data-day-win-have={n.have}>{dayHeadTextOf(count.have, count.need)}</b><FitTag have={count.have} need={count.need} /></span>
                <span className="num" style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }} data-day-win-counts="1">確定 {n.fixed}・下書き {n.draft}</span>
              </div>
              {canEdit && <button type="button" disabled={!data || loading || picks.length === 0} onClick={() => { setMsg(null); setAdding(true); }} style={{ ...t.btnPrimary56, minHeight: 48, marginTop: 10, opacity: data && picks.length === 0 ? 0.45 : 1 }} data-day-win-add="1">{data && picks.length === 0 ? "全員配置済み" : "＋ キャストを追加"}</button>}
            </div>
          )}
          <div style={{ padding: "14px 18px 18px" }}>
            {err && <p style={{ color: "var(--bad)", fontSize: 16, fontWeight: 700, margin: "0 0 10px" }}>読めませんでした（{err}）</p>}
            {msg && <Message kind={msg.kind} style={{ marginBottom: 10 }}>{msg.text}</Message>}
            {!(closedWord && rows.length === 0) && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <h4 style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)", margin: 0 }}>配置済みキャスト</h4><span className="num" style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>{n.have}枠</span>
              </div>
            )}
            {!data && !err && <p style={{ fontSize: 16, fontWeight: 600, color: "var(--ink)", margin: "12px 0" }}>読んでいます…</p>}
            {data && rows.length === 0 && !closedWord && <p style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", margin: "12px 0" }}>{canEdit ? "上のボタンからキャストを追加できます。" : "この日の配置はまだありません。"}</p>}
            {rows.map((r) => { const tag = cellTagOf(r.state, true); const cutRow = r.state === "excluded"; return (
              <div key={r.castId} className="nox-daywin-row" data-day-row={r.castId} data-day-row-state={r.state}>
                <CastAvatar name={nameOf(r.castId)} url={photoUrls.get(r.castId)} variant="flat" size={36} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: "block", fontSize: 16, fontWeight: 800, color: "var(--ink)", overflowWrap: "anywhere" }}>{nameOf(r.castId)}</b>
                  <span style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 2 }}>{tag && <span style={{ ...TAG_BASE, ...CELL_TAG[tag.tone], padding: "0 4px" }}>{tag.word}</span>}{data && planWishAskedOf(data.wishes, r.castId, date) && <span style={{ ...TAG_BASE, ...CELL_TAG.w, padding: "0 4px" }}>希望</span>}</span>
                </span>
                <span className="num" style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", whiteSpace: "nowrap", textDecoration: cutRow ? "line-through" : undefined }}>{dayTimeTextOf(r)}</span>
                {editable(r) && <button type="button" onClick={() => { setMsg(null); setEdit(r); }} aria-label={`${nameOf(r.castId)}を${cutRow ? "戻す" : "編集"}`} style={{ ...t.btnGhost, minHeight: 44, minWidth: 56, fontSize: 14, fontWeight: 700, padding: "6px 10px", whiteSpace: "nowrap" }} data-day-row-edit={r.castId}>{cutRow ? "戻す" : "編集"}</button>}
              </div>
            ); })}
            {labor && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, background: "var(--card2)", borderRadius: 6, padding: 12, margin: "14px 0 4px", fontSize: 16, fontWeight: 700, color: "var(--ink)" }} data-day-labor="1">
                <span>予想人件費{labor.unknownComp > 0 && <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>（時給未設定 {labor.unknownComp}人を除く）</span>}</span><b className="num" style={{ fontSize: 18 }}>¥{labor.total.toLocaleString()}</b>
              </div>
            )}
            {!closedWord && <Fold title={`この日の必要人数　${needText}`} k="need">{needFold}</Fold>}
            {canSeeLabor && !closedWord && <Fold title="人件費の計算方法" k="labor"><p style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", margin: 0, lineHeight: 1.7 }}>シフト時間×基本時給の概算です（時間帯の時給とスタッフの分は入りません）。バック・控除は含みません。実際の給与とは異なります。</p></Fold>}
            {(() => { const s = data ? special(Math.max(n.have, data.shifts.length), reload) : null; return !s ? null : closedWord ? <div style={{ marginTop: 10 }}>{s}</div> : <Fold title="営業日の設定" k="special">{s}</Fold>; })()}
            {canEdit && v.kind !== "none" && (
              <div style={{ marginTop: 14, textAlign: "center" }} data-day-win-confirm={v.kind}>
                {v.kind === "confirm"
                  ? <button type="button" onClick={() => { setMsg(null); setConf(true); }} style={{ ...t.btnPrimary56, minHeight: 48 }} data-plan-day-confirm={date} data-plan-day-n={v.n}>この日を確定 {v.n}枠</button>
                  : <PlanDayConfirmBtn v={v} date={date} two={false} disabled={false} onConfirm={() => undefined} onWish={wishOpen} />}
              </div>
            )}
          </div>
        </div>
      </Modal>
      {adding && data && <DayDraftWin date={date} picks={picks} cellOf={(id) => cells.find((c) => c.castId === id) as PlanCell} common={{ start: hours[0], end: hours[1] }} photoUrls={photoUrls} onClose={() => setAdding(false)} onDone={(k) => after(`${k}枠を下書きに追加しました`, false)} />}
      {edit && ctx && data && <PlanCellWin key={edit.castId} cell={edit} name={nameOf(edit.castId)} cutoff={cutoff} wishAsked={planWishAskedOf(data.wishes, edit.castId, date)} addSpan={planAddSpanOf(edit.castId, date, ctx)} proposedAsDraft needReason={unavail(edit.castId)} onClose={() => setEdit(null)} onDone={after} />}
      {conf && data && <PlanConfirmWin scope={{ key: "day", title: `${label} の下書き ${confN}枠を確定`, days: [date], word: label }} cells={cells} shifts={data.shifts} wishes={data.wishes} countOf={() => count} nameOf={nameOf} onClose={() => setConf(false)} onDone={after} />}
    </>
  );
}
